/**
 * Estimación de pose de cabeza (REQ-004) con MediaPipe Face Landmarker.
 *
 * Runtime decidido (ver plan.md TASK-003): Chromium headless vía Puppeteer.
 * El FaceLandmarker corre en el browser (su entorno nativo) y Node lo
 * controla: un server http efímero sirve el modelo, el WASM y los thumbs
 * desde `.cache/`, y un page reutilizado procesa todo el batch.
 *
 * Fórmulas de ángulos (documentadas por el REQ-004):
 *  - yaw:   posición horizontal del tip de la nariz (landmark 1) relativa al
 *           punto medio de la línea interocular (landmarks 33/263), combinada
 *           con qué tanto se acerca la nariz a la cámara.
 *  - pitch: relación vertical frente (10) — nariz (1) — mentón (152): qué
 *           tanto se acerca el mentón a la cámara respecto de la frente.
 *  - roll:  ángulo de la línea interocular 33→263 respecto de la horizontal.
 *
 * Convención (compartida con el visor, ver src/components/head-viewer.tsx):
 *  - yaw +   = nariz hacia la derecha del espectador
 *  - pitch + = mirando ARRIBA
 *  - roll +  = cabeza inclinada horaria en pantalla (top hacia la derecha)
 * Asumimos fotos no espejadas (el ojo 263 aparece a la derecha de pantalla).
 *
 * Landmarks MediaPipe: x,y normalizados por ancho/alto (y crece hacia abajo);
 * z negativo hacia la cámara, misma escala que x. Trabajamos en píxeles
 * (x·w, y·h, −z·w) para ser invariantes al aspect ratio del thumbnail.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer';
import { clampPitch, clampRoll, clampYaw, roundAngle } from '../src/lib/angles.ts';

/** Ángulos de pose en la convención del visor (grados enteros). */
export interface PoseAngles {
  pitch: number;
  yaw: number;
  roll: number;
}

/** Pose estimada con su confianza (0..1). */
export interface PoseResult {
  angles: PoseAngles;
  confidence: number;
}

/** Motivos de descarte de una imagen (van al reporte de ingesta). */
export type PoseDiscard =
  | { reason: 'no-face' }
  | { reason: 'low-confidence'; detail: string }
  | { reason: 'out-of-range'; detail: string }
  | { reason: 'image-failed'; detail: string };

/** Umbral de confianza (REQ-004): menor → descartada. */
export const POSE_CONFIDENCE_THRESHOLD = 0.5;
/** Confianza proxy: distancia interocular en px que da confianza 1. */
const INTEROCULAR_FULL_CONFIDENCE_PX = 48;

const MIME: Record<string, string> = {
  '.wasm': 'application/wasm',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.task': 'application/octet-stream',
};

/**
 * HTML del worker que corre en el browser. Import map con base http:
 * el file debe servirse por URL (page.setContent deja about:blank y el
 * import map falla). Se escribe en cada corrida a .cache/models/.
 */
function landmarkerHtml(): string {
  return `<!doctype html><html><body>
<script type="importmap">
{"imports":{"@mediapipe/tasks-vision":"/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"}}
</script>
<script type="module">
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
window.__init = (async () => {
  const vision = await FilesetResolver.forVisionTasks('/models/wasm');
  return FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'CPU' },
    runningMode: 'IMAGE', numFaces: 1,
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
  return res.faceLandmarks[0] ?? null;
};
</script></body></html>`;
}

/** Landmark de MediaPipe en coordenadas normalizadas. */
interface Landmark {
  x: number;
  y: number;
  z: number;
}

interface DetectWindow {
  __detect: (url: string) => Promise<Landmark[] | null>;
}

/** Estimador de pose: un browser + un page para todo el batch. */
export interface PoseEstimator {
  /** Analiza `fileName` servido desde `.cache/thumbs/`. */
  estimate(fileName: string): Promise<{ ok: true; result: PoseResult } | { ok: false; discard: PoseDiscard }>;
  /** Cierra browser y server. Idempotente. */
  close(): Promise<void>;
}

/** Item del batch de pose: id de entrada + fileName ya descargado. */
export interface PoseBatchItem {
  id: string;
  fileName: string;
}

/** Resultado del batch: poses aceptadas y descartes, indexados por id. */
export interface PoseBatchReport {
  poses: Map<string, PoseResult>;
  discards: Map<string, PoseDiscard>;
}

/**
 * Corre el batch de pose sobre los thumbnails descargados, secuencialmente
 * con un solo browser/landmarker (la creación es cara; la detección tarda
 * ~20-50 ms por imagen tras el warm-up).
 */
export async function runHeadposeBatch(
  items: readonly PoseBatchItem[],
  onProgress?: (done: number, total: number) => void,
): Promise<PoseBatchReport> {
  const report: PoseBatchReport = { poses: new Map(), discards: new Map() };
  const estimator = await createPoseEstimator();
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
 * Prepara el entorno (cache de modelo/WASM, server, browser) y devuelve el
 * estimador. El modelo se descarga en la primera corrida a `.cache/models/`
 * (nunca versionado; ver README).
 */
export async function createPoseEstimator(opts: {
  /** Descarga perezosa del modelo si no está en cache (default: true). */
  downloadModel?: boolean;
} = {}): Promise<PoseEstimator> {
  const downloadModel = opts.downloadModel ?? true;
  mkdirSync('.cache/models', { recursive: true });
  mkdirSync('.cache/thumbs', { recursive: true });

  // Modelo oficial Face Landmarker (Apache 2.0) y WASM de tasks-vision.
  if (!existsSync('.cache/models/face_landmarker.task') && downloadModel) {
    const res = await fetch(
      'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
      { headers: { 'user-agent': 'angleref-personal/0.1 (contacto en el repo)' } },
    );
    if (!res.ok) throw new Error(`No se pudo descargar face_landmarker.task (HTTP ${res.status})`);
    writeFileSync('.cache/models/face_landmarker.task', Buffer.from(await res.arrayBuffer()));
  }
  if (!existsSync('.cache/models/wasm')) {
    cpSync('node_modules/@mediapipe/tasks-vision/wasm', '.cache/models/wasm', { recursive: true });
  }
  writeFileSync('.cache/models/landmarker.html', landmarkerHtml());

  // Server efímero con allowlist estricta: solo .cache/{models,thumbs} y el
  // bundle/WASM de @mediapipe en node_modules. Sin path traversal (resuelve
  // y verifica prefijo).
  const ROOT = process.cwd();
  const resolveServed = (url: string): string | null => {
    const pathname = new URL(url, 'http://x').pathname;
    if (pathname.startsWith('/node_modules/@mediapipe/')) {
      return join(ROOT, pathname);
    }
    if (pathname.startsWith('/models/') || pathname.startsWith('/thumbs/') || pathname === '/probe.jpg') {
      const resolved = join(ROOT, '.cache', pathname.slice(1));
      return resolved.startsWith(join(ROOT, '.cache')) ? resolved : null;
    }
    return null;
  };
  const server: Server = createServer((req, res) => {
    const file = resolveServed(req.url ?? '/');
    if (!file) {
      res.writeHead(403);
      res.end();
      return;
    }
    try {
      const data = readFileSync(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  const browser: Browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page: Page = await browser.newPage();
  // Silenciar logs del worker (TensorFlow Lite emite warnings benignos).
  page.on('pageerror', (err) => {
    console.error('[headpose] pageerror:', err instanceof Error ? err.message : String(err));
  });
  await page.goto(`${base}/models/landmarker.html`, { waitUntil: 'load' });

  async function estimate(
    fileName: string,
  ): Promise<{ ok: true; result: PoseResult } | { ok: false; discard: PoseDiscard }> {
    let landmarks: Landmark[] | null;
    try {
      landmarks = await page.evaluate((url: string) => {
        return ((window as unknown) as DetectWindow).__detect(url);
      }, `${base}/thumbs/${encodeURIComponent(fileName)}`);
    } catch (err) {
      return { ok: false, discard: { reason: 'image-failed', detail: err instanceof Error ? err.message.slice(0, 120) : 'decode' } };
    }
    if (!landmarks) {
      return { ok: false, discard: { reason: 'no-face' } };
    }

    // Dimensión real de la imagen: los thumbs de Wikimedia/ NASA son JPEG;
    // leemos el header para la conversión a píxeles (invariancia de aspect).
    // Los landmarks normalizan x por width, y por height, z por width.
    const imgPath = join('.cache/thumbs', fileName);
    const dims = jpegSize(imgPath);
    if (!dims) {
      return { ok: false, discard: { reason: 'image-failed', detail: 'jpeg header ilegible' } };
    }
    const { w, h } = dims;

    const P = (i: number): { x: number; y: number; cam: number } => {
      const lm = landmarks![i]!;
      return { x: lm.x * w, y: lm.y * h, cam: -lm.z * w }; // cam: profundidad hacia la cámara
    };
    const nose = P(1);
    const eyeL = P(33); // ojo derecho del sujeto → izquierda de pantalla
    const eyeR = P(263); // ojo izquierdo del sujeto → derecha de pantalla
    const forehead = P(10);
    const chin = P(152);

    const eyeMidX = (eyeL.x + eyeR.x) / 2;
    const eyeMidCam = (eyeL.cam + eyeR.cam) / 2;
    const interocularPx = Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y);

    // Confianza proxy (documentado): el modelo no expone una métrica nativa
    // de confianza; usamos el tamaño del rostro (distancia interocular) como
    // proxy de fiabilidad de los landmarks. 48px ⇒ 1; <24px ⇒ <0.5.
    const confidence = Math.min(1, interocularPx / INTEROCULAR_FULL_CONFIDENCE_PX);
    if (confidence < POSE_CONFIDENCE_THRESHOLD) {
      return {
        ok: false,
        discard: { reason: 'low-confidence', detail: `interocular=${interocularPx.toFixed(0)}px conf=${confidence.toFixed(2)}` },
      };
    }

    const rawPitch = (Math.atan2(chin.cam - forehead.cam, chin.y - forehead.y) * 180) / Math.PI;
    const rawYaw = (Math.atan2(nose.x - eyeMidX, nose.cam - eyeMidCam) * 180) / Math.PI;
    const rawRoll = (Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x) * 180) / Math.PI;

    // Descarte utilizable: roll fuera de ±45° no está representable en la
    // convención del visor (clampRoll lo recortaría y falsearía el matching).
    if (Math.abs(rawRoll) > 45) {
      return { ok: false, discard: { reason: 'out-of-range', detail: `roll=${rawRoll.toFixed(0)}` } };
    }

    const angles: PoseAngles = {
      pitch: roundAngle(clampPitch(rawPitch)),
      yaw: roundAngle(clampYaw(rawYaw)),
      roll: roundAngle(clampRoll(rawRoll)),
    };
    return { ok: true, result: { angles, confidence: roundTo2(confidence) } };
  }

  async function close(): Promise<void> {
    await browser.close().catch(() => {});
    await new Promise<void>((ok) => server.close(() => ok()));
  }

  return { estimate, close };
}

/** Redondeo a 2 decimales para la confianza. */
function roundTo2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Lee ancho/alto de un JPEG desde su header SOF (sin dependencias). */
function jpegSize(path: string): { w: number; h: number } | null {
  const buf = readFileSync(path);
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off < buf.length - 8) {
    if (buf[off] !== 0xff) {
      off += 1;
      continue;
    }
    const marker = buf[off + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(off + 5)!, w: buf.readUInt16BE(off + 7)! };
    }
    off += 2 + buf.readUInt16BE(off + 2)!;
  }
  return null;
}
