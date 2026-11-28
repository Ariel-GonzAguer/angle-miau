'use client';

/**
 * ReferenceGrid — grid de resultados con atribución completa (REQ-003).
 *
 * Cliente: la tarjeta maneja el error de imagen (archivo faltante →
 * placeholder CSS, sin romper el layout, REQ-004). Los thumbnails se sirven
 * del propio sitio desde `data/thumbs/` (decisión del dueño en F2: sin
 * hotlinking); la atribución y el link al original siempre visibles.
 */

import { useState } from 'react';

export type ReferenceItem = {
  id: string;
  author: string;
  source: string; // "wikimedia" | "nasa" en el dataset real; texto libre en placeholders
  license: string; // ej. "CC BY-SA 4.0"
  pageUrl: string;
  /** Thumbnail versionado servido por el propio sitio (opcional en placeholders). */
  imageUrl?: string;
  /** Similitud 0..1 con el preset buscado (tabs Poses/Manos, F4). */
  similarity?: number;
};

/** Nombre legible de la fuente para la tarjeta. */
function sourceLabel(source: string): string {
  if (source === 'wikimedia') return 'Wikimedia Commons';
  if (source === 'nasa') return 'NASA Images';
  return source;
}

const PLACEHOLDER_ITEMS: ReferenceItem[] = [
  {
    id: 'ph-1',
    author: 'Autora de ejemplo',
    source: 'Wikimedia Commons',
    license: 'CC BY-SA 4.0',
    pageUrl: 'https://commons.wikimedia.org/',
  },
  {
    id: 'ph-2',
    author: 'Fotógrafo de ejemplo',
    source: 'NASA Images',
    license: 'Public Domain (NASA)',
    pageUrl: 'https://images.nasa.gov/',
  },
  {
    id: 'ph-3',
    author: 'Colaborador de ejemplo',
    source: 'Wikimedia Commons',
    license: 'CC BY 4.0',
    pageUrl: 'https://commons.wikimedia.org/',
  },
];

function ReferenceCard({ item }: { item: ReferenceItem }) {
  const [broken, setBroken] = useState(false);
  const initial = item.author.trim().charAt(0).toUpperCase() || '?';
  const showImage = item.imageUrl !== undefined && !broken;

  return (
    <article className="panel overflow-hidden">
      {/* Thumbnail local (o placeholder CSS si falta/cayó — REQ-004 onError). */}
      {showImage ? (
        <img
          src={item.imageUrl}
          alt={`Referencia: ${item.author} — ${item.license}`}
          loading="lazy"
          decoding="async"
          className="aspect-[4/5] w-full bg-ref-panel object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        <div
          className="thumb-placeholder flex aspect-[4/5] items-center justify-center text-3xl font-bold text-ref-muted/60"
          aria-hidden="true"
        >
          {initial}
        </div>
      )}
      <div className="space-y-1 p-3">
        <p className="text-sm font-medium text-ref-ink">{item.author}</p>
        <p className="text-caption text-ref-muted">
          {sourceLabel(item.source)} · {item.license}
        </p>
        <div className="flex items-baseline justify-between gap-2">
          <a
            href={item.pageUrl}
            target="_blank"
            rel="noreferrer"
            data-card-link=""
            className="inline-block text-sm text-ref-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent"
          >
            Ver original
          </a>
          {item.similarity !== undefined && (
            <span className="text-caption text-ref-muted" aria-label={`Similitud ${Math.round(item.similarity * 100)}%`}>
              {Math.round(item.similarity * 100)}% parecido
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function ReferenceGrid({ items }: { items?: ReferenceItem[] }) {
  const list = items ?? PLACEHOLDER_ITEMS;

  if (list.length === 0) {
    return (
      <div className="panel flex min-h-48 flex-col items-center justify-center gap-2 p-8 text-center">
        <p className="text-lg font-medium text-ref-ink">No hay fotos cerca de ese ángulo</p>
        <p className="text-sm text-ref-muted">
          Girá la cabeza un poco y probá de nuevo — hay referencias en los ángulos cercanos.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {list.map((item) => (
        <ReferenceCard key={item.id} item={item} />
      ))}
    </div>
  );
}

/** Items placeholder (tests de F1 y demo manual). */
export const PLACEHOLDER_REFERENCES = PLACEHOLDER_ITEMS;
