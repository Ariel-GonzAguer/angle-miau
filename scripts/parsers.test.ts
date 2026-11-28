/**
 * Tests de los parsers de Wikimedia y NASA + dedup (REQ-002), contra
 * fixtures JSON reales capturadas de las APIs (ver scripts/fixtures/).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseNasaResponse, type NasaResponse } from './nasa.ts';
import { parseWikimediaResponse, type WikimediaResponse } from './wikimedia.ts';
import { dedupByPageUrl, type DatasetEntry } from './types.ts';

const FETCHED_AT = '2026-11-28T00:00:00.000Z';

function loadWikimedia(name: string): WikimediaResponse {
  return JSON.parse(readFileSync(`scripts/fixtures/${name}`, 'utf8')) as WikimediaResponse;
}

describe('parser Wikimedia Commons', () => {
  it('normaliza la respuesta real (ids, autor, licencia, URLs)', () => {
    const { entries, discarded } = parseWikimediaResponse(loadWikimedia('wikimedia-search.json'), FETCHED_AT);

    expect(discarded).toEqual([]);
    expect(entries.length).toBeGreaterThanOrEqual(2);
    for (const e of entries) {
      expect(e.source).toBe('wikimedia');
      expect(e.category).toBe('heads');
      expect(e.id).not.toContain('File:');
      expect(e.pageUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(e.imageUrl).toMatch(/^https:\/\//);
      expect(e.author.length).toBeGreaterThan(0);
      expect(e.license.length).toBeGreaterThan(0);
      expect(e.fetchedAt).toBe(FETCHED_AT);
    }
  });

  it('descarta páginas con metadatos faltantes (sin autor / sin licencia)', () => {
    const { entries, discarded } = parseWikimediaResponse(loadWikimedia('wikimedia-search-missing.json'), FETCHED_AT);
    expect(entries).toEqual([]);
    const reasons = discarded.map((d) => d.reason);
    expect(reasons).toContain('sin autor');
    expect(reasons).toContain('sin licencia');
  });

  it('descarta archivos con mime distinto de image/jpeg', () => {
    const body: WikimediaResponse = {
      query: {
        pages: [
          {
            title: 'File:Dibujo.png',
            imageinfo: [
              {
                mime: 'image/png',
                thumburl: 'https://x/400px-Dibujo.png',
                descriptionurl: 'https://commons.wikimedia.org/wiki/File:Dibujo.png',
                extmetadata: {
                  Artist: { value: 'Alguien' },
                  LicenseShortName: { value: 'CC BY-SA 4.0' },
                },
              },
            ],
          },
        ],
      },
    };
    const { entries, discarded } = parseWikimediaResponse(body, FETCHED_AT);
    expect(entries).toEqual([]);
    expect(discarded[0]?.reason).toContain('mime');
  });
});

describe('parser NASA Images', () => {
  it('normaliza la respuesta real con fallback de autor a NASA', () => {
    const body = JSON.parse(readFileSync('scripts/fixtures/nasa-search.json', 'utf8')) as NasaResponse;
    const { entries, discarded } = parseNasaResponse(body, FETCHED_AT);

    // La fixture real capturada tiene photographer/credit ausentes: el caso
    // de metadatos faltantes de esta fuente es el fallback a 'NASA'.
    expect(entries.length).toBeGreaterThanOrEqual(2);
    for (const e of entries) {
      expect(e.source).toBe('nasa');
      expect(e.author).toBe('NASA');
      expect(e.license).toBe('Public Domain (NASA)');
      expect(e.pageUrl).toMatch(/^https:\/\/images\.nasa\.gov\/details\/.+/);
      expect(e.imageUrl).toContain('images-assets.nasa.gov');
    }
    expect(discarded).toEqual([]);
  });

  it('prefiere photographer cuando existe', () => {
    const body: NasaResponse = {
      collection: {
        items: [
          {
            data: [{ nasa_id: 'abc', title: 'Foto', photographer: 'Bill Ingalls', credit: 'NASA/Bill' }],
            links: [{ href: 'https://images-assets.nasa.gov/image/abc/abc~medium.jpg' }],
          },
        ],
      },
    };
    const { entries } = parseNasaResponse(body, FETCHED_AT);
    expect(entries[0]?.author).toBe('Bill Ingalls');
  });

  it('descarta items sin thumbnail', () => {
    const body: NasaResponse = {
      collection: { items: [{ data: [{ nasa_id: 'x1', title: 'Sin link' }] }] },
    };
    const { entries, discarded } = parseNasaResponse(body, FETCHED_AT);
    expect(entries).toEqual([]);
    expect(discarded[0]?.reason).toBe('sin thumbnail');
  });
});

describe('dedup por pageUrl (REQ-002)', () => {
  it('colapsa duplicados entre queries y conserva el primero', () => {
    const base: Omit<DatasetEntry, 'pageUrl' | 'id'> = {
      source: 'wikimedia',
      imageUrl: 'https://x/400.jpg',
      author: 'A',
      license: 'CC BY 4.0',
      licenseUrl: '',
      category: 'heads',
      fetchedAt: FETCHED_AT,
    };
    const a: DatasetEntry = { ...base, id: '1', pageUrl: 'https://commons/1' };
    const b: DatasetEntry = { ...base, id: '2', pageUrl: 'https://commons/2' };
    const aDup: DatasetEntry = { ...base, id: '1-otra-query', pageUrl: 'https://commons/1' };

    const deduped = dedupByPageUrl([a, aDup, b]);
    expect(deduped).toHaveLength(2);
    expect(deduped[0]?.id).toBe('1'); // primera gana
    expect(deduped[1]?.id).toBe('2');
  });
});
