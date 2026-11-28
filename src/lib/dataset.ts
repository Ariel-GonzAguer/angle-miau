/**
 * Carga del dataset (REQ-002): fetch del JSON estático servido por el propio
 * sitio (`public/data/dataset.json`, generado por el pipeline de F2) con
 * validación estructural. Puro y sin React para poder testearlo en Node.
 */

import type { DatasetEntry } from '../../scripts/types.ts';

/** Ruta pública del dataset (archivo estático; Netlify lo sirve tal cual). */
export const DATASET_URL = '/data/dataset.json';

/**
 * Valida la forma mínima del dataset y la devuelve tipada. Lanza Error con
 * mensaje accionable en español ante archivo corrupto o incompleto: la UI
 * muestra ese mensaje junto al botón "Reintentar" (nunca rompe la página).
 *
 * Se exigen los campos que la tarjeta de resultados necesita; `angles` es
 * opcional (el matching salta entradas sin pose).
 */
export function parseDataset(raw: unknown): DatasetEntry[] {
  if (!Array.isArray(raw)) {
    throw new Error('el dataset no es un arreglo de entradas (JSON inválido)');
  }
  return raw.map((rawEntry, i) => {
    if (typeof rawEntry !== 'object' || rawEntry === null) {
      throw new Error(`entrada ${i} del dataset no es un objeto`);
    }
    const record = rawEntry as Record<string, unknown>;
    for (const key of ['id', 'pageUrl', 'imageUrl', 'author', 'license', 'source'] as const) {
      const value = record[key];
      if (typeof value !== 'string' || value.length === 0) {
        throw new Error(`entrada ${i} del dataset sin campo "${key}" válido`);
      }
    }
    return rawEntry as DatasetEntry;
  });
}

/** Fetch + validación del dataset estático. */
export async function fetchDataset(): Promise<DatasetEntry[]> {
  const res = await fetch(DATASET_URL);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} al pedir ${DATASET_URL}`);
  }
  return parseDataset(await res.json());
}
