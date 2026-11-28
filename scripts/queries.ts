/**
 * Config curada de búsquedas del pipeline de ingesta.
 *
 * Cada query apunta a una fuente concreta (Wikimedia Commons o NASA Images)
 * con términos orientados a retratos con variedad de ángulos de cabeza.
 * Los límites apuntan a un dataset inicial de 300–800 entradas de la
 * categoría `heads` después de descartes (sin rostro, sin licencia, errores).
 */

/** Fuente de datos soportada por el pipeline. */
export type Source = 'wikimedia' | 'nasa';

/** Categoría única del dataset en esta fase. */
export type Category = 'heads';

/** Una búsqueda curada: términos + fuente + límite de resultados crudos. */
export interface QueryConfig {
  /** Identificador estable, usado en el reporte de ingesta. */
  id: string;
  /** Categoría del dataset (solo `heads` en esta fase). */
  category: Category;
  /** Fuente que sirve los resultados. */
  source: Source;
  /** Términos de búsqueda en inglés (los catálogos están mayormente en EN). */
  terms: string;
  /** Límite de resultados crudos a pedir antes de descartes. */
  limit: number;
}

/**
 * Queries de heads. Suma de límites ≈ 1000 resultados crudos; tras descartes
 * típicos (pinturas sin rostro visible, metadatos faltantes, errores de red)
 * se espera un dataset final de 300–800 entradas.
 */
export const QUERIES: readonly QueryConfig[] = [
  // — Wikimedia Commons: pinturas y fotos con ángulos variados —
  { id: 'wm-looking-up', category: 'heads', source: 'wikimedia', terms: 'portrait looking up', limit: 120 },
  { id: 'wm-looking-down', category: 'heads', source: 'wikimedia', terms: 'portrait looking down', limit: 120 },
  { id: 'wm-profile', category: 'heads', source: 'wikimedia', terms: 'portrait profile face', limit: 150 },
  { id: 'wm-three-quarter', category: 'heads', source: 'wikimedia', terms: 'portrait three quarter view head', limit: 150 },
  { id: 'wm-looking-away', category: 'heads', source: 'wikimedia', terms: 'portrait looking away gaze', limit: 100 },
  { id: 'wm-head-study', category: 'heads', source: 'wikimedia', terms: 'head study painting portrait', limit: 120 },
  // — NASA Images: retratos de astronautas, PD garantizada —
  { id: 'nasa-astronaut-portrait', category: 'heads', source: 'nasa', terms: 'astronaut portrait', limit: 100 },
  { id: 'nasa-crew-headshot', category: 'heads', source: 'nasa', terms: 'crew portrait', limit: 80 },
  { id: 'nasa-training-portrait', category: 'heads', source: 'nasa', terms: 'astronaut training portrait', limit: 60 },
] as const;

const VALID_SOURCES: readonly Source[] = ['wikimedia', 'nasa'];
const VALID_CATEGORIES: readonly Category[] = ['heads'];

/**
 * Valida la config al arrancar del pipeline. Falla con un mensaje claro
 * (incluyendo el id de la query problemática) si algo está mal.
 *
 * @throws Error con mensaje accionable si la config no cumple el contrato.
 */
export function validateQueries(queries: readonly QueryConfig[] = QUERIES): void {
  if (!Array.isArray(queries) || queries.length === 0) {
    throw new Error('Config inválida: QUERIES está vacío o no es un array.');
  }

  const seenIds = new Set<string>();
  for (const q of queries) {
    if (!q.id || typeof q.id !== 'string') {
      throw new Error(`Config inválida: query sin id válido (id=${JSON.stringify(q.id)}).`);
    }
    if (seenIds.has(q.id)) {
      throw new Error(`Config inválida: id duplicado "${q.id}".`);
    }
    seenIds.add(q.id);

    if (!VALID_CATEGORIES.includes(q.category)) {
      throw new Error(
        `Config inválida: query "${q.id}" tiene categoría desconocida "${q.category}" (válidas: ${VALID_CATEGORIES.join(', ')}).`,
      );
    }
    if (!VALID_SOURCES.includes(q.source)) {
      throw new Error(
        `Config inválida: query "${q.id}" tiene fuente desconocida "${q.source}" (válidas: ${VALID_SOURCES.join(', ')}).`,
      );
    }
    if (!q.terms || q.terms.trim().length === 0) {
      throw new Error(`Config inválida: query "${q.id}" no tiene términos de búsqueda.`);
    }
    if (!Number.isInteger(q.limit) || q.limit <= 0) {
      throw new Error(`Config inválida: query "${q.id}" tiene limit=${q.limit} (debe ser entero > 0).`);
    }
  }
}
