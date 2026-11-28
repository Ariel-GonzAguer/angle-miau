'use client';

/**
 * AngleSearch — la isla que convierte el proyecto en producto (REQ-003):
 * agrupa el visor 3D y los resultados reales. El estado de ángulos del
 * visor alimenta `searchByAngle` en vivo; el dataset se carga una sola vez
 * (cache en módulo) y la paginación es explícita con "Mostrar más".
 *
 * Estados de la interfaz (REQ-004): loading, error con "Reintentar",
 * vacío con sugerencia del ángulo más cercano, y thumbnail caído →
 * placeholder CSS (manejado dentro de ReferenceCard).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import type { DatasetEntry } from '../../scripts/types.ts';

import { formatAngles } from '../lib/angles';
import { angleDistance, DEFAULT_PAGE_SIZE, searchByAngle } from '../lib/matching';
import { useDataset } from '../lib/use-dataset';

import { CategoryTabs, TabPanel, type DatasetCategory } from './category-tabs';
import { HeadViewer } from './head-viewer';
import { PresetSearch } from './preset-search';
import { ReferenceGrid, type ReferenceItem } from './reference-grid';

type Angles = { pitch: number; yaw: number; roll: number };

/** Entrada del dataset → item del grid (los campos ya son compatibles). */
function toItem(entry: DatasetEntry): ReferenceItem {
  return {
    id: entry.id,
    author: entry.author,
    source: entry.source,
    license: entry.license,
    pageUrl: entry.pageUrl,
    imageUrl: entry.imageUrl,
  };
}

export function AngleSearch() {
  const { state, retry } = useDataset();
  const [tab, setTab] = useState<DatasetCategory>('heads');
  const [angles, setAngles] = useState<Angles>({ pitch: 0, yaw: 0, roll: 0 });
  const [visible, setVisible] = useState(DEFAULT_PAGE_SIZE);
  const gridSectionRef = useRef<HTMLDivElement>(null);
  // Índice de la primera tarjeta nueva pendiente de foco (tras "Mostrar más").
  const pendingFocusRef = useRef<number | null>(null);

  // Entradas por categoría (para los conteos de los tabs y los presets).
  const byCategory = useMemo(() => {
    const map: Record<DatasetCategory, DatasetEntry[]> = { heads: [], poses: [], hands: [] };
    if (state.status === 'ready') {
      for (const entry of state.entries) map[entry.category]?.push(entry);
    }
    return map;
  }, [state]);

  // Girar → buscar (throttled a rAF por el propio visor: syncState corre en
  // requestAnimationFrame durante el drag).
  const results = useMemo(() => {
    if (state.status !== 'ready') return null;
    return searchByAngle(state.entries, angles, { offset: 0, limit: visible });
  }, [state, angles, visible]);

  // Sugerencia para el estado vacío: la entrada más cercana sin límite de
  // tolerancia (323 distancias puras — solo corre cuando no hay resultados).
  const nearest = useMemo(() => {
    if (state.status !== 'ready') return null;
    let best: { entry: DatasetEntry; distance: number } | null = null;
    for (const entry of state.entries) {
      if (!entry.angles) continue;
      const d = angleDistance(angles, entry.angles);
      if (best === null || d < best.distance) best = { entry, distance: d };
    }
    return best;
  }, [state, angles]);

  const loadMore = () => {
    pendingFocusRef.current = visible; // primera tarjeta nueva
    setVisible((v) => v + DEFAULT_PAGE_SIZE);
  };

  // Tras el commit del "Mostrar más": foco a la primera tarjeta insertada
  // (navegación por teclado sin perder el lugar — REQ-004/plan 3.3).
  useEffect(() => {
    if (pendingFocusRef.current === null) return;
    const index = pendingFocusRef.current;
    pendingFocusRef.current = null;
    const links = gridSectionRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-card-link]');
    links?.[index]?.focus();
  }, [visible]);

  return (
    <div className="space-y-6">
      <CategoryTabs
        active={tab}
        onChange={setTab}
        counts={
          state.status === 'ready'
            ? {
                heads: byCategory.heads.length,
                poses: byCategory.poses.length,
                hands: byCategory.hands.length,
              }
            : {}
        }
      />

      {/* Estados globales del dataset: visible en cualquier tab (REQ-004). */}
      {state.status === 'loading' && (
        <div className="panel flex min-h-48 items-center justify-center p-8" role="status">
          <p className="text-sm text-ref-muted">Cargando dataset…</p>
        </div>
      )}

      {state.status === 'error' && (
        <div className="panel flex min-h-48 flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="text-lg font-medium text-ref-ink">No se pudo cargar el dataset</p>
          <p className="text-sm text-ref-muted">{state.message}</p>
          <button
            type="button"
            onClick={retry}
            className="rounded border border-ref-accent px-4 py-2 text-sm font-medium text-ref-accent hover:bg-ref-accent/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent"
          >
            Reintentar
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <TabPanel category="heads" active={tab}>
            <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
              <section aria-label="Visor de ángulo" className="space-y-4">
                <p className="text-sm text-ref-muted">
                  Girá la cabeza hasta el ángulo que querés dibujar. Los resultados de la derecha se
                  ajustan a esa pose en vivo.
                </p>
                <HeadViewer onAnglesChange={setAngles} />
              </section>

              <section aria-label="Resultados" className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-semibold">Resultados</h2>
                  <p className="text-caption text-ref-muted">
                    {results
                      ? `${results.total} foto${results.total === 1 ? '' : 's'} cerca de ${formatAngles(angles.pitch, angles.yaw, angles.roll)}`
                      : 'buscando por ángulo de cabeza…'}
                  </p>
                </div>

                <div ref={gridSectionRef}>
                  {results && results.total === 0 ? (
                    <div className="panel flex min-h-48 flex-col items-center justify-center gap-2 p-8 text-center">
                      <p className="text-lg font-medium text-ref-ink">
                        No hay fotos cerca de ese ángulo
                      </p>
                      <p className="text-sm text-ref-muted">
                        {nearest
                          ? `La referencia más cercana está a ${Math.round(nearest.distance)}° (pitch ${nearest.entry.angles?.pitch}°, yaw ${nearest.entry.angles?.yaw}°) — girá un poco hacia allá.`
                          : 'Girá la cabeza un poco y probá de nuevo.'}
                      </p>
                    </div>
                  ) : (
                    results && (
                      <>
                        <ReferenceGrid items={results.items.map((m) => toItem(m.entry))} />
                        {results.hasMore && (
                          <div className="mt-4 flex justify-center">
                            <button
                              type="button"
                              onClick={loadMore}
                              className="rounded border border-ref-accent px-4 py-2 text-sm font-medium text-ref-accent hover:bg-ref-accent/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent"
                            >
                              Mostrar más ({results.total - results.items.length} restantes)
                            </button>
                          </div>
                        )}
                      </>
                    )
                  )}
                </div>
              </section>
            </div>
          </TabPanel>

          <TabPanel category="poses" active={tab}>
            <section aria-label="Resultados de poses">
              <PresetSearch category="poses" entries={byCategory.poses} />
            </section>
          </TabPanel>

          <TabPanel category="hands" active={tab}>
            <section aria-label="Resultados de manos">
              <PresetSearch category="hands" entries={byCategory.hands} />
            </section>
          </TabPanel>
        </>
      )}
    </div>
  );
}
