/**
 * Cliente y parser de la API de Wikimedia Commons (REQ-002).
 *
 * Query: action=query + generator=search + prop=imageinfo con extmetadata,
 * solo image/jpeg, thumbnail ~400px (iiurlwidth=400). Paginada por gsroffset
 * hasta alcanzar `limit` o agotar resultados. User-Agent descriptivo.
 *
 * Decisiones del parser (dentro del margen del REQ):
 *  - Sin Artist (autor) → se descarta la entrada (Commons exige atribución
 *    clara; el nombre del archivo no identifica al autor de una obra).
 *  - Sin LicenseShortName → se descarta (licencia es esencial).
 *  - LicenseUrl ausente (ej. "Public domain") → se acepta con licenseUrl ''
 *    (la atribución vive en pageUrl + nombre de licencia).
 */
import type { UncategorizedEntry } from './types.ts';

/** User-Agent exigido por la política de Wikimedia (REQ-002). */
export const WIKIMEDIA_UA = 'angleref-personal/0.1 (contacto en el repo)';

const API = 'https://commons.wikimedia.org/w/api.php';

/** Página cruda de una respuesta de Commons (campos que usamos). */
export interface WikimediaPage {
  title?: string;
  imageinfo?: {
    mime?: string;
    thumburl?: string;
    descriptionurl?: string;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
      LicenseUrl?: { value?: string };
      DateTimeOriginal?: { value?: string };
    };
  }[];
}

/** Respuesta cruda de Commons (formato simplificado al uso del pipeline). */
export interface WikimediaResponse {
  query?: { pages?: WikimediaPage[] };
  continue?: { gsroffset?: string };
}

/** Quita tags HTML y espacios sobrantes de los valores extmetadata. */
function stripHtml(value: string | undefined): string {
  return (value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Nombre de archivo estable para el id: "File:Foo.jpg" → "Foo.jpg". */
function fileTitle(title: string | undefined): string {
  return (title ?? '').replace(/^File:/, '');
}

/**
 * Parser puro: respuesta cruda → entradas normalizadas + descartes motivados.
 * Sin I/O, testeable contra fixtures reales.
 */
export function parseWikimediaResponse(
  body: WikimediaResponse,
  fetchedAt: string,
): { entries: UncategorizedEntry[]; discarded: { id: string; reason: string }[] } {
  const entries: UncategorizedEntry[] = [];
  const discarded: { id: string; reason: string }[] = [];

  for (const page of body.query?.pages ?? []) {
    const id = fileTitle(page.title);
    const info = page.imageinfo?.[0];
    if (!id || !info) {
      discarded.push({ id: id || '(sin título)', reason: 'sin imageinfo' });
      continue;
    }
    if (info.mime !== 'image/jpeg') {
      discarded.push({ id, reason: `mime no soportado (${info.mime ?? 'desconocido'})` });
      continue;
    }
    if (!info.thumburl || !info.descriptionurl) {
      discarded.push({ id, reason: 'sin thumb o sin página de descripción' });
      continue;
    }
    const author = stripHtml(info.extmetadata?.Artist?.value);
    const license = stripHtml(info.extmetadata?.LicenseShortName?.value);
    if (!author) {
      discarded.push({ id, reason: 'sin autor' });
      continue;
    }
    if (!license) {
      discarded.push({ id, reason: 'sin licencia' });
      continue;
    }
    entries.push({
      id,
      source: 'wikimedia',
      pageUrl: info.descriptionurl,
      imageUrl: info.thumburl,
      author,
      license,
      licenseUrl: stripHtml(info.extmetadata?.LicenseUrl?.value),
      fetchedAt,
    });
  }
  return { entries, discarded };
}

/** Resultado de una búsqueda: entradas aceptadas + descartes motivados. */
export interface SearchResult {
  entries: UncategorizedEntry[];
  discarded: { id: string; reason: string }[];
}

/**
 * fetch con cortesía de rate: ante 429/5xx respeta Retry-After (header de
 * Wikimedia; ~30s desde IPs de datacenter) y reintenta hasta 3 veces; ante
 * fallo de red ("fetch failed") reintenta hasta 2 veces con backoff corto.
 * Los 4xx definitivos fallan directo.
 */
async function politeFetch(url: URL): Promise<Response> {
  let networkRetries = 0;
  for (let i = 0; ; i++) {
    let res: Response;
    try {
      // Timeout duro (ver download.ts): un fetch sin respuesta no puede
      // colgar la corrida — aborta y entra al reintento de red.
      res = await fetch(url, { headers: { 'user-agent': WIKIMEDIA_UA }, signal: AbortSignal.timeout(30_000) });
    } catch (err) {
      // TypeError "fetch failed": DNS/conexión reset/timeout.
      if (networkRetries >= 2) throw err;
      networkRetries += 1;
      console.warn(`[wikimedia] fallo de red (${err instanceof Error ? err.message : err}), reintento ${networkRetries}/2 en 10s…`);
      await new Promise((ok) => setTimeout(ok, 10000));
      continue;
    }
    if (res.status !== 429 && res.status < 500) return res;
    if (i >= 3) throw new Error(`Wikimedia API HTTP ${res.status} (tras 3 reintentos de rate limit)`);
    // Retry-After en segundos; fallback 30s (lo observado en la práctica).
    const wait = (Number(res.headers.get('retry-after')) || 30) + 1;
    console.warn(`[wikimedia] HTTP ${res.status}: esperando ${wait}s (intento ${i + 1}/3)…`);
    res.body?.cancel().catch(() => {});
    await new Promise((ok) => setTimeout(ok, wait * 1000));
  }
}

/** Busca en Commons y normaliza. Pagina con gsroffset hasta `limit`. */
export async function searchWikimedia(terms: string, limit: number): Promise<SearchResult> {
  const fetchedAt = new Date().toISOString();
  const entries: UncategorizedEntry[] = [];
  const discarded: { id: string; reason: string }[] = [];
  let offset: number | undefined;
  // `limit` es presupuesto de RESULTADOS CRUDOS (igual que en sample), no de
  // aceptadas: la normalización descarta ~90% (sin autor/thumb/mime), así que
  // llenar `limit` aceptadas paginaría 20+ veces. Con Wikimedia limitando a
  // ~1 request/min desde IPs de datacenter, ese malentendido costaba horas
  // por query; con presupuesto crudo son 2 requests y la cobertura la dan
  // las 6+ queries por categoría.
  let rawSeen = 0;

  while (entries.length < limit && rawSeen < limit) {
    const gsrlimit = Math.min(limit - rawSeen, 50); // máx por página para search
    const url = new URL(API);
    url.searchParams.set('action', 'query');
    url.searchParams.set('format', 'json');
    url.searchParams.set('formatversion', '2');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrsearch', terms);
    url.searchParams.set('gsrnamespace', '6');
    url.searchParams.set('gsrlimit', String(gsrlimit));
    if (offset !== undefined) url.searchParams.set('gsroffset', String(offset));
    url.searchParams.set('prop', 'imageinfo');
    url.searchParams.set('iiprop', 'url|extmetadata|mime');
    url.searchParams.set('iiurlwidth', '400');

    const res = await politeFetch(url);
    const body = (await res.json()) as WikimediaResponse;
    const parsed = parseWikimediaResponse(body, fetchedAt);
    entries.push(...parsed.entries);
    discarded.push(...parsed.discarded);
    rawSeen += parsed.entries.length + parsed.discarded.length;

    const next = body.continue?.gsroffset;
    if (next === undefined) break;
    offset = Number(next);
    if (!Number.isFinite(offset)) break;
    // Cortesía con la API: pausa breve entre páginas consecutivas.
    await new Promise((ok) => setTimeout(ok, 200));
  }
  return {
    entries: entries.slice(0, limit),
    // Los descartes sobrantes de la última página no afectan el corte.
    discarded,
  };
}
