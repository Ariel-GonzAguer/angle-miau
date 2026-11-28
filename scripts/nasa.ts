/**
 * Cliente y parser de NASA Images API (REQ-002).
 *
 * Query: https://images-api.nasa.gov/search?q=…&media_type=image con
 * paginación por `page` (page_size hasta 100). El thumb es el asset
 * `~medium.jpg` del item; la página original es
 * `https://images.nasa.gov/details/{nasa_id}`.
 *
 * Decisiones del parser (dentro del margen del REQ):
 *  - Licencia: "Public Domain (NASA)" fija — el catálogo NASA Images es de
 *    dominio público según la política de medios de la agencia (spec).
 *  - Autor: photographer ?? credit ?? 'NASA' (la agencia es el autor
 *    editorial de su catálogo; nunca dejamos autor vacío — el caso real
 *    más común en este API es photographer/credit ausentes).
 *  - licenseUrl '' (la API no expone URL de licencia; pageUrl + nombre
 *    cubren la atribución).
 */
import type { UncategorizedEntry } from './types.ts';

/** User-Agent descriptivo (misma política de cortesía que Wikimedia). */
export const NASA_UA = 'angleref-personal/0.1 (contacto en el repo)';

const API = 'https://images-api.nasa.gov/search';

/** Item crudo de NASA Images (campos que usamos). */
export interface NasaItem {
  data?: {
    nasa_id?: string;
    title?: string;
    photographer?: string | null;
    credit?: string | null;
  }[];
  links?: { href?: string }[];
}

export interface NasaResponse {
  collection?: { items?: NasaItem[] };
}

/**
 * Parser puro: respuesta cruda → entradas normalizadas + descartes motivados.
 * Sin I/O, testeable contra fixtures reales.
 */
export function parseNasaResponse(
  body: NasaResponse,
  fetchedAt: string,
): { entries: UncategorizedEntry[]; discarded: { id: string; reason: string }[] } {
  const entries: UncategorizedEntry[] = [];
  const discarded: { id: string; reason: string }[] = [];

  for (const item of body.collection?.items ?? []) {
    const data = item.data?.[0];
    const id = data?.nasa_id;
    const thumb = item.links?.[0]?.href;
    if (!id || !data.title) {
      discarded.push({ id: id ?? '(sin nasa_id)', reason: 'sin nasa_id o título' });
      continue;
    }
    if (!thumb) {
      discarded.push({ id, reason: 'sin thumbnail' });
      continue;
    }
    entries.push({
      id,
      source: 'nasa',
      pageUrl: `https://images.nasa.gov/details/${id}`,
      imageUrl: thumb,
      author: (data.photographer ?? data.credit ?? 'NASA').trim(),
      license: 'Public Domain (NASA)',
      licenseUrl: '',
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

/** Busca en NASA Images y normaliza. Pagina por `page` hasta `limit`. */
export async function searchNasa(terms: string, limit: number): Promise<SearchResult> {
  const fetchedAt = new Date().toISOString();
  const entries: UncategorizedEntry[] = [];
  const discarded: { id: string; reason: string }[] = [];
  const pageSize = Math.min(limit, 100);
  let page = 1;

  while (entries.length < limit) {
    const url = new URL(API);
    url.searchParams.set('q', terms);
    url.searchParams.set('media_type', 'image');
    url.searchParams.set('page_size', String(pageSize));
    url.searchParams.set('page', String(page));

    const res = await fetch(url, { headers: { 'user-agent': NASA_UA } });
    if (!res.ok) {
      throw new Error(`NASA Images API HTTP ${res.status} para "${terms}"`);
    }
    const body = (await res.json()) as NasaResponse;
    const items = body.collection?.items ?? [];
    const parsed = parseNasaResponse(body, fetchedAt);
    entries.push(...parsed.entries);
    discarded.push(...parsed.discarded);

    // Página vacía o incompleta → no hay más resultados.
    if (items.length === 0 || items.length < pageSize) break;
    page += 1;
    await new Promise((ok) => setTimeout(ok, 200));
  }
  return { entries: entries.slice(0, limit), discarded };
}
