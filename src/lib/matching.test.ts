/**
 * Tests de matching por ángulo (REQ-001 / VAL-002): orden por cercanía,
 * wrap-around de yaw, tolerancia y paginación sin solapes.
 */

import { describe, expect, it } from 'vitest';

import type { DatasetEntry } from '../../scripts/types.ts';

import { angleDistance, searchByAngle } from './matching.ts';

/** Entrada mínima de dataset con la pose indicada. */
function entry(id: string, pitch = 0, yaw = 0, roll = 0): DatasetEntry {
  return {
    id,
    source: 'nasa',
    pageUrl: `https://example.com/${id}`,
    imageUrl: `data/thumbs/${id}.jpg`,
    author: 'A',
    license: 'Public Domain (NASA)',
    licenseUrl: '',
    category: 'heads',
    fetchedAt: '2026-11-28T00:00:00Z',
    angles: { pitch, yaw, roll },
    poseConfidence: 1,
  };
}

describe('angleDistance', () => {
  it('es 0 para poses idénticas', () => {
    expect(angleDistance({ pitch: 10, yaw: -20, roll: 5 }, { pitch: 10, yaw: -20, roll: 5 })).toBe(0);
  });

  it('usa wrap-around de yaw: 175° vs −175° están a 10°, no a 350°', () => {
    const d = angleDistance({ pitch: 0, yaw: 175, roll: 0 }, { pitch: 0, yaw: -175, roll: 0 });
    expect(d).toBe(10);
  });

  it('pondera el roll la mitad (0.5)', () => {
    const d = angleDistance({ pitch: 0, yaw: 0, roll: 10 }, { pitch: 0, yaw: 0, roll: 0 });
    expect(d).toBe(5);
  });

  it('suma los tres ejes con sus pesos', () => {
    // yaw 30*1 + pitch 10*1 + roll 8*0.5
    const d = angleDistance({ pitch: 10, yaw: 30, roll: 8 }, { pitch: 0, yaw: 0, roll: 0 });
    expect(d).toBe(44);
  });
});

describe('searchByAngle', () => {
  const dataset = [
    entry('cercana', 5, -8, 2), // distancia ≈ 5+8+1 = 14
    entry('media', 0, -20, 0), // distancia 20
    entry('lejana', -60, 120, 0), // muy fuera de tolerancia
    entry('sin-pose'), // sin angles: no participa (forzada abajo)
  ];
  // Quito la pose de la cuarta para cubrir el filtro de entradas sin pose.
  delete (dataset[3] as DatasetEntry).angles;

  const pose = { pitch: 0, yaw: 0, roll: 0 };

  it('ordena por cercanía y excluye fuera de tolerancia y sin pose', () => {
    const { items, total } = searchByAngle(dataset, pose, { tolerance: 40, limit: 10 });
    expect(items.map((m) => m.entry.id)).toEqual(['cercana', 'media']);
    expect(total).toBe(2);
    expect(items[0]?.distance).toBeLessThan(items[1]?.distance ?? Infinity);
  });

  it('la tolerancia por defecto es 40 grados ponderados', () => {
    // "media" (distancia 20) entra; una entrada a distancia exacta 41 no.
    const borde = entry('borde', 0, 41, 0);
    const { total } = searchByAngle([...dataset, borde], pose);
    expect(total).toBe(2); // borde queda fuera (41 > 40)
    const dentro = entry('dentro', 0, 40, 0);
    expect(searchByAngle([...dataset, dentro], pose).total).toBe(3); // 40 ≤ 40 (inclusivo)
  });

  it('pagina sin solapes y reporta total y hasMore', () => {
    const muchos: DatasetEntry[] = [];
    for (let i = 0; i < 30; i++) muchos.push(entry(`e${String(i).padStart(2, '0')}`, 0, i - 5, 0));
    const page1 = searchByAngle(muchos, pose, { tolerance: 40, limit: 24, offset: 0 });
    const page2 = searchByAngle(muchos, pose, { tolerance: 40, limit: 24, offset: 24 });
    expect(page1.items).toHaveLength(24);
    expect(page2.items).toHaveLength(6);
    expect(page1.total).toBe(30);
    expect(page1.hasMore).toBe(true);
    expect(page2.hasMore).toBe(false);
    const ids1 = new Set(page1.items.map((m) => m.entry.id));
    for (const m of page2.items) expect(ids1.has(m.entry.id)).toBe(false); // sin solapes
  });

  it('el desempate a igual distancia es estable por id', () => {
    const { items } = searchByAngle([entry('b'), entry('a')], pose, { limit: 10 });
    expect(items.map((m) => m.entry.id)).toEqual(['a', 'b']);
  });

  it('sin matches devuelve página vacía con hasMore false', () => {
    const { items, total, hasMore } = searchByAngle([entry('lejana', -60, 120)], pose);
    expect(items).toEqual([]);
    expect(total).toBe(0);
    expect(hasMore).toBe(false);
  });
});
