import { describe, expect, it } from 'vitest';

import {
  clampAngle,
  clampPitch,
  clampRoll,
  clampYaw,
  formatAngles,
  normalizeAngle,
  roundAngle,
} from './angles';

describe('normalizeAngle', () => {
  it('deja los ángulos dentro de [−180, 180)', () => {
    expect(normalizeAngle(0)).toBe(0);
    expect(normalizeAngle(90)).toBe(90);
    expect(normalizeAngle(-90)).toBe(-90);
    expect(normalizeAngle(180)).toBe(-180); // 180 y −180 son la misma pose
    expect(normalizeAngle(-180)).toBe(-180);
  });

  it('envuelve alrededor de ±180 (wrap-around)', () => {
    expect(normalizeAngle(185)).toBe(-175);
    expect(normalizeAngle(-185)).toBe(175);
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(-360)).toBe(0);
    expect(normalizeAngle(540)).toBe(-180);
    expect(normalizeAngle(720)).toBe(0);
  });

  it('tolera entradas no finitas sin NaN', () => {
    expect(normalizeAngle(Number.NaN)).toBe(0);
    expect(normalizeAngle(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('clamps por convención', () => {
  it('pitch se recorta duro en ±90', () => {
    expect(clampPitch(95)).toBe(90);
    expect(clampPitch(-95)).toBe(-90);
    expect(clampPitch(42)).toBe(42);
  });

  it('roll se recorta en ±45', () => {
    expect(clampRoll(60)).toBe(45);
    expect(clampRoll(-60)).toBe(-45);
    expect(clampRoll(10)).toBe(10);
  });

  it('yaw normaliza al wrap en vez de recortar', () => {
    expect(clampYaw(200)).toBe(-160);
    expect(clampYaw(-200)).toBe(160);
    expect(clampYaw(179)).toBe(179);
  });

  it('clampAngle genérico respeta min/max', () => {
    expect(clampAngle(15, -10, 10)).toBe(10);
    expect(clampAngle(-15, -10, 10)).toBe(-10);
  });
});

describe('formatAngles', () => {
  it('formatea el readout con signo tipográfico y grados', () => {
    expect(formatAngles(12, -35, 0)).toBe('pitch 12\u00B0 \u00B7 yaw \u221235\u00B0 \u00B7 roll 0\u00B0');
  });

  it('normaliza antes de mostrar (yaw 200 se ve como \u2212160)', () => {
    expect(formatAngles(0, 200, 0)).toBe('pitch 0\u00B0 \u00B7 yaw \u2212160\u00B0 \u00B7 roll 0\u00B0');
  });

  it('nunca muestra "\u22120\u00B0"', () => {
    expect(formatAngles(-0.2, -0.4, 0.1)).toBe('pitch 0\u00B0 \u00B7 yaw 0\u00B0 \u00B7 roll 0\u00B0');
  });
});

describe('roundAngle', () => {
  it('redondea a enteros', () => {
    expect(roundAngle(12.4)).toBe(12);
    expect(roundAngle(-12.6)).toBe(-13);
  });
});
