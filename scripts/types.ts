/**
 * Tipos comunes del pipeline de ingesta: la entrada de dataset normalizada
 * (misma forma en la web y en `public/data/dataset.json`) y el dedup por
 * página original (REQ-002).
 */

/** Fuente de origen de una entrada. */
export type EntrySource = 'wikimedia' | 'nasa';

/** Categorías del dataset (F4): cabeza, pose de cuerpo, manos. */
export type EntryCategory = 'heads' | 'poses' | 'hands';

/**
 * Entrada aún sin categoría: los normalizers por fuente no conocen la
 * categoría (viene de la query, la asigna ingest.ts). Evita repetir el bug
 * de F4 donde todas las entradas nacían 'heads'.
 */
export type UncategorizedEntry = Omit<DatasetEntry, 'category'>;

/** Landmark normalizado del frame (0..1, 3 decimales) para poses/manos. */
export interface EntryLandmark {
  x: number;
  y: number;
  z: number;
}

/**
 * Entrada del dataset: metadatos de atribución + detección según categoría.
 *
 * Campos por categoría (REQ-001/F4, compatible hacia atrás):
 *  - heads:  `angles` + `poseConfidence` (F2, sin cambios).
 *  - poses:  `landmarks` (33) + `poseConfidence`.
 *  - hands:  `landmarks` (21) + `hand`.
 */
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
  /** heads: pose estimada por headpose.ts (convención del visor, grados enteros). */
  angles?: { pitch: number; yaw: number; roll: number };
  /** Confianza proxy (0..1): heads (F2) y poses (F4, visibilidad media core). */
  poseConfidence?: number;
  /** poses/hands: landmarks normalizados (33 cuerpo / 21 mano), 3 decimales. */
  landmarks?: EntryLandmark[];
  /** hands: mano del sujeto según handedness del modelo (imagen no espejada). */
  hand?: 'left' | 'right';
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
