'use client';

/**
 * CategoryTabs — barra de tabs Cabezas / Poses / Manos (REQ-002/F4).
 *
 * Tabs con ARIA (tablist/tab + aria-selected + tabpanel referenciado) y
 * conteo por categoría cuando el dataset está cargado. La activación es por
 * click/Enter (botones nativos): los tres tabs son siempre visibles, así
 * que no se requiere navegación por flechas.
 */

import type { ReactNode } from 'react';

export type DatasetCategory = 'heads' | 'poses' | 'hands';

const TABS: readonly { id: DatasetCategory; label: string }[] = [
  { id: 'heads', label: 'Cabezas' },
  { id: 'poses', label: 'Poses' },
  { id: 'hands', label: 'Manos' },
];

export function CategoryTabs({
  active,
  onChange,
  counts,
}: {
  active: DatasetCategory;
  onChange: (category: DatasetCategory) => void;
  /** Cantidad de entradas por categoría (opcional; se muestra si hay). */
  counts?: Partial<Record<DatasetCategory, number>>;
}) {
  return (
    <div
      role="tablist"
      aria-label="Categoría de referencia"
      className="flex gap-1 rounded border border-ref-panel bg-ref-panel/60 p-1"
    >
      {TABS.map((tab) => {
        const selected = tab.id === active;
        const count = counts?.[tab.id];
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            onClick={() => onChange(tab.id)}
            className={`flex-1 rounded px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent ${
              selected
                ? 'bg-ref-accent text-ref-bg'
                : 'text-ref-muted hover:text-ref-ink hover:bg-ref-accent/10'
            }`}
          >
            {tab.label}
            {typeof count === 'number' && (
              <span className={`ml-1 text-caption ${selected ? 'opacity-80' : 'opacity-60'}`}>
                · {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Panel de tab con id/labelledby consistentes con la barra. */
export function TabPanel({
  category,
  active,
  children,
}: {
  category: DatasetCategory;
  active: DatasetCategory;
  children: ReactNode;
}) {
  if (category !== active) return null;
  return (
    <div role="tabpanel" id={`panel-${category}`} aria-labelledby={`tab-${category}`}>
      {children}
    </div>
  );
}
