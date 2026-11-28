/**
 * Entrypoint del pipeline de ingesta (`pnpm ingest [--sample]`).
 *
 * Flujo (REQ-001..005): validar config → consultar APIs (Wikimedia/NASA) →
 * dedup por pageUrl → descargar thumbs a .cache/thumbs → estimar pose con
 * Face Landmarker → escribir public/data/dataset.json + ingest-report.json.
 * Cada corrida regenera todo desde cero (idempotente, sin merges parciales).
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { QUERIES, validateQueries, type QueryConfig } from './queries.ts';
import { dedupByPageUrl, type DatasetEntry } from './types.ts';
import { searchWikimedia } from './wikimedia.ts';
import { searchNasa } from './nasa.ts';
import { downloadThumbs, thumbFileName } from './download.ts';
import { runHeadposeBatch } from './headpose.ts';

/** Modo sample: crudos totales por fuente (REQ-005 dice ≤20 por fuente). */
const SAMPLE_PER_SOURCE = 20;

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
  const queried = { wikimedia: 0, nasa: 0 };
  const discardedBySource: Record<'wikimedia' | 'nasa', Counter> = { wikimedia: {}, nasa: {} };
  const failedQueries: { id: string; error: string }[] = [];
  let all: DatasetEntry[] = [];

  for (const q of QUERIES) {
    const limit = limits.get(q.id) ?? q.limit;
    console.log(`[ingest] buscando ${q.id} (${q.source}, limit=${limit})…`);
    try {
      const result = q.source === 'wikimedia'
        ? await searchWikimedia(q.terms, limit)
        : await searchNasa(q.terms, limit);
      queried[q.source] += result.entries.length + result.discarded.length;
      for (const d of result.discarded) addCount(discardedBySource[q.source], d.reason);
      all.push(...result.entries);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[ingest] query ${q.id} falló: ${message} — se continúa con las demás`);
      failedQueries.push({ id: q.id, error: message });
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

  // Fase 4: pose de cabeza (REQ-004).
  const poseItems = all
    .filter((e) => downloadable.has(e.id))
    .map((e) => ({ id: e.id, fileName: downloadable.get(e.id)! }));
  console.log(`[ingest] estimando pose en ${poseItems.length} imágenes…`);
  const pose = await runHeadposeBatch(poseItems, (done, total) => {
    if (done % 25 === 0 || done === total) console.log(`[ingest]   pose ${done}/${total}`);
  });
  for (const [id, discard] of pose.discards) {
    const entry = all.find((e) => e.id === id);
    if (!entry) continue;
    const reason = discard.reason === 'no-face'
      ? 'sin rostro'
      : discard.reason === 'low-confidence'
        ? `baja confianza (${discard.detail})`
        : discard.reason === 'out-of-range'
          ? `fuera de rango (${discard.detail})`
          : `imagen ilegible (${discard.detail})`;
    addCount(discardedBySource[entry.source], reason);
  }

  // Fase 5: dataset + reporte (REQ-005). Los thumbs aceptados se publican
  // en public/data/thumbs/ (decisión del dueño, 2026-11-28: se versionan
  // para que la web funcione clon-and-run sin hotlinking).
  // Guard: si el resultado es demasiado chico (todas/muchas queries fallaron),
  // NO pisar el dataset anterior — la corrida falla con mensaje claro.
  if (pose.poses.size < 10) {
    console.error(
      `[ingest] solo ${pose.poses.size} entradas con pose (se esperaban cientos). ` +
      'No se escribe dataset para no pisar el anterior. Queries fallidas: ' +
      (failedQueries.length > 0 ? failedQueries.map((f) => `${f.id} (${f.error})`).join('; ') : 'ninguna'),
    );
    process.exit(1);
  }
  const dataset: DatasetEntry[] = [];
  mkdirSync('public/data/thumbs', { recursive: true });
  for (const e of all) {
    const p = pose.poses.get(e.id);
    if (!p) continue; // descartada en descarga o pose (ya está en el reporte)
    const fileName = thumbFileName(e.id);
    copyFileSync(`.cache/thumbs/${fileName}`, `public/data/thumbs/${fileName}`);
    dataset.push({ ...e, imageUrl: `data/thumbs/${fileName}`, angles: p.angles, poseConfidence: p.confidence });
  }

  const buckets = { pitch: {} as Counter, yaw: {} as Counter, roll: {} as Counter };
  for (const e of dataset) {
    if (!e.angles) continue;
    addCount(buckets.pitch, bucket(e.angles.pitch));
    addCount(buckets.yaw, bucket(e.angles.yaw));
    addCount(buckets.roll, bucket(e.angles.roll));
  }

  const report = {
    runAt: new Date().toISOString(),
    sample,
    failedQueries,
    totals: {
      queried: totalQueried,
      afterDedup: all.length,
      downloaded: download.ok.length,
      withPose: dataset.length,
    },
    bySource: {
      wikimedia: { queried: queried.wikimedia, withPose: dataset.filter((e) => e.source === 'wikimedia').length, discardedBy: discardedBySource.wikimedia },
      nasa: { queried: queried.nasa, withPose: dataset.filter((e) => e.source === 'nasa').length, discardedBy: discardedBySource.nasa },
    },
    buckets,
  };

  mkdirSync('public/data', { recursive: true });
  writeFileSync('public/data/dataset.json', JSON.stringify(dataset, null, 2));
  writeFileSync('public/data/ingest-report.json', JSON.stringify(report, null, 2));

  console.log(`[ingest] dataset: ${dataset.length} entradas → public/data/dataset.json`);
  console.log(`[ingest] por fuente: wikimedia=${report.bySource.wikimedia.withPose} nasa=${report.bySource.nasa.withPose}`);
  console.log('[ingest] buckets yaw:', JSON.stringify(buckets.yaw));
  console.log(`[ingest] reporte → public/data/ingest-report.json`);
}

main().catch((err: unknown) => {
  console.error('[ingest] Falló el pipeline:', err instanceof Error ? err.message : err);
  process.exit(1);
});
