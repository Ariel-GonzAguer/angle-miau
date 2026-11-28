/**
 * Tests de similitud de poses y manos (REQ-002/F4): pose idéntica = 1.0,
 * espejada con simetría esperada alta, vectores inválidos → 0, presets
 * consistentes.
 */
import { describe, expect, it } from 'vitest';
import type { EntryLandmark } from '../../scripts/types.ts';
import {
  HAND_PRESETS,
  POSE_PRESETS,
  cosineSimilarity01,
  handFeatureVector,
  handSimilarity,
  poseFeatureVector,
  poseSimilarity,
} from './poses.ts';

/** Landmarks de pose sintética: 33 puntos, los 8 clave en posiciones dadas. */
function syntheticPose(core: Record<number, [number, number, number]>): EntryLandmark[] {
  return Array.from({ length: 33 }, (_, i) => {
    const p = core[i];
    return p ? { x: p[0], y: p[1], z: p[2] } : { x: 0, y: 0, z: 0 };
  });
}

/** Mano sintética: 21 puntos, los 7 clave en posiciones dadas. */
function syntheticHand(core: Record<number, [number, number, number]>): EntryLandmark[] {
  return Array.from({ length: 21 }, (_, i) => {
    const p = core[i];
    return p ? { x: p[0], y: p[1], z: p[2] } : { x: 0, y: 0, z: 0 };
  });
}

describe('cosineSimilarity01 (REQ-002/F4)', () => {
  it('vectores idénticos = 1.0', () => {
    expect(cosineSimilarity01([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 12);
    expect(cosineSimilarity01([0.1, -0.5, 2, 0], [0.1, -0.5, 2, 0])).toBeCloseTo(1, 12);
  });

  it('opuestos = 0 y ortogonales = 0.5 (mapeo (cos+1)/2)', () => {
    expect(cosineSimilarity01([1, 0], [-1, 0])).toBe(0);
    expect(cosineSimilarity01([1, 0], [0, 1])).toBe(0.5);
  });

  it('inválidos → 0: largos distintos, vacíos, no finitos, magnitud nula', () => {
    expect(cosineSimilarity01([1, 2], [1, 2, 3])).toBe(0);
    expect(cosineSimilarity01([], [])).toBe(0);
    expect(cosineSimilarity01([NaN, 1], [NaN, 1])).toBe(0);
    expect(cosineSimilarity01([0, 0], [0, 0])).toBe(0);
    expect(cosineSimilarity01([Infinity, 1], [1, 1])).toBe(0);
  });
});

describe('poseSimilarity (REQ-002/F4)', () => {
  const standing: Record<number, [number, number, number]> = {
    11: [0.59, 0.3, 0], 12: [0.41, 0.3, 0],
    13: [0.61, 0.44, 0], 14: [0.39, 0.44, 0],
    23: [0.56, 0.55, 0], 24: [0.44, 0.55, 0],
    25: [0.56, 0.75, 0], 26: [0.44, 0.75, 0],
  };

  it('pose idéntica = 1.0, también trasladada y escalada (invariancia)', () => {
    expect(poseSimilarity(syntheticPose(standing), syntheticPose(standing))).toBeCloseTo(1, 12);
    // Trasladada (persona en otro lado del frame) y con escala uniforme.
    const moved = Object.fromEntries(
      Object.entries(standing).map(([k, [x, y, z]]) => [k, [x * 0.6 + 0.15, y * 0.6 + 0.1, z]]),
    );
    expect(poseSimilarity(syntheticPose(standing), syntheticPose(moved as typeof standing))).toBeCloseTo(1, 12);
  });

  it('pose espejada (lados anatómicos intercambiados) = la misma pose', () => {
    // La misma postura con los lados intercambiados (la persona "hacia el
    // otro lado"): poseSimilarity la matchea vía la comparación espejada.
    const mirrored: Record<number, [number, number, number]> = {
      11: standing[12]!, 12: standing[11]!,
      13: standing[14]!, 14: standing[13]!,
      23: standing[24]!, 24: standing[23]!,
      25: standing[26]!, 26: standing[25]!,
    };
    expect(poseSimilarity(syntheticPose(standing), syntheticPose(mirrored))).toBeCloseTo(1, 12);
  });

  it('poses distintas puntúan más bajo que la idéntica', () => {
    const sitting: Record<number, [number, number, number]> = {
      11: [0.58, 0.32, 0], 12: [0.42, 0.32, 0],
      13: [0.6, 0.46, 0], 14: [0.4, 0.46, 0],
      23: [0.56, 0.58, 0], 24: [0.44, 0.58, 0],
      25: [0.6, 0.56, 0.12], 26: [0.48, 0.56, 0.12],
    };
    const same = poseSimilarity(syntheticPose(standing), syntheticPose(standing));
    const diff = poseSimilarity(syntheticPose(standing), syntheticPose(sitting));
    expect(diff).toBeLessThan(same);
    expect(diff).toBeGreaterThan(0);
  });

  it('landmarks inválidos → 0: largo incorrecto, no finitos, vacío', () => {
    expect(poseSimilarity([], syntheticPose(standing))).toBe(0);
    expect(poseSimilarity(syntheticPose(standing).slice(0, 20), syntheticPose(standing))).toBe(0);
    const withNaN = syntheticPose(standing);
    withNaN[13] = { x: NaN, y: 0, z: 0 };
    expect(poseSimilarity(withNaN, syntheticPose(standing))).toBe(0);
  });
});

describe('handSimilarity (REQ-002/F4)', () => {
  const openHand: Record<number, [number, number, number]> = {
    0: [0.5, 0.7, 0],
    4: [0.38, 0.58, 0],
    8: [0.44, 0.47, 0], 12: [0.5, 0.45, 0], 16: [0.56, 0.47, 0], 20: [0.61, 0.5, 0],
    9: [0.47, 0.58, 0],
  };

  it('mano idéntica = 1.0', () => {
    expect(handSimilarity(
      { landmarks: syntheticHand(openHand), hand: 'right' },
      { landmarks: syntheticHand(openHand), hand: 'right' },
    )).toBe(1);
  });

  it('misma forma con lado distinto se compara espejada y queda alta (≥0.8)', () => {
    // Una mano izquierda en el frame tiene coordenadas espejadas respecto de
    // una derecha con la misma pose; handSimilarity espeja x para comparar.
    const mirroredLeft = Object.fromEntries(
      Object.entries(openHand).map(([k, [x, y, z]]) => [k, [1 - x, y, z]]),
    );
    const sim = handSimilarity(
      { landmarks: syntheticHand(mirroredLeft as typeof openHand), hand: 'left' },
      { landmarks: syntheticHand(openHand), hand: 'right' },
    );
    expect(sim).toBeGreaterThanOrEqual(0.8);
    expect(sim).toBeLessThanOrEqual(1);
  });

  it('mano inválida → 0: largo incorrecto o no finito', () => {
    expect(handSimilarity({ landmarks: [] }, { landmarks: syntheticHand(openHand) })).toBe(0);
    expect(handSimilarity({ landmarks: syntheticHand(openHand).slice(0, 10) }, { landmarks: syntheticHand(openHand) })).toBe(0);
  });

  it('handFeatureVector valida 21 landmarks', () => {
    expect(handFeatureVector(syntheticHand(openHand))).not.toBeNull();
    expect(handFeatureVector(syntheticPose({ 0: [0.5, 0.5, 0] }))).toBeNull(); // 33 ≠ 21
  });
});

describe('presets (REQ-002/F4)', () => {
  it('≥6 de cuerpo y ≥4 de manos, con id y etiqueta en español', () => {
    expect(POSE_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(HAND_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const p of [...POSE_PRESETS, ...HAND_PRESETS]) {
      expect(p.id).toMatch(/^[a-z-]+$/);
      expect(p.label.length).toBeGreaterThan(2);
      expect(p.vector.length).toBeGreaterThan(0);
      expect(p.vector.every(Number.isFinite)).toBe(true);
    }
  });

  it('cada preset matchea su propia forma con similitud 1.0 vía landmarks', () => {
    for (const preset of POSE_PRESETS) {
      // Reconstruir landmarks sintéticos desde el vector (8 puntos clave).
      const lms = Array.from({ length: 33 }, (_, i) => {
        const idx = [11, 12, 13, 14, 23, 24, 25, 26].indexOf(i);
        const p = idx >= 0 ? [preset.vector[idx * 3]!, preset.vector[idx * 3 + 1]!, preset.vector[idx * 3 + 2]!] : null;
        return p ? { x: p[0]!, y: p[1]!, z: p[2]! } : { x: 0, y: 0, z: 0 };
      });
      expect(poseSimilarity(lms, lms)).toBeCloseTo(1, 12);
    }
  });
});
