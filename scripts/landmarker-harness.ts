/**
 * Harness compartido para landmarkers de MediaPipe en batch (F2/F4):
 * server HTTP efímero con allowlist, descarga de modelos a `.cache/models/`
 * (nunca versionados), browser Chromium headless y página con import map.
 *
 * Extraído de headpose.ts (F2) para que pose/hand landmarker (F4) reusen la
 * misma mecánica sin duplicarla (REQ-001/F4: reuso del código existente).
 */

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createServer, type Server } from 'node:http';

import puppeteer, { type Browser, type Page } from 'puppeteer';

export const MEDIAPIPE_UA = 'angleref-personal/0.1 (contacto en el repo)';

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

/** Landmark de MediaPipe en coordenadas normalizadas (0..1 del frame). */
export interface RawLandmark {
  x: number;
  y: number;
  z: number;
  /** Visibilidad 0..1 (pose la expone; puede ser undefined en face). */
  visibility?: number;
}

/** Descarga el modelo a `.cache/models/` si no está (con 1 reintento de red). */
export async function ensureModel(fileName: string, url: string): Promise<void> {
  mkdirSync('.cache/models', { recursive: true });
  const dest = join('.cache/models', fileName);
  if (existsSync(dest)) return;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': MEDIAPIPE_UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      return;
    } catch (err) {
      if (attempt >= 1) throw new Error(`No se pudo descargar ${fileName}: ${err instanceof Error ? err.message : String(err)}`);
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  }
}

/** Copia el WASM de tasks-vision a `.cache/models/wasm` si no está. */
export function ensureWasm(): void {
  if (!existsSync('.cache/models/wasm')) {
    cpSync('node_modules/@mediapipe/tasks-vision/wasm', '.cache/models/wasm', { recursive: true });
  }
}

/**
 * Server efímero con allowlist estricta: solo `.cache/{models,thumbs}` y el
 * bundle/WASM de @mediapipe en node_modules. Sin path traversal (resuelve y
 * verifica prefijo).
 */
export async function startLandmarkerServer(): Promise<{ base: string; close: () => Promise<void> }> {
  const ROOT = process.cwd();
  const resolveServed = (url: string): string | null => {
    const pathname = new URL(url, 'http://x').pathname;
    if (pathname.startsWith('/node_modules/@mediapipe/')) {
      return join(ROOT, pathname);
    }
    if (pathname.startsWith('/models/') || pathname.startsWith('/thumbs/')) {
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
  return {
    base,
    close: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}

/**
 * Lanza Chromium headless con la página del landmarker (import map necesita
 * base http: el file:// deja el import map roto). El HTML se regenera en
 * cada corrida. Devuelve la page lista para `evaluate`.
 */
export async function launchLandmarkerPage(html: string, label: string): Promise<{ page: Page; base: string; close: () => Promise<void> }> {
  mkdirSync('.cache/models', { recursive: true });
  mkdirSync('.cache/thumbs', { recursive: true });
  writeFileSync('.cache/models/landmarker.html', html);

  const server = await startLandmarkerServer();
  const browser: Browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page: Page = await browser.newPage();
  // Silenciar logs del worker (TensorFlow Lite emite warnings benignos).
  page.on('pageerror', (err) => {
    console.error(`[${label}] pageerror:`, err instanceof Error ? err.message : String(err));
  });
  await page.goto(`${server.base}/models/landmarker.html`, { waitUntil: 'load' });
  return {
    page,
    base: server.base,
    close: async () => {
      await browser.close().catch(() => {});
      await server.close();
    },
  };
}

/** Lee ancho/alto de un JPEG desde su header SOF (sin dependencias). */
export function jpegSize(path: string): { w: number; h: number } | null {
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

/** Item genérico de batch: id de entrada + fileName ya descargado. */
export interface LandmarkBatchItem {
  id: string;
  fileName: string;
}

/** Corre un batch secuencial con un solo estimador (la creación es cara). */
export async function runLandmarkBatch<T>(
  items: readonly LandmarkBatchItem[],
  estimate: (item: LandmarkBatchItem) => Promise<{ ok: true; result: T } | { ok: false; discard: { reason: string; detail?: string } }>,
  onProgress?: (done: number, total: number) => void,
): Promise<{ results: Map<string, T>; discards: Map<string, { reason: string; detail?: string }> }> {
  const results = new Map<string, T>();
  const discards = new Map<string, { reason: string; detail?: string }>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const r = await estimate(item);
    if (r.ok) results.set(item.id, r.result);
    else discards.set(item.id, r.discard);
    onProgress?.(i + 1, items.length);
  }
  return { results, discards };
}
