/**
 * Descarga de thumbnails a `.cache/thumbs/` (REQ-003): concurrencia máxima 4,
 * pausa amable entre ráfagas (≥200 ms por worker), 1 reintento con backoff
 * corto ante fallo de red; error definitivo → la entrada se descarta con
 * motivo (va al reporte de ingesta).
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import type { DatasetEntry } from './types.ts';

/** User-Agent descriptivo para las descargas de imágenes. */
export const DOWNLOAD_UA = 'angleref-personal/0.1 (contacto en el repo)';

/** Resultado del batch de descargas: éxitos por fileName y fallos motivados. */
export interface DownloadReport<TId = string> {
  ok: { id: TId; fileName: string }[];
  failed: { id: TId; reason: string }[];
}

const CONCURRENCY = 4;
const PAUSE_MS = 200;
const BACKOFF_MS = 600;

/** Descarga un thumbnail con 1 reintento: rate limit (429, respetando
 * Retry-After) y 5xx; 4xx definitivos no se reintentan. */
async function fetchThumb(imageUrl: string): Promise<Buffer> {
  for (let i = 0; ; i++) {
    let res: Response;
    try {
      // Timeout duro: sin esto, un socket muerto (terceros en mitad de
      // respuesta) cuelga al worker para siempre y congela la fase entera.
      res = await fetch(imageUrl, { headers: { 'user-agent': DOWNLOAD_UA }, signal: AbortSignal.timeout(30_000) });
    } catch (err) {
      if (i >= 1) throw err; // fallo de red: único reintento (REQ-003)
      await new Promise((ok) => setTimeout(ok, BACKOFF_MS));
      continue;
    }
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const rateLimited = res.status === 429;
    if (i >= 1 || (!rateLimited && res.status < 500)) {
      throw new Error(`HTTP ${res.status}`);
    }
    // 429/5xx: esperar Retry-After (real en Wikimedia; ~30s) o backoff corto.
    const wait = rateLimited ? (Number(res.headers.get('retry-after')) || 30) + 1 : BACKOFF_MS / 1000;
    res.body?.cancel().catch(() => {});
    await new Promise((ok) => setTimeout(ok, wait * 1000));
  }
}

/** Nombre de archivo estable y seguro para el thumb de una entrada. */
export function thumbFileName(id: string): string {
  const sanitized = id.replace(/[^A-Za-z0-9._-]/g, '_');
  // Los ids de Wikimedia ya terminan en su extensión real (.jpg); los de
  // NASA no — se la agregamos para que todos los thumbs queden uniformes.
  return /\.(jpe?g|png)$/i.test(sanitized) ? sanitized : `${sanitized}.jpg`;
}

/**
 * Descarga los thumbnails de `entries` con pool de 4 workers y pausa entre
 * ráfagas. Los archivos quedan como `<id sanitizado>.jpg` (los ids de
 * Wikimedia pueden traer subíndices raros; se sanitiza a [A-Za-z0-9._-]).
 */
export async function downloadThumbs(
  entries: readonly DatasetEntry[],
  dir = '.cache/thumbs',
): Promise<DownloadReport> {
  mkdirSync(dir, { recursive: true });
  const report: DownloadReport = { ok: [], failed: [] };
  const queue = [...entries];
  const fileNameOf = thumbFileName;

  async function worker(): Promise<void> {
    while (queue.length > 0) {
      const entry = queue.shift();
      if (!entry) break;
      const fileName = fileNameOf(entry.id);
      const target = `${dir}/${fileName}`;
      // Thumb de una corrida anterior (id ⇒ contenido estable): no se baja
      // de nuevo — hace que cada relanzamiento (--resume o no) reutilice el
      // progreso ya en disco.
      if (existsSync(target) && statSync(target).size > 0) {
        report.ok.push({ id: entry.id, fileName });
        continue;
      }
      try {
        const buf = await fetchThumb(entry.imageUrl);
        writeFileSync(target, buf);
        report.ok.push({ id: entry.id, fileName });
      } catch (err) {
        report.failed.push({
          id: entry.id,
          reason: err instanceof Error ? err.message : 'error de red',
        });
      }
      // Pausa amable entre ráfagas (por worker; 4 workers ⇒ pacing global ≥4/200ms).
      await new Promise((ok) => setTimeout(ok, PAUSE_MS));
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  return report;
}
