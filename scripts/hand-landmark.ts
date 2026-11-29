/**
 * Detección de manos (REQ-001/F4) con MediaPipe Hand Landmarker
 * (21 landmarks + handedness), sobre la infraestructura compartida del
 * harness.
 *
 * El dataset guarda UNA mano por entrada (la principal): `numHands: 1` y la
 * primera detección. La handedness del modelo corresponde a la mano del
 * sujeto asumiendo imagen no espejada (misma asunción que F2 para yaw).
 *
 * Coordenadas: x,y normalizadas por ancho/alto del frame (y crece hacia
 * abajo), z relativa al centro de la mano con la misma escala que x. Se
 * guardan redondeadas a 3 decimales (REQ-001/F4). Umbral de detección 0.5
 * (default del modelo, explicitado).
 */
import { join } from 'node:path';

import {
  ensureModel,
  ensureWasm,
  jpegSize,
  launchLandmarkerPage,
  type LandmarkBatchItem,
} from './landmarker-harness.ts';

/** Landmark de mano guardado en el dataset (0..1, 3 decimales). */
export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

/** Mano detectada: 21 landmarks + lado del sujeto. */
export interface HandResult {
  landmarks: HandLandmark[];
  hand: 'left' | 'right';
}

/** Motivos de descarte de una imagen de manos. */
export type HandDiscard =
  | { reason: 'no-hand'; detail?: string }
  | { reason: 'low-confidence'; detail: string }
  | { reason: 'image-failed'; detail: string };

/** Umbral de score de detección (REQ-001/F4): menor → descartada. */
export const HAND_DETECTION_THRESHOLD = 0.5;

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

/** HTML del worker del browser (ver headpose.ts para el porqué del import map). */
function handLandmarkerHtml(): string {
  return `<!doctype html><html><body>
<script type="importmap">
{"imports":{"@mediapipe/tasks-vision":"/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"}}
</script>
<script type="module">
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
window.__init = (async () => {
  const vision = await FilesetResolver.forVisionTasks('/models/wasm');
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: '/models/hand_landmarker.task', delegate: 'CPU' },
    runningMode: 'IMAGE', numHands: 1,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5,
  });
})();
window.__detect = async (imgUrl) => {
  const landmarker = await window.__init;
  const img = new Image();
  img.src = imgUrl;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  canvas.getContext('2d').drawImage(img, 0, 0);
  const res = landmarker.detect(canvas);
  const lms = res.landmarks[0];
  const cat = res.handedness?.[0]?.[0];
  if (!lms || !cat) return null;
  return {
    landmarks: lms.map((l) => ({ x: l.x, y: l.y, z: l.z })),
    hand: cat.categoryName === 'Left' ? 'left' : cat.categoryName === 'Right' ? 'right' : null,
    score: cat.score,
  };
};
</script></body></html>`;
}

/** Respuesta cruda del worker. */
interface RawHandDetection {
  landmarks: { x: number; y: number; z: number }[];
  hand: 'left' | 'right' | null;
  score: number;
}

interface DetectWindow {
  __detect: (url: string) => Promise<RawHandDetection | null>;
}

/** Estimador de manos: un browser + un page para todo el batch. */
export interface HandEstimator {
  estimate(fileName: string): Promise<{ ok: true; result: HandResult } | { ok: false; discard: HandDiscard }>;
  close(): Promise<void>;
}

/** Item del batch de manos. */
export type HandBatchItem = LandmarkBatchItem;

/** Resultado del batch de manos. */
export interface HandBatchReport {
  hands: Map<string, HandResult>;
  discards: Map<string, HandDiscard>;
}

/** Redondeo a 3 decimales (REQ-001/F4). */
function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Clamp a 0..1 para coordenadas de imagen (x, y). */
function clamp01(n: number): number {
  return Math.min(1, Math.max(0, round3(n)));
}

/**
 * Corre el batch de manos sobre los thumbnails descargados, secuencialmente
 * con un solo browser/landmarker.
 */
export async function runHandBatch(
  items: readonly HandBatchItem[],
  onProgress?: (done: number, total: number) => void,
): Promise<HandBatchReport> {
  const report: HandBatchReport = { hands: new Map(), discards: new Map() };
  const estimator = await createHandEstimator();
  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const r = await estimator.estimate(item.fileName);
      if (r.ok) report.hands.set(item.id, r.result);
      else report.discards.set(item.id, r.discard);
      onProgress?.(i + 1, items.length);
    }
  } finally {
    await estimator.close();
  }
  return report;
}

/**
 * Prepara el entorno (modelo, WASM, server, browser) y devuelve el estimador.
 */
export async function createHandEstimator(opts: {
  /** Descarga perezosa del modelo si no está en cache (default: true). */
  downloadModel?: boolean;
} = {}): Promise<HandEstimator> {
  const downloadModel = opts.downloadModel ?? true;
  if (downloadModel) await ensureModel('hand_landmarker.task', MODEL_URL);
  ensureWasm();

  const { page, base, close } = await launchLandmarkerPage(handLandmarkerHtml(), 'hand-landmark');

  async function estimate(
    fileName: string,
  ): Promise<{ ok: true; result: HandResult } | { ok: false; discard: HandDiscard }> {
    let raw: RawHandDetection | null;
    try {
      raw = await page.evaluate((url: string) => {
        return ((window as unknown) as DetectWindow).__detect(url);
      }, `${base}/thumbs/${encodeURIComponent(fileName)}`);
    } catch (err) {
      return { ok: false, discard: { reason: 'image-failed', detail: err instanceof Error ? err.message.slice(0, 120) : 'decode' } };
    }
    if (!raw || !raw.hand) {
      return { ok: false, discard: { reason: 'no-hand' } };
    }
    if (raw.score < HAND_DETECTION_THRESHOLD) {
      return { ok: false, discard: { reason: 'low-confidence', detail: `score=${raw.score.toFixed(2)}` } };
    }

    // Validación de que el JPEG es legible (consistente con headpose/pose).
    const imgPath = join('.cache/thumbs', fileName);
    if (!jpegSize(imgPath)) {
      return { ok: false, discard: { reason: 'image-failed', detail: 'jpeg header ilegible' } };
    }

    if (raw.landmarks.length !== 21) {
      return { ok: false, discard: { reason: 'no-hand', detail: `landmarks=${raw.landmarks.length}` } };
    }

    return {
      ok: true,
      result: {
        // x/y clampados a 0..1 (ver pose-landmark.ts); z es profundidad.
        landmarks: raw.landmarks.map((l) => ({ x: clamp01(l.x), y: clamp01(l.y), z: round3(l.z) })),
        hand: raw.hand,
      },
    };
  }

  return { estimate, close };
}
