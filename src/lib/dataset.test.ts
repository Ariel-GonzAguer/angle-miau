/**
 * Tests del loader de dataset (REQ-002): validación estructural con mensajes
 * accionables + integración contra el dataset real generado por F2.
 */

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseDataset } from './dataset.ts';

const VALID = {
  id: 'x',
  source: 'nasa',
  pageUrl: 'https://example.com/x',
  imageUrl: 'data/thumbs/x.jpg',
  author: 'NASA',
  license: 'Public Domain (NASA)',
  licenseUrl: '',
  category: 'heads',
  fetchedAt: '2026-11-28T00:00:00Z',
  angles: { pitch: 0, yaw: 0, roll: 0 },
  poseConfidence: 1,
};

describe('parseDataset', () => {
  it('acepta un arreglo de entradas bien formadas', () => {
    const entries = parseDataset([{ ...VALID }]);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.id).toBe('x');
  });

  it('rechaza lo que no es un arreglo, con mensaje claro', () => {
    expect(() => parseDataset({ nope: true })).toThrowError(/no es un arreglo/);
    expect(() => parseDataset('<html>error</html>')).toThrowError(/no es un arreglo/);
  });

  it('rechaza entradas con campos faltantes indicando el índice y el campo', () => {
    const sinAutor = { ...VALID, author: '' };
    expect(() => parseDataset([sinAutor])).toThrowError(/entrada 0.*"author"/);
    const sinUrl = { ...VALID, pageUrl: 42 };
    expect(() => parseDataset([{ ...VALID }, sinUrl])).toThrowError(/entrada 1.*"pageUrl"/);
  });

  it('rechaza entradas que no son objetos', () => {
    expect(() => parseDataset(['string', 42, null])).toThrowError(/entrada 0/);
  });

  it('integra con el dataset real v2 (≥300 entradas, por categoría — REQ-001/F4)', () => {
    const raw = JSON.parse(readFileSync('public/data/dataset.json', 'utf8')) as unknown;
    const entries = parseDataset(raw);
    expect(entries.length).toBeGreaterThanOrEqual(300);
    // Toda entrada v2 tiene categoría válida y thumb local (sin terceros).
    expect(entries.every((e) => ['heads', 'poses', 'hands'].includes(e.category))).toBe(true);
    expect(entries.every((e) => e.imageUrl.startsWith('data/thumbs/'))).toBe(true);
    // Invariantes por categoría: heads con ángulos; poses con 33 landmarks;
    // hands con 21 landmarks + lado.
    const heads = entries.filter((e) => e.category === 'heads');
    const poses = entries.filter((e) => e.category === 'poses');
    const hands = entries.filter((e) => e.category === 'hands');
    expect(heads.length).toBeGreaterThanOrEqual(300);
    expect(heads.every((e) => e.angles !== undefined && e.landmarks === undefined)).toBe(true);
    for (const e of [...poses, ...hands]) {
      expect(e.angles).toBeUndefined();
      expect(e.landmarks?.length).toBe(e.category === 'poses' ? 33 : 21);
      for (const lm of e.landmarks ?? []) {
        // x/y coordenadas de imagen (0..1 con extrapolación de borde mínima);
        // z es profundidad relativa a la cadera media (puede ser negativa).
        for (const [name, c] of [['x', lm.x], ['y', lm.y], ['z', lm.z]] as const) {
          expect(Number.isFinite(c), `${name} no finito en ${e.id}`).toBe(true);
          expect(Number(c.toFixed(3))).toBe(c);
        }
        expect(Math.abs(lm.x)).toBeLessThanOrEqual(1.2);
        expect(Math.abs(lm.y)).toBeLessThanOrEqual(1.2);
        expect(lm.z).toBeGreaterThanOrEqual(-2);
        expect(lm.z).toBeLessThanOrEqual(2);
      }
    }
    expect(hands.every((e) => e.hand === 'left' || e.hand === 'right')).toBe(true);
  });
});
