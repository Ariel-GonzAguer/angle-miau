/**
 * Tests de validación de config (REQ-001): validateQueries debe fallar con
 * mensaje accionable por cada tipo de config inválida.
 */
import { describe, expect, it } from 'vitest';
import { QUERIES, validateQueries, type QueryConfig } from './queries.ts';

function invalid(over: Partial<QueryConfig>): QueryConfig {
  return { id: 'x', category: 'heads', source: 'wikimedia', terms: 'q', limit: 10, ...over };
}

describe('validateQueries (REQ-001)', () => {
  it('acepta la config curada real', () => {
    expect(() => validateQueries()).not.toThrow();
    expect(QUERIES.length).toBeGreaterThanOrEqual(8);
    expect(QUERIES.filter((q) => q.source === 'wikimedia').length).toBeGreaterThanOrEqual(4);
    expect(QUERIES.filter((q) => q.source === 'nasa').length).toBeGreaterThanOrEqual(2);
  });

  it('cubre las tres categorías con ≥6 queries cada una (REQ-001/F4)', () => {
    for (const category of ['heads', 'poses', 'hands'] as const) {
      const n = QUERIES.filter((q) => q.category === category).length;
      expect(n, `categoría ${category}`).toBeGreaterThanOrEqual(6);
    }
    // Cada categoría con presencia en ambas fuentes (diversidad de licencias).
    for (const category of ['heads', 'poses', 'hands'] as const) {
      expect(QUERIES.some((q) => q.category === category && q.source === 'wikimedia')).toBe(true);
      expect(QUERIES.some((q) => q.category === category && q.source === 'nasa')).toBe(true);
    }
  });

  it('rechaza categoría desconocida con el id en el mensaje', () => {
    expect(() => validateQueries([invalid({ category: 'bodies' as never })]))
      .toThrowError(/"x".*categoría desconocida/);
  });

  it('rechaza fuente desconocida', () => {
    expect(() => validateQueries([invalid({ source: 'unsplash' as never })]))
      .toThrowError(/fuente desconocida/);
  });

  it('rechaza limit no positivo', () => {
    expect(() => validateQueries([invalid({ limit: 0 })])).toThrowError(/limit=0/);
  });

  it('rechaza terms vacíos e ids duplicados', () => {
    expect(() => validateQueries([invalid({ terms: '   ' })])).toThrowError(/términos/);
    expect(() => validateQueries([invalid({ id: 'dup' }), invalid({ id: 'dup' })]))
      .toThrowError(/id duplicado "dup"/);
  });
});
