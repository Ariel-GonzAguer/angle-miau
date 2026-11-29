/**
 * Búsqueda de poses y manos por similitud (REQ-002/F4).
 *
 * Mecánica: cada entrada de poses/manos se reduce a un **vector de features**
 * sobre landmarks clave (centrado en un ancla y sin escala: la similitud
 * coseno es invariante a escala y posición del sujeto en el frame) y se
 * compara contra presets (vectores de referencia construidos a mano desde
 * las proporciones del esqueleto de MediaPipe, editables como constantes).
 *
 * - Poses: 8 landmarks clave — hombros (11,12), codos (13,14), caderas
 *   (23,24), rodillas (25,26) — anclados al centro de caderas.
 * - Manos: 7 landmarks clave — muñeca (0), puntas de dedos (4,8,12,16,20),
 *   MCP medio (9, da la orientación de la muñeca) — anclados a la muñeca.
 *   Si la handedness difiere (izquierda vs derecha), se espeja x antes de
 *   comparar: la forma de una mano izquierda espejada es la de una derecha.
 *
 * Similitud: coseno del par de vectores mapeado a 0..1 por (cos+1)/2.
 * Idéntica = 1.0; inválida (largos distintos, no finitos, vector nulo) = 0.
 */
import type { EntryLandmark } from '../../scripts/types.ts';

/** Índices clave de pose (sobre los 33 del modelo) y su ancla. */
export const POSE_KEY_LANDMARKS = [11, 12, 13, 14, 23, 24, 25, 26] as const;
/** Ancla de centrado de pose: punto medio de caderas (23,24). */
export const POSE_ANCHOR = [23, 24] as const;

/** Índices clave de mano (sobre los 21 del modelo) y su ancla. */
export const HAND_KEY_LANDMARKS = [0, 4, 8, 12, 16, 20, 9] as const;
/** Ancla de centrado de mano: la muñeca (0). */
export const HAND_ANCHOR = [0] as const;

/**
 * Reduce landmarks a vector de features: coordenadas (x,y,z) de los
 * landmarks clave relativas al ancla. Devuelve `null` si la entrada no es
 * usable (largo incorrecto, valores no finitos) — el llamador la trata
 * como similitud 0.
 */
function featureVector(
  landmarks: readonly EntryLandmark[],
  keys: readonly number[],
  anchor: readonly number[],
): number[] | null {
  if (landmarks.length === 0) return null;
  let ax = 0;
  let ay = 0;
  let az = 0;
  for (const i of anchor) {
    const l = landmarks[i];
    if (!l || ![l.x, l.y, l.z].every(Number.isFinite)) return null;
    ax += l.x / anchor.length;
    ay += l.y / anchor.length;
    az += l.z / anchor.length;
  }
  const out: number[] = [];
  for (const i of keys) {
    const l = landmarks[i];
    if (!l || ![l.x, l.y, l.z].every(Number.isFinite)) return null;
    out.push(l.x - ax, l.y - ay, l.z - az);
  }
  return out;
}

/** Vector de features de una pose de cuerpo (8 landmarks clave, anclada a caderas). */
export function poseFeatureVector(landmarks: readonly EntryLandmark[]): number[] | null {
  if (landmarks.length !== 33) return null;
  return featureVector(landmarks, POSE_KEY_LANDMARKS, POSE_ANCHOR);
}

/** Vector de features de una mano (7 landmarks clave, anclada a muñeca). */
export function handFeatureVector(landmarks: readonly EntryLandmark[]): number[] | null {
  if (landmarks.length !== 21) return null;
  return featureVector(landmarks, HAND_KEY_LANDMARKS, HAND_ANCHOR);
}

/** Espeja horizontalmente un vector de features (x de cada punto: dims 3k). */
function negateX(v: readonly number[]): number[] {
  return v.map((c, i) => (i % 3 === 0 ? -c : c));
}

/** Intercambia los pares contralaterales (11↔12, 13↔14, 23↔24, 25↔26). */
function swapAnatomy(v: readonly number[]): number[] {
  const out = v.slice();
  for (let p = 0; p < 8; p += 2) {
    const a = p * 3;
    const b = (p + 1) * 3;
    out[a] = v[b]!;
    out[a + 1] = v[b + 1]!;
    out[a + 2] = v[b + 2]!;
    out[b] = v[a]!;
    out[b + 1] = v[a + 1]!;
    out[b + 2] = v[a + 2]!;
  }
  return out;
}

/**
 * Similitud 0..1 entre el vector de features de una pose y un vector de
 * referencia (preset). Orientación-agnóstica: máximo entre la comparación
 * directa y sus variantes espejadas.
 */
export function poseSimilarityVectors(a: readonly number[], b: readonly number[]): number {
  const swapped = swapAnatomy(b);
  const variants = [b, swapped, negateX(b), negateX(swapped)];
  let best = 0;
  for (const v of variants) {
    const s = cosineSimilarity01(a, v);
    if (s > best) best = s;
  }
  return best;
}

/**
 * Similitud 0..1 entre dos poses de cuerpo (landmarks crudos de 33).
 * Orientación-agnóstica: toma el máximo entre la comparación directa y sus
 * variantes espejadas (swap anatómico de lados, reflexión horizontal y
 * ambas) — "de pie" mirando a la derecha, a la izquierda, o el reflejo de
 * la foto son la misma pose para quien busca referencia.
 */
export function poseSimilarity(a: readonly EntryLandmark[], b: readonly EntryLandmark[]): number {
  const va = poseFeatureVector(a);
  const vb = poseFeatureVector(b);
  if (!va || !vb) return 0;
  return poseSimilarityVectors(va, vb);
}

/**
 * Similitud 0..1 entre los landmarks de una entrada y el vector de un
 * preset de mano. Los presets son referencias de mano derecha; una entrada
 * `hand: 'left'` se espeja antes de comparar.
 */
export function handSimilarityVector(
  landmarks: readonly EntryLandmark[],
  hand: 'left' | 'right' | undefined,
  preset: readonly number[],
): number {
  const va = handFeatureVector(landmarks);
  if (!va) return 0;
  return cosineSimilarity01(hand === 'left' ? negateX(va) : va, preset);
}

/**
 * Similitud coseno mapeada a 0..1: (cos+1)/2. Devuelve 0 ante vectores
 * inválidos (largo distinto, componentes no finitas o magnitud nula).
 */
export function cosineSimilarity01(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  const cos = dot / (Math.sqrt(na) * Math.sqrt(nb));
  return (cos + 1) / 2;
}

/** Referencia comparable de mano: landmarks + lado (opcional para presets). */
export interface HandRef {
  landmarks: readonly EntryLandmark[];
  hand?: 'left' | 'right';
}

/**
 * Similitud 0..1 entre dos manos. Si los lados difieren, se espeja x de la
 * primera (la forma de una mano izquierda espejada es la de una derecha).
 */
export function handSimilarity(a: HandRef, b: HandRef): number {
  const va = handFeatureVector(a.landmarks);
  const vb = handFeatureVector(b.landmarks);
  if (!va || !vb) return 0;
  return cosineSimilarity01(a.hand && b.hand && a.hand !== b.hand ? negateX(va) : va, vb);
}

/** Preset de búsqueda: vector de referencia + etiqueta en español. */
export interface SimilarityPreset {
  /** Identificador estable (URL/amigable). */
  id: string;
  /** Etiqueta visible en español. */
  label: string;
  /** Vector de features de referencia (mismo formato que poseFeatureVector). */
  vector: number[];
}

/** Helper para armar el vector de un preset desde landmarks clave. */
function presetVector(
  points: readonly (readonly [number, number, number])[],
): number[] {
  return points.flat();
}

/**
 * Presets de pose (REQ-002/F4: mínimo 6, etiquetas en español). Coordenadas
 * nominales del esqueleto (x derecha de pantalla, y hacia abajo, z hacia la
 * cámara); la similitud es invariante a posición y escala, así que solo la
 * forma relativa importa. En la convención de MediaPipe, el lado izquierdo
 * del sujeto (11/13/23/25) aparece a la derecha de pantalla.
 */
/**
 * Presets de pose en unidades corporativas (ancladas a la cadera media):
 * x lateral, y hacia abajo, z profundidad; torso hip→hombro ≈ muslo ≈ 1.
 * Escala-invariantes: la persona puede ocupar cualquier proporción del
 * cuadro y el vector no cambia (el coseno sólo compara proporciones).
 */
export const POSE_PRESETS: readonly SimilarityPreset[] = [
  {
    id: 'de-pie',
    label: 'De pie',
    vector: presetVector([
      [0.13, -0.95, 0], [-0.13, -0.95, 0], // hombros
      [0.15, -0.45, 0], [-0.15, -0.45, 0], // codos
      [0.06, 0, 0], [-0.06, 0, 0], // caderas
      [0.07, 1.0, 0], [-0.07, 1.0, 0], // rodillas
    ]),
  },
  {
    id: 'sentado',
    label: 'Sentado',
    vector: presetVector([
      [0.13, -0.95, 0], [-0.13, -0.95, 0],
      [0.15, -0.5, 0], [-0.15, -0.5, 0],
      [0.06, 0, 0], [-0.06, 0, 0],
      [0.11, -0.1, 0.55], [-0.11, -0.1, 0.55], // rodillas al frente (z+)
    ]),
  },
  {
    id: 'brazos-arriba',
    label: 'Brazos arriba',
    vector: presetVector([
      [0.13, -0.95, 0], [-0.13, -0.95, 0],
      [0.18, -1.4, 0], [-0.18, -1.4, 0], // codos por encima de hombros
      [0.06, 0, 0], [-0.06, 0, 0],
      [0.07, 1.0, 0], [-0.07, 1.0, 0],
    ]),
  },
  {
    id: 'caminando',
    label: 'Caminando',
    vector: presetVector([
      [0.13, -0.95, 0], [-0.13, -0.95, 0],
      [0.17, -0.45, 0.03], [-0.13, -0.45, -0.03],
      [0.06, 0, 0], [-0.06, 0, 0],
      [0.12, 0.9, 0.18], [-0.1, 1.0, -0.18], // piernas alternadas
    ]),
  },
  {
    id: 'reclinado',
    label: 'Reclinado',
    vector: presetVector([
      [-0.55, -0.6, 0], [-0.57, -0.55, 0], // torso diagonal (cabeza a la izquierda)
      [-0.25, -0.2, 0], [-0.23, -0.15, 0],
      [0.06, 0, 0], [0.08, 0.05, 0],
      [0.55, 0.15, 0.08], [0.6, 0.2, 0.08], // piernas hacia la derecha
    ]),
  },
  {
    id: 'agachado',
    label: 'Agachado',
    vector: presetVector([
      [0.11, -0.55, 0], [-0.11, -0.55, 0], // hombros bajos
      [0.13, -0.2, 0.02], [-0.11, -0.2, 0.02],
      [0.06, 0, 0], [-0.06, 0, 0], // caderas
      [0.1, 0.25, 0.5], [-0.08, 0.25, 0.5], // rodillas al frente y arriba
    ]),
  },
] as const;

/**
 * Presets de mano (REQ-002/F4: mínimo 4). Referencias de mano derecha; al
 * comparar contra una entrada `hand: 'left'` la similitud espeja x.
 */
export const HAND_PRESETS: readonly SimilarityPreset[] = [
  {
    id: 'mano-abierta',
    label: 'Mano abierta',
    vector: presetVector([
      [0.50, 0.70, 0], // muñeca
      [0.38, 0.58, 0], // pulgar
      [0.44, 0.47, 0], [0.50, 0.45, 0], [0.56, 0.47, 0], [0.61, 0.50, 0], // puntas separadas
      [0.47, 0.58, 0], // MCP medio (orientación vertical)
    ]),
  },
  {
    id: 'punio',
    label: 'Puño',
    vector: presetVector([
      [0.50, 0.70, 0],
      [0.44, 0.62, 0.01], // pulgar encima
      [0.46, 0.61, 0.02], [0.50, 0.60, 0.02], [0.54, 0.61, 0.02], [0.57, 0.63, 0.02], // dedos cerrados
      [0.49, 0.62, 0],
    ]),
  },
  {
    id: 'senalando',
    label: 'Señalando',
    vector: presetVector([
      [0.50, 0.70, 0],
      [0.43, 0.63, 0.01], // pulgar doblado
      [0.52, 0.46, 0], [0.48, 0.62, 0.01], [0.51, 0.63, 0.01], [0.54, 0.64, 0.01], // índice extendido
      [0.49, 0.61, 0],
    ]),
  },
  {
    id: 'sosteniendo',
    label: 'Sosteniendo',
    vector: presetVector([
      [0.50, 0.70, 0],
      [0.42, 0.60, 0.06], // pulgar al frente
      [0.46, 0.56, 0.10], [0.50, 0.55, 0.11], [0.54, 0.56, 0.10], [0.57, 0.59, 0.08], // dedos curvos al frente
      [0.49, 0.61, 0.02],
    ]),
  },
] as const;
