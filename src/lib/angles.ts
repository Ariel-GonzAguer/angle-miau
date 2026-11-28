/**
 * Utilidades puras de ángulos para el visor 3D y (más adelante) el matching
 * por ángulo contra el dataset. Sin dependencias: todo opera en grados.
 *
 * Convención:
 *  - yaw:   −180..180  (giro horizontal de la cabeza)
 *  - pitch: −90..90    (arriba/abajo)
 *  - roll:  −45..45    (inclinación lateral del cuello)
 */

/** Normaliza cualquier cantidad de grados al rango [−180, 180). */
export function normalizeAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  // `(deg % 360 + 360) % 360` lleva a [0, 360); después corremos el tramo
  // superior (180..360) a (−180..0). El −0 se canonicita a 0 para que el
  // readout nunca muestre "−0°".
  const wrapped = ((deg % 360) + 360) % 360;
  const normalized = wrapped >= 180 ? wrapped - 360 : wrapped;
  return normalized === 0 ? 0 : normalized;
}

/** Recorta un ángulo al rango [min, max]. */
export function clampAngle(deg: number, min: number, max: number): number {
  if (!Number.isFinite(deg)) return min;
  return Math.min(max, Math.max(min, deg));
}

/** Aplica la convención de yaw: normaliza al wrap de ±180°. */
export function clampYaw(deg: number): number {
  return normalizeAngle(deg);
}

/** Aplica la convención de pitch: clamp duro en ±90°. */
export function clampPitch(deg: number): number {
  return clampAngle(deg, -90, 90);
}

/** Aplica la convención de roll: clamp en ±45°. */
export function clampRoll(deg: number): number {
  return clampAngle(deg, -45, 45);
}

/** Redondea a grados enteros para el readout y para comparar con el dataset. */
export function roundAngle(deg: number): number {
  return Math.round(deg);
}

/**
 * Readout textual del ángulo actual, ej: `pitch 12° · yaw −35° · roll 0°`.
 * Usa el signo menos tipográfico (U+2212) que se lee mejor en la UI oscura.
 */
export function formatAngles(pitch: number, yaw: number, roll: number): string {
  const fmt = (deg: number): string => {
    const rounded = roundAngle(normalizeAngle(deg));
    const value = Math.abs(rounded);
    const sign = rounded < 0 ? '\u2212' : '';
    return `${sign}${value}\u00B0`;
  };
  return `pitch ${fmt(pitch)} · yaw ${fmt(yaw)} · roll ${fmt(roll)}`;
}
