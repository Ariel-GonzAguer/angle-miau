/**
 * Descarga de thumbnails a `.cache/thumbs/` (REQ-003): concurrencia máxima 4,
 * pausa amable entre ráfagas (≥200 ms por worker), 1 reintento con backoff
 * corto ante fallo de red; error definitivo → la entrada se descarta con
 * motivo (va al reporte de ingesta).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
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

/** Descarga un thumbnail con 1 reintento ante fallo de red. */
async function fetchThumb(imageUrl: string): Promise<Buffer> {
  const attempt = async (): Promise<Buffer> => {
    const res = await fetch(imageUrl, { headers: { 'user-agent': DOWNLOAD_UA } });
    // 429/5xx son retrazables; 4xx definitivos (salvo 429) no.
    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      const err = new Error(`HTTP ${res.status}`) as Error & { retryable?: boolean };
      err.retryable = retryable;
      throw err;
    }
    return Buffer.from(await res.arrayBuffer());
  };
  try {
    return await attempt();
  } catch (err) {
    const retryable = (err as { retryable?: boolean }).retryable ?? true;
    if (!retryable) throw err;
    await new Promise((ok) => setTimeout(ok, BACKOFF_MS));
    return attempt(); // único reintento (REQ-003)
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
      try {
        const buf = await fetchThumb(entry.imageUrl);
        writeFileSync(`${dir}/${fileName}`, buf);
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
