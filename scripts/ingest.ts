/**
 * Entrypoint del pipeline de ingesta (`pnpm ingest [--sample] [--resume]`).
 *
 * Flujo (REQ-001..005): validar config → consultar APIs (Wikimedia/NASA) →
 * dedup por pageUrl → descargar thumbs a .cache/thumbs → estimar pose con
 * Face Landmarker → escribir public/data/dataset.json + ingest-report.json.
 * Cada corrida regenera todo desde cero (idempotente, sin merges parciales).
 * Con `--resume` se saltea la fase de búsquedas usando el checkpoint de la
 * corrida anterior (.cache/ingest-entries.json) y las descargas reutilizan
 * los thumbs ya presentes en .cache/thumbs/ — pensado para VMs que se
 * apagan por fuera a mitad de corrida: cada bloque avanza, nada se repite.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { QUERIES, validateQueries, type QueryConfig } from './queries.ts';
import { dedupByPageUrl, type DatasetEntry } from './types.ts';
import { searchWikimedia } from './wikimedia.ts';
import { searchNasa } from './nasa.ts';
import { downloadThumbs, thumbFileName } from './download.ts';
import { runHeadposeBatch } from './headpose.ts';
import { runPoseBatch } from './pose-landmark.ts';
import { runHandBatch } from './hand-landmark.ts';

/** Modo sample: crudos totales por fuente (REQ-005 dice ≤20 por fuente). */
const SAMPLE_PER_SOURCE = 20;

/** Checkpoint de --resume: entradas ya normalizadas + contadores del reporte. */
const RESUME_FILE = '.cache/ingest-entries.json';

interface IngestCheckpoint {
  entries: DatasetEntry[];
  doneQueries: string[];
  queried: { wikimedia: number; nasa: number };
  discardedBySource: Record<'wikimedia' | 'nasa', Counter>;
  failedQueries: { id: string; error: string }[];
}

/** Distribuye un presupuesto de crudos entre las queries de una fuente. */
function sampleLimits(queries: readonly QueryConfig[]): Map<string, number> {
  const bySource = new Map<string, QueryConfig[]>();
  for (const q of queries) {
    const list = bySource.get(q.source) ?? [];
    list.push(q);
    bySource.set(q.source, list);
  }
  const limits = new Map<string, number>();
  for (const list of bySource.values()) {
    const per = Math.max(1, Math.floor(SAMPLE_PER_SOURCE / list.length));
    let restante = SAMPLE_PER_SOURCE;
    for (const q of list) {
      const limit = Math.min(q.limit, per, restante);
      limits.set(q.id, limit);
      restante -= limit;
    }
  }
  return limits;
}

/** Buckets de 30° para el reporte (REQ-005). */
function bucket(angle: number): string {
  const start = Math.floor(angle / 30) * 30;
  return `${start}:${start + 30}`;
}

interface Counter {
  [reason: string]: number;
}

function addCount(counter: Counter, reason: string): void {
  counter[reason] = (counter[reason] ?? 0) + 1;
}

async function main(): Promise<void> {
  const sample = process.argv.includes('--sample');

  // Fase 1: la config se valida siempre al arrancar (REQ-001).
  validateQueries();
  const limits = sample ? sampleLimits(QUERIES) : new Map(QUERIES.map((q) => [q.id, q.limit]));

  // Fase 2: consultar APIs y normalizar (REQ-002), con dedup global.
  // Un fallo puntual de una query (rate limit agotado, red) no mata la
  // corrida: se registra en el reporte y se continúa con las demás.
  // Con --resume se restauran estos acumuladores desde el checkpoint de la
  // corrida anterior y se saltea la fase de búsquedas por completo.
  const queried = { wikimedia: 0, nasa: 0 };
  const discardedBySource: Record<'wikimedia' | 'nasa', Counter> = { wikimedia: {}, nasa: {} };
  const failedQueries: { id: string; error: string }[] = [];
  let all: DatasetEntry[] = [];
  const resume = process.argv.includes('--resume');

  // Búsquedas con checkpoint por query: cada query completada queda en
  // .cache/ingest-entries.json, así un apagado externo a mitad de corrida
  // sólo pierde la query en curso. En sample no se escribe checkpoint.
  let doneQueries = new Set<string>();

  if (resume) {
    if (!existsSync(RESUME_FILE)) {
      console.error(`[ingest] --resume sin checkpoint en ${RESUME_FILE} — corré sin --resume para una corrida desde cero`);
      process.exit(1);
    }
    try {
      const cp = JSON.parse(readFileSync(RESUME_FILE, 'utf8')) as IngestCheckpoint;
      if (!Array.isArray(cp.entries)) throw new Error('entries no es un arreglo');
      all = cp.entries;
      doneQueries = new Set(cp.doneQueries ?? []);
      queried.wikimedia = cp.queried?.wikimedia ?? 0;
      queried.nasa = cp.queried?.nasa ?? 0;
      for (const s of ['wikimedia', 'nasa'] as const) Object.assign(discardedBySource[s], cp.discardedBySource?.[s] ?? {});
      failedQueries.push(...(cp.failedQueries ?? []));
      console.log(`[ingest] resume: ${all.length} entradas, ${doneQueries.size}/${QUERIES.length} queries del checkpoint`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[ingest] checkpoint ilegible (${RESUME_FILE}): ${message} — borrá el archivo y corré sin --resume`);
      process.exit(1);
    }
  }

  for (const q of QUERIES) {
    if (doneQueries.has(q.id)) continue;
    const limit = limits.get(q.id) ?? q.limit;
    console.log(`[ingest] buscando ${q.id} (${q.source}, limit=${limit})…`);
    try {
      const result = q.source === 'wikimedia'
        ? await searchWikimedia(q.terms, limit)
        : await searchNasa(q.terms, limit);
      queried[q.source] += result.entries.length + result.discarded.length;
      for (const d of result.discarded) addCount(discardedBySource[q.source], d.reason);
      // La categoría la define la query (los normalizers por fuente no la
      // conocen): sin este stamp, todo nacería sin categoría y los lotes
      // de poses/manos quedarían vacíos (bug visto en la corrida real).
      all.push(...result.entries.map((e) => ({ ...e, category: q.category })));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[ingest] query ${q.id} falló: ${message} — se continúa con las demás`);
      failedQueries.push({ id: q.id, error: message });
    }
    doneQueries.add(q.id);
    if (!sample) {
      writeFileSync(RESUME_FILE, JSON.stringify({ entries: all, doneQueries: [...doneQueries], queried, discardedBySource, failedQueries } satisfies IngestCheckpoint));
    }
    // Cortesía entre queries consecutivas (política de Wikimedia; IP de
    // datacenter ⇒ ventana corta y Retry-After largo).
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  const totalQueried = queried.wikimedia + queried.nasa;

  const deduped = dedupByPageUrl(all);
  const dupCount = all.length - deduped.length;
  all = deduped;
  console.log(`[ingest] crudos=${totalQueried} normalizados=${all.length + dupCount} tras dedup=${all.length} (dup=${dupCount})`);

  // Fase 3: descargar thumbnails (REQ-003).
  console.log(`[ingest] descargando ${all.length} thumbs…`);
  const download = await downloadThumbs(all);
  for (const f of download.failed) {
    const entry = all.find((e) => e.id === f.id);
    if (entry) addCount(discardedBySource[entry.source], `error de red (${f.reason})`);
  }
  const downloadable = new Map(download.ok.map((o) => [o.id, o.fileName]));
  console.log(`[ingest] descargados=${download.ok.length} fallidos=${download.failed.length}`);

  // Fase 4: detección por categoría (REQ-004/F2 heads + REQ-001/F4 poses/hands).
  const items = all
    .filter((e) => downloadable.has(e.id))
    .map((e) => ({ id: e.id, fileName: downloadable.get(e.id)! }));
  const progress = (label: string) => (done: number, total: number) => {
    if (done % 25 === 0 || done === total) console.log(`[ingest]   ${label} ${done}/${total}`);
  };
  const discardLabel: Record<string, (detail?: string) => string> = {
    'no-face': () => 'sin rostro',
    'no-person': () => 'sin persona',
    'no-hand': () => 'sin mano',
    'incomplete-person': (d) => `persona incompleta (${d})`,
    'low-confidence': (d) => `baja confianza (${d})`,
    'out-of-range': (d) => `fuera de rango (${d})`,
    'image-failed': (d) => `imagen ilegible (${d})`,
  };
  const addDiscards = (discards: Map<string, { reason: string; detail?: string }>): void => {
    for (const [id, discard] of discards) {
      const entry = all.find((e) => e.id === id);
      if (!entry) continue;
      const fmt = discardLabel[discard.reason] ?? ((d?: string) => `descarte (${discard.reason}${d ? `: ${d}` : ''})`);
      addCount(discardedBySource[entry.source], fmt(discard.detail));
    }
  };

  const categoryById = new Map(all.map((e) => [e.id, e.category] as const));
  const byCat = (cat: 'heads' | 'poses' | 'hands') => items.filter((i) => categoryById.get(i.id) === cat);
  const headItems = byCat('heads');
  const poseItems = byCat('poses');
  const handItems = byCat('hands');

  console.log(`[ingest] detección: heads=${headItems.length} poses=${poseItems.length} hands=${handItems.length}…`);
  const headPoses = await runHeadposeBatch(headItems, progress('heads'));
  addDiscards(headPoses.discards);
  const bodyPoses = await runPoseBatch(poseItems, progress('poses'));
  addDiscards(bodyPoses.discards);
  const handDets = await runHandBatch(handItems, progress('hands'));
  addDiscards(handDets.discards);

  // Fase 5: dataset + reporte (REQ-005/F2, REQ-001+003/F4). Los thumbs
  // aceptados se publican en public/data/thumbs/ (decisión del dueño,
  // 2026-11-28: se versionan para que la web funcione clon-and-run sin
  // hotlinking).
  // Guard: si alguna categoría queda demasiado chica en una corrida completa
  // (muchas queries fallaron), NO pisar el dataset anterior — la corrida
  // falla con mensaje claro. En sample se exige ≥1 aceptada en total.
  const accepted = { heads: headPoses.poses.size, poses: bodyPoses.poses.size, hands: handDets.hands.size };
  const minPerCategory = sample ? 0 : 10;
  const failing = (Object.keys(accepted) as (keyof typeof accepted)[]).filter((c) => accepted[c] < Math.max(1, minPerCategory));
  if (!sample && failing.length > 0) {
    console.error(
      `[ingest] categorías con muy pocas entradas aceptadas: ${failing.map((c) => `${c}=${accepted[c]}`).join(' ')} ` +
      '(se esperaban cientos). No se escribe dataset para no pisar el anterior. Queries fallidas: ' +
      (failedQueries.length > 0 ? failedQueries.map((f) => `${f.id} (${f.error})`).join('; ') : 'ninguna'),
    );
    process.exit(1);
  }
  if (sample && accepted.heads + accepted.poses + accepted.hands < 1) {
    console.error(
      '[ingest] sample sin ninguna entrada aceptada. No se escribe dataset. Queries fallidas: ' +
      (failedQueries.length > 0 ? failedQueries.map((f) => `${f.id} (${f.error})`).join('; ') : 'ninguna'),
    );
    process.exit(1);
  }

  const dataset: DatasetEntry[] = [];
  mkdirSync('public/data/thumbs', { recursive: true });
  for (const e of all) {
    const fileName = thumbFileName(e.id);
    const acceptedFile = headPoses.poses.has(e.id) || bodyPoses.poses.has(e.id) || handDets.hands.has(e.id);
    if (!acceptedFile) continue; // descartada en descarga o detección (ya está en el reporte)
    copyFileSync(`.cache/thumbs/${fileName}`, `public/data/thumbs/${fileName}`);
    if (e.category === 'heads') {
      const p = headPoses.poses.get(e.id)!;
      dataset.push({ ...e, imageUrl: `data/thumbs/${fileName}`, angles: p.angles, poseConfidence: p.confidence });
    } else if (e.category === 'poses') {
      const p = bodyPoses.poses.get(e.id)!;
      dataset.push({ ...e, imageUrl: `data/thumbs/${fileName}`, landmarks: p.landmarks, poseConfidence: p.poseConfidence });
    } else {
      const h = handDets.hands.get(e.id)!;
      dataset.push({ ...e, imageUrl: `data/thumbs/${fileName}`, landmarks: h.landmarks, hand: h.hand });
    }
  }

  const buckets = { pitch: {} as Counter, yaw: {} as Counter, roll: {} as Counter };
  for (const e of dataset) {
    if (!e.angles) continue;
    addCount(buckets.pitch, bucket(e.angles.pitch));
    addCount(buckets.yaw, bucket(e.angles.yaw));
    addCount(buckets.roll, bucket(e.angles.roll));
  }

  const perCategory = {
    heads: dataset.filter((e) => e.category === 'heads').length,
    poses: dataset.filter((e) => e.category === 'poses').length,
    hands: dataset.filter((e) => e.category === 'hands').length,
  };

  const report = {
    runAt: new Date().toISOString(),
    sample,
    failedQueries,
    totals: {
      queried: totalQueried,
      afterDedup: all.length,
      downloaded: download.ok.length,
      accepted: dataset.length,
      byCategory: perCategory,
    },
    bySource: {
      wikimedia: { queried: queried.wikimedia, accepted: dataset.filter((e) => e.source === 'wikimedia').length, discardedBy: discardedBySource.wikimedia },
      nasa: { queried: queried.nasa, accepted: dataset.filter((e) => e.source === 'nasa').length, discardedBy: discardedBySource.nasa },
    },
    buckets,
  };

  mkdirSync('public/data', { recursive: true });
  writeFileSync('public/data/dataset.json', JSON.stringify(dataset, null, 2));
  writeFileSync('public/data/ingest-report.json', JSON.stringify(report, null, 2));

  console.log(`[ingest] dataset: ${dataset.length} entradas → public/data/dataset.json (heads=${perCategory.heads} poses=${perCategory.poses} hands=${perCategory.hands})`);
  console.log(`[ingest] por fuente: wikimedia=${report.bySource.wikimedia.accepted} nasa=${report.bySource.nasa.accepted}`);
  console.log('[ingest] buckets yaw:', JSON.stringify(buckets.yaw));
  console.log(`[ingest] reporte → public/data/ingest-report.json`);
}

main().catch((err: unknown) => {
  console.error('[ingest] Falló el pipeline:', err instanceof Error ? err.message : err);
  process.exit(1);
});
