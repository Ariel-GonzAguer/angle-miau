/**
 * Detección de poses de cuerpo (REQ-001/F4) con MediaPipe Pose Landmarker
 * (33 landmarks), sobre la infraestructura compartida del harness.
 *
 * Decisión de confianza (documentada): el modelo no expone una métrica
 * nativa de confianza; usamos la visibilidad de los landmarks core como
 * proxy. "Persona completa" exige los 9 landmarks core (nariz, hombros,
 * caderas, rodillas, tobillos) con visibility ≥ 0.5; `poseConfidence` es el
 * promedio de visibilidad de esos mismos landmarks. Ambos umbrales según
 * spec (0.5).
 *
 * Coordenadas: x,y normalizadas por ancho/alto del frame (y crece hacia
 * abajo), z relativa a la cadera con la misma escala que x. Se guardan
 * redondeadas a 3 decimales (REQ-001/F4).
 */
import { join } from 'node:path';

import {
  ensureModel,
  ensureWasm,
  jpegSize,
  launchLandmarkerPage,
  type LandmarkBatchItem,
} from './landmarker-harness.ts';

/** Landmark de pose guardado en el dataset (0..1, 3 decimales). */
export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
}

/** Pose detectada: landmarks + confianza proxy (0..1). */
export interface PoseBodyResult {
  landmarks: PoseLandmark[];
  poseConfidence: number;
}

/** Motivos de descarte de una imagen de poses. */
export type PoseBodyDiscard =
  | { reason: 'no-person' }
  | { reason: 'incomplete-person'; detail: string }
  | { reason: 'low-confidence'; detail: string }
  | { reason: 'image-failed'; detail: string };

/** Umbral de confianza (REQ-001/F4): menor → descartada. */
export const POSE_BODY_CONFIDENCE_THRESHOLD = 0.5;
/** Visibilidad mínima por landmark core para considerar "persona completa". */
export const POSE_VISIBILITY_THRESHOLD = 0.5;

/** Landmarks core de "persona completa" (índices del modelo de 33 puntos). */
export const POSE_CORE_LANDMARKS = [0, 11, 12, 23, 24, 25, 26, 27, 28] as const;

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

/** HTML del worker del browser (ver headpose.ts para el porqué del import map). */
function poseLandmarkerHtml(): string {
  return `<!doctype html><html><body>
<script type="importmap">
{"imports":{"@mediapipe/tasks-vision":"/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"}}
</script>
<script type="module">
import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
window.__init = (async () => {
  const vision = await FilesetResolver.forVisionTasks('/models/wasm');
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: '/models/pose_landmarker.task', delegate: 'CPU' },
    runningMode: 'IMAGE', numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5,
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
  if (!lms) return null;
  // Devolvemos solo x,y,z + visibility (serializable a postMessage).
  return lms.map((l) => ({ x: l.x, y: l.y, z: l.z, visibility: l.visibility }));
};
</script></body></html>`;
}

/** Landmark crudo del worker (con visibilidad). */
interface RawPoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

interface DetectWindow {
  __detect: (url: string) => Promise<RawPoseLandmark[] | null>;
}

/** Estimador de poses: un browser + un page para todo el batch. */
export interface PoseBodyEstimator {
  estimate(fileName: string): Promise<{ ok: true; result: PoseBodyResult } | { ok: false; discard: PoseBodyDiscard }>;
  close(): Promise<void>;
}

/** Item del batch de poses. */
export type PoseBodyBatchItem = LandmarkBatchItem;

/** Resultado del batch de poses. */
export interface PoseBodyBatchReport {
  poses: Map<string, PoseBodyResult>;
  discards: Map<string, PoseBodyDiscard>;
}

/** Redondeo a 3 decimales (REQ-001/F4). */
function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Clamp a 0..1 para coordenadas de imagen (x, y). */
function clamp01(n: number): number {
  return Math.min(1, Math.max(0, round3(n)));
}

/** Redondeo a 2 decimales para la confianza. */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Corre el batch de poses sobre los thumbnails descargados, secuencialmente
 * con un solo browser/landmarker.
 */
export async function runPoseBatch(
  items: readonly PoseBodyBatchItem[],
  onProgress?: (done: number, total: number) => void,
): Promise<PoseBodyBatchReport> {
  const report: PoseBodyBatchReport = { poses: new Map(), discards: new Map() };
  const estimator = await createPoseBodyEstimator();
  try {
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const r = await estimator.estimate(item.fileName);
      if (r.ok) report.poses.set(item.id, r.result);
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
export async function createPoseBodyEstimator(opts: {
  /** Descarga perezosa del modelo si no está en cache (default: true). */
  downloadModel?: boolean;
} = {}): Promise<PoseBodyEstimator> {
  const downloadModel = opts.downloadModel ?? true;
  if (downloadModel) await ensureModel('pose_landmarker.task', MODEL_URL);
  ensureWasm();

  const { page, base, close } = await launchLandmarkerPage(poseLandmarkerHtml(), 'pose-landmark');

  async function estimate(
    fileName: string,
  ): Promise<{ ok: true; result: PoseBodyResult } | { ok: false; discard: PoseBodyDiscard }> {
    let raw: RawPoseLandmark[] | null;
    try {
      raw = await page.evaluate((url: string) => {
        return ((window as unknown) as DetectWindow).__detect(url);
      }, `${base}/thumbs/${encodeURIComponent(fileName)}`);
    } catch (err) {
      return { ok: false, discard: { reason: 'image-failed', detail: err instanceof Error ? err.message.slice(0, 120) : 'decode' } };
    }
    if (!raw || raw.length < 33) {
      return { ok: false, discard: { reason: 'no-person' } };
    }

    // Dimensión real (los landmarks normalizan x por width, y por height,
    // z por width): solo para validar que el JPEG es legible; las
    // coordenadas guardadas son las normalizadas del frame, tal como pide
    // el REQ (0..1 relativas al frame).
    const imgPath = join('.cache/thumbs', fileName);
    if (!jpegSize(imgPath)) {
      return { ok: false, discard: { reason: 'image-failed', detail: 'jpeg header ilegible' } };
    }

    const core = POSE_CORE_LANDMARKS.map((i) => raw![i]!);
    const missing = POSE_CORE_LANDMARKS.filter((_, k) => core[k]!.visibility < POSE_VISIBILITY_THRESHOLD);
    if (missing.length > 0) {
      return {
        ok: false,
        discard: { reason: 'incomplete-person', detail: `landmarks sin visibilidad: ${missing.join(',')}` },
      };
    }

    // Confianza proxy: visibilidad media de los landmarks core (0..1).
    const poseConfidence = core.reduce((sum, l) => sum + l.visibility, 0) / core.length;
    if (poseConfidence < POSE_BODY_CONFIDENCE_THRESHOLD) {
      return {
        ok: false,
        discard: { reason: 'low-confidence', detail: `conf=${poseConfidence.toFixed(2)}` },
      };
    }

    const landmarks: PoseLandmark[] = raw.slice(0, 33).map((l) => ({
      // x/y clampados a 0..1 (MediaPipe extrapola levemente landmarks al
      // borde del cuadro — la spec pide coordenadas 0..1); z queda crudo:
      // es profundidad relativa a la cadera media y puede ser negativa.
      x: clamp01(l.x),
      y: clamp01(l.y),
      z: round3(l.z),
    }));
    return { ok: true, result: { landmarks, poseConfidence: round2(poseConfidence) } };
  }

  return { estimate, close };
}
