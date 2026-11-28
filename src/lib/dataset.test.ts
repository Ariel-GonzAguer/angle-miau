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

  it('integra con el dataset real de F2 (≥300 entradas, todas con pose)', () => {
    const raw = JSON.parse(readFileSync('public/data/dataset.json', 'utf8')) as unknown;
    const entries = parseDataset(raw);
    expect(entries.length).toBeGreaterThanOrEqual(300);
    expect(entries.every((e) => e.angles !== undefined)).toBe(true);
    expect(entries.every((e) => e.imageUrl.startsWith('data/thumbs/'))).toBe(true);
  });
});
