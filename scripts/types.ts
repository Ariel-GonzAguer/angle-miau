/**
 * Tipos comunes del pipeline de ingesta: la entrada de dataset normalizada
 * (misma forma en la web y en `public/data/dataset.json`) y el dedup por
 * página original (REQ-002).
 */

/** Fuente de origen de una entrada. */
export type EntrySource = 'wikimedia' | 'nasa';

/** Categoría única en esta fase. */
export type EntryCategory = 'heads';

/** Entrada del dataset: metadatos de atribución + pose estimada (si hay). */
export interface DatasetEntry {
  /** ID estable e idempotente: nombre del archivo (Wikimedia) o nasa_id. */
  id: string;
  source: EntrySource;
  /** Página original donde vive la obra (File:… en Commons, details/… en NASA). */
  pageUrl: string;
  /** Thumbnail descargado (~400px) que el dataset sirve/muestra. */
  imageUrl: string;
  /** Autoría nunca vacía (ver parsers: sin autor → descarte o agencia). */
  author: string;
  /** Nombre legible de la licencia, nunca vacío (sin licencia → descarte). */
  license: string;
  /** URL canónica de la licencia si la fuente la expone ('' si no). */
  licenseUrl: string;
  category: EntryCategory;
  /** Momento de ingesta en ISO-8601. */
  fetchedAt: string;
  /** Pose estimada por headpose.ts (convención del visor, grados enteros). */
  angles?: { pitch: number; yaw: number; roll: number };
  /** Confianza proxy de la pose (0..1); presente solo si hay angles. */
  poseConfidence?: number;
}

/** Resultado de deduplicar: entradas únicas por pageUrl (primera gana). */
export function dedupByPageUrl(entries: readonly DatasetEntry[]): DatasetEntry[] {
  const seen = new Set<string>();
  const out: DatasetEntry[] = [];
  for (const e of entries) {
    if (seen.has(e.pageUrl)) continue;
    seen.add(e.pageUrl);
    out.push(e);
  }
  return out;
}
