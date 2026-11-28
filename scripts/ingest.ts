/**
 * Entrypoint del pipeline de ingesta (`pnpm ingest [--sample]`).
 *
 * Fases del pipeline (se completan por TASK en esta fase):
 *   1. Validar config de queries          — TASK-001
 *   2. Consultar APIs y normalizar        — TASK-002
 *   3. Descargar thumbnails a .cache/     — TASK-002
 *   4. Estimar pose con Face Landmarker   — TASK-003
 *   5. Generar dataset + reporte          — TASK-004
 */
import { QUERIES, validateQueries } from './queries.ts';

/** Modo sample: límite reducido por query para corridas rápidas (REQ-005). */
const SAMPLE_LIMIT = 20;

async function main(): Promise<void> {
  const sample = process.argv.includes('--sample');

  // Fase 1: la config se valida siempre al arrancar (REQ-001).
  validateQueries();
  const queries = sample
    ? QUERIES.map((q) => ({ ...q, limit: Math.min(q.limit, SAMPLE_LIMIT) }))
    : QUERIES;

  console.log(`[ingest] ${queries.length} queries (${sample ? 'sample' : 'completa'}), suma de límites: ${queries.reduce((n, q) => n + q.limit, 0)}`);
  for (const q of queries) {
    console.log(`[ingest]   ${q.id.padEnd(22)} ${q.source.padEnd(9)} limit=${q.limit}  terms="${q.terms}"`);
  }

  // Fases 2–5: implementadas en TASK-002..004.
  console.log('[ingest] TODO: clientes, descarga, headpose y salida (TASK-002..004).');
}

main().catch((err: unknown) => {
  console.error('[ingest] Falló el pipeline:', err instanceof Error ? err.message : err);
  process.exit(1);
});
