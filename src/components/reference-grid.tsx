/**
 * ReferenceGrid — grid de resultados con atribución (RSC, cero JS cliente).
 *
 * En F1 recibe placeholders; en F3 recibe entradas del dataset real. El
 * componente es puro: items vacíos → estado vacío con mensaje en español.
 */

export type ReferenceItem = {
  id: string;
  author: string;
  source: string; // ej. "Wikimedia Commons"
  license: string; // ej. "CC BY-SA 4.0"
  pageUrl: string;
};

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
  const initial = item.author.trim().charAt(0).toUpperCase() || '?';
  return (
    <article className="panel overflow-hidden">
      {/* Placeholder CSS en F1; en F3 acá va el <img> hotlinkeado con lazy */}
      <div
        className="thumb-placeholder flex aspect-[4/5] items-center justify-center text-3xl font-bold text-ref-muted/60"
        aria-hidden="true"
      >
        {initial}
      </div>
      <div className="space-y-1 p-3">
        <p className="text-sm font-medium text-ref-ink">{item.author}</p>
        <p className="text-caption text-ref-muted">
          {item.source} · {item.license}
        </p>
        <a
          href={item.pageUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-sm text-ref-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent"
        >
          Ver original
        </a>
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

/** Items placeholder para la vista de F1 (los reales llegan en F3). */
export const PLACEHOLDER_REFERENCES = PLACEHOLDER_ITEMS;
