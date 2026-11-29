/**
 * Suite de integridad del dataset generado (REQ-005, sub-tarea 4.3; v2 en
 * F4 con las tres categorías). Si `public/data/dataset.json` existe
 * (corrida de ingesta ya ejecutada), valida schema por categoría, rangos de
 * ángulos/landmarks, licencias no vacías y que cada thumb referenciado
 * exista. Si no existe (clone fresco), los tests se saltean.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DatasetEntry } from './types.ts';

const DATASET = 'public/data/dataset.json';
const REPORT = 'public/data/ingest-report.json';

const hasDataset = existsSync(DATASET);
const entries: DatasetEntry[] = hasDataset
  ? (JSON.parse(readFileSync(DATASET, 'utf8')) as DatasetEntry[])
  : [];
const ids = new Set(entries.map((e) => e.id));

/**
 * Invariante de landmarks (REQ-001/F4): coordenadas normalizadas redondeadas
 * a 3 decimales. x/y son coordenadas de imagen (0..1, con extrapolación de
 * borde mínima tolerada — MediaPipe extrapola landmarks casi fuera de cuadro
 * y el clamp a [0,1] los documenta como borde); z es profundidad relativa a
 * la cadera media y puede ser negativa (aclaración registrada en el change
 * log de la spec F4).
 */
function expectLandmarkSane(entry: DatasetEntry, expectedLength: number): void {
  expect(entry.landmarks!.length).toBe(expectedLength);
  for (const lm of entry.landmarks!) {
    for (const [name, c] of [['x', lm.x], ['y', lm.y], ['z', lm.z]] as const) {
      expect(Number.isFinite(c), `${name} no finito en ${entry.id}`).toBe(true);
      expect(c).toBe(Number(c.toFixed(3)));
    }
    expect(Math.abs(lm.x)).toBeLessThanOrEqual(1.2);
    expect(Math.abs(lm.y)).toBeLessThanOrEqual(1.2);
    expect(lm.z).toBeGreaterThanOrEqual(-2);
    expect(lm.z).toBeLessThanOrEqual(2);
  }
}

describe.skipIf(!hasDataset)('integridad de public/data/dataset.json', () => {
  it('no está vacío y no tiene ids duplicados', () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(ids.size).toBe(entries.length);
  });

  it('cada entrada cumple el schema DatasetEntry con atribución completa y categoría válida', () => {
    for (const e of entries) {
      expect(e.id, JSON.stringify(e)).toMatch(/\S/);
      expect(['wikimedia', 'nasa']).toContain(e.source);
      expect(e.pageUrl).toMatch(/^https:\/\//);
      expect(e.imageUrl).toMatch(/^data\/thumbs\//);
      expect(e.author.trim(), `autor vacío en ${e.id}`).not.toBe('');
      expect(e.license.trim(), `licencia vacía en ${e.id}`).not.toBe('');
      expect(['heads', 'poses', 'hands'], `categoría inválida en ${e.id}`).toContain(e.category);
      expect(e.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });

  it('heads: ángulos de cabeza en rango y confianza ≥ umbral', () => {
    const heads = entries.filter((e) => e.category === 'heads');
    expect(heads.length).toBeGreaterThan(0);
    for (const e of heads) {
      expect(e.angles, `sin angles en ${e.id}`).toBeDefined();
      expect(e.landmarks, `head con landmarks: ${e.id}`).toBeUndefined();
      const { pitch, yaw, roll } = e.angles!;
      expect(pitch).toBe(Math.trunc(pitch));
      expect(yaw).toBe(Math.trunc(yaw));
      expect(roll).toBe(Math.trunc(roll));
      expect(pitch).toBeGreaterThanOrEqual(-90);
      expect(pitch).toBeLessThanOrEqual(90);
      expect(yaw).toBeGreaterThanOrEqual(-180);
      expect(yaw).toBeLessThanOrEqual(180);
      expect(roll).toBeGreaterThanOrEqual(-45);
      expect(roll).toBeLessThanOrEqual(45);
      expect(e.poseConfidence!).toBeGreaterThanOrEqual(0.5); // umbral de descarte
      expect(e.poseConfidence!).toBeLessThanOrEqual(1);
    }
  });

  it('poses: 33 landmarks en rango y confianza 0..1', () => {
    const poses = entries.filter((e) => e.category === 'poses');
    expect(poses.length).toBeGreaterThan(0);
    for (const e of poses) {
      expect(e.angles).toBeUndefined();
      expect(e.hand).toBeUndefined();
      expectLandmarkSane(e, 33);
      expect(e.poseConfidence).toBeGreaterThanOrEqual(0);
      expect(e.poseConfidence).toBeLessThanOrEqual(1);
    }
  });

  it('hands: 21 landmarks + handedness válido', () => {
    const hands = entries.filter((e) => e.category === 'hands');
    expect(hands.length).toBeGreaterThan(0);
    for (const e of hands) {
      expect(e.angles).toBeUndefined();
      expectLandmarkSane(e, 21);
      expect(['left', 'right'], `handedness inválida en ${e.id}`).toContain(e.hand);
    }
  });

  it('las tres categorías están pobladas por encima del mínimo del guard', () => {
    const count = (cat: DatasetEntry['category']) => entries.filter((e) => e.category === cat).length;
    expect(count('heads')).toBeGreaterThanOrEqual(300); // objetivo indicativo F2
    expect(count('poses')).toBeGreaterThanOrEqual(10);
    expect(count('hands')).toBeGreaterThanOrEqual(10);
  });

  it('cada imageUrl existe como thumb publicado', () => {
    for (const e of entries) {
      expect(existsSync(`public/${e.imageUrl}`), `falta thumb de ${e.id}`).toBe(true);
    }
  });

  it('el reporte de ingesta es coherente con el dataset (v2)', () => {
    expect(existsSync(REPORT)).toBe(true);
    const report = JSON.parse(readFileSync(REPORT, 'utf8')) as {
      totals: { accepted: number; byCategory: Record<string, number> };
      buckets: Record<'pitch' | 'yaw' | 'roll', Record<string, number>>;
      failedQueries: unknown[];
    };
    expect(report.totals.accepted).toBe(entries.length);
    for (const cat of ['heads', 'poses', 'hands'] as const) {
      expect(report.totals.byCategory[cat]).toBe(entries.filter((e) => e.category === cat).length);
    }
    // Los buckets cubren todas las heads (sólo ellas tienen ángulos).
    const headsCount = entries.filter((e) => e.category === 'heads').length;
    for (const axis of ['pitch', 'yaw', 'roll'] as const) {
      const sum = Object.values(report.buckets[axis]).reduce((a, b) => a + b, 0);
      expect(sum, `buckets de ${axis} inconsistentes`).toBe(headsCount);
    }
    expect(report.failedQueries).toEqual([]);
  });
});
