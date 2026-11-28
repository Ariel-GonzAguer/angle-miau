/**
 * Suite de integridad del dataset generado (REQ-005, sub-tarea 4.3).
 * Si `public/data/dataset.json` existe (corrida de ingesta ya ejecutada),
 * valida schema, rangos de ángulos, licencias no vacías y que cada thumb
 * referenciado exista. Si no existe (clone fresco), los tests se saltean.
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

describe.skipIf(!hasDataset)('integridad de public/data/dataset.json', () => {
  it('no está vacío y no tiene ids duplicados', () => {
    expect(entries.length).toBeGreaterThan(0);
    expect(ids.size).toBe(entries.length);
  });

  it('cada entrada cumple el schema DatasetEntry con atribución completa', () => {
    for (const e of entries) {
      expect(e.id, JSON.stringify(e)).toMatch(/\S/);
      expect(['wikimedia', 'nasa']).toContain(e.source);
      expect(e.pageUrl).toMatch(/^https:\/\//);
      expect(e.imageUrl).toMatch(/^data\/thumbs\//);
      expect(e.author.trim(), `autor vacío en ${e.id}`).not.toBe('');
      expect(e.license.trim(), `licencia vacía en ${e.id}`).not.toBe('');
      expect(e.category).toBe('heads');
      expect(e.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });

  it('cada entrada tiene pose en rango y confianza 0..1', () => {
    for (const e of entries) {
      expect(e.angles, `sin angles en ${e.id}`).toBeDefined();
      expect(e.poseConfidence, `sin confidence en ${e.id}`).toBeDefined();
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
      expect(e.poseConfidence!).toBeGreaterThanOrEqual(0);
      expect(e.poseConfidence!).toBeLessThanOrEqual(1);
      expect(e.poseConfidence!).toBeGreaterThanOrEqual(0.5); // umbral de descarte
    }
  });

  it('cada imageUrl existe como thumb publicado', () => {
    for (const e of entries) {
      expect(existsSync(`public/${e.imageUrl}`), `falta thumb de ${e.id}`).toBe(true);
    }
  });

  it('el reporte de ingesta es coherente con el dataset', () => {
    expect(existsSync(REPORT)).toBe(true);
    const report = JSON.parse(readFileSync(REPORT, 'utf8')) as {
      totals: { withPose: number };
      buckets: Record<'pitch' | 'yaw' | 'roll', Record<string, number>>;
    };
    expect(report.totals.withPose).toBe(entries.length);

    // La suma de los buckets de cada eje cubre todas las entradas con pose.
    for (const axis of ['pitch', 'yaw', 'roll'] as const) {
      const sum = Object.values(report.buckets[axis]).reduce((a, b) => a + b, 0);
      expect(sum, `buckets de ${axis} inconsistentes`).toBe(entries.length);
    }
  });
});
