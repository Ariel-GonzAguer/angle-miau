/**
 * Matching por ángulo (REQ-001): compara la pose del visor con cada entrada
 * del dataset y ordena por cercanía. Utilidad pura, sin dependencias de red
 * ni de React — testeable y reutilizable (futura búsqueda por poses/manos).
 *
 * Distancia ponderada en "grados ponderados": yaw y pitch pesan 1.0 (se ven
 * claramente en la foto), roll 0.5 (una cabeza inclinada se confunde con
 * yaw+pitch en 2D; ponderarlo fuerte empeoraría la relevancia — decisión del
 * spec). El yaw usa wrap-around: 175° y −175° están a 10°, no a 350°.
 */

import type { DatasetEntry } from '../../scripts/types.ts';

import { normalizeAngle } from './angles.ts';

/** Pose en grados, convención del visor (igual que el dataset). */
export type Pose = { pitch: number; yaw: number; roll: number };

/** Pesos por eje (grados → grados ponderados). */
export const ANGLE_WEIGHTS = { yaw: 1.0, pitch: 1.0, roll: 0.5 } as const;

/** Tolerancia por defecto en grados ponderados (editable, ver assumptions). */
export const DEFAULT_TOLERANCE = 40;

/** Tamaño de página por defecto ("Mostrar más"). */
export const DEFAULT_PAGE_SIZE = 24;

/** Distancia angular ponderada entre dos poses. Siempre ≥ 0. */
export function angleDistance(a: Pose, b: Pose): number {
  const yawDelta = Math.abs(normalizeAngle(a.yaw - b.yaw));
  const pitchDelta = Math.abs(a.pitch - b.pitch);
  const rollDelta = Math.abs(a.roll - b.roll);
  return (
    ANGLE_WEIGHTS.yaw * yawDelta +
    ANGLE_WEIGHTS.pitch * pitchDelta +
    ANGLE_WEIGHTS.roll * rollDelta
  );
}

/** Un resultado de búsqueda: la entrada y qué tan lejos está del ángulo pedido. */
export type AngleMatch = { entry: DatasetEntry; distance: number };

export type SearchOptions = {
  /** Distancia máxima en grados ponderados (default DEFAULT_TOLERANCE). */
  tolerance?: number;
  /** Índice del primer resultado de la página (default 0). */
  offset?: number;
  /** Cantidad de resultados por página (default DEFAULT_PAGE_SIZE). */
  limit?: number;
};

export type SearchResult = {
  /** La página pedida, ordenada por cercanía. */
  items: AngleMatch[];
  /** Total de matches dentro de la tolerancia (independiente de la página). */
  total: number;
  /** `true` si queda al menos un match más allá de esta página. */
  hasMore: boolean;
};

/**
 * Filtra el dataset por distancia ≤ tolerancia, ordena por cercanía y
 * devuelve la página pedida. Las entradas sin pose (no debería haber tras
 * F2, pero el tipo lo permite) no participan del matching.
 *
 * El desempate es por id para que el orden sea estable entre renders con
 * la misma pose (sin "saltos" de tarjetas a igual distancia).
 */
export function searchByAngle(
  dataset: readonly DatasetEntry[],
  pose: Pose,
  options: SearchOptions = {},
): SearchResult {
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE;
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const limit = Math.max(1, Math.floor(options.limit ?? DEFAULT_PAGE_SIZE));

  const matches: AngleMatch[] = [];
  for (const entry of dataset) {
    if (!entry.angles) continue;
    const distance = angleDistance(pose, entry.angles);
    if (distance <= tolerance) matches.push({ entry, distance });
  }
  matches.sort(
    (a, b) => a.distance - b.distance || a.entry.id.localeCompare(b.entry.id),
  );

  const total = matches.length;
  const items = matches.slice(offset, offset + limit);
  return { items, total, hasMore: offset + items.length < total };
}
