'use client';

/**
 * PresetSearch — panel de búsqueda por similitud para Poses y Manos
 * (REQ-002/F4). Se elige un preset (chips), se ajusta la similitud mínima
 * (slider) y el grid ordena por similitud descendente con paginación de 24
 * y foco gestionado tras "Mostrar más" (mismo patrón que la tab Cabezas).
 *
 * Estados: loading/error heredados del dataset (los maneja AngleSearch);
 * acá solo el vacío honesto — "ninguna referencia llega a esa similitud".
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import type { DatasetEntry } from '../../scripts/types.ts';

import {
  HAND_PRESETS,
  POSE_PRESETS,
  handSimilarityVector,
  poseSimilarityVectors,
  poseFeatureVector,
  type SimilarityPreset,
} from '../lib/poses';

import { ReferenceGrid, type ReferenceItem } from './reference-grid';

/** Tamaño de página idéntico a la tab Cabezas. */
const PAGE_SIZE = 24;

/**
 * Rangos del slider de similitud por categoría (calibrados contra las
 * distribuciones reales del dataset v2 — TASK-003.2): las poses viven en
 * una banda más estrecha (0.45-0.85 con presets en unidades corporativas)
 * que las manos (0.15-0.95).
 */
const SLIDER_BY_CATEGORY: Record<Category, { min: number; max: number; step: number; def: number }> = {
  poses: { min: 0.45, max: 0.8, step: 0.05, def: 0.55 },
  hands: { min: 0.15, max: 0.95, step: 0.05, def: 0.6 },
};

type Category = 'poses' | 'hands';

function toItem(entry: DatasetEntry, similarity: number): ReferenceItem {
  return {
    id: entry.id,
    author: entry.author,
    source: entry.source,
    license: entry.license,
    pageUrl: entry.pageUrl,
    imageUrl: entry.imageUrl,
    similarity,
  };
}

/** Similitud de una entrada contra el preset activo (0 si es inservible). */
function similarityOf(entry: DatasetEntry, category: Category, preset: SimilarityPreset): number {
  if (!entry.landmarks) return 0;
  return category === 'poses'
    ? poseSimilarityVectors(poseFeatureVector(entry.landmarks) ?? [], preset.vector)
    : handSimilarityVector(entry.landmarks, entry.hand, preset.vector);
}

export function PresetSearch({ category, entries }: { category: Category; entries: DatasetEntry[] }) {
  const presets = category === 'poses' ? POSE_PRESETS : HAND_PRESETS;
  const [presetId, setPresetId] = useState(presets[0]!.id);
  const [minSimilarity, setMinSimilarity] = useState(SLIDER_BY_CATEGORY[category].def);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const gridSectionRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<number | null>(null);

  // Si cambia la categoría, el primer preset de la nueva lista y su slider.
  useEffect(() => {
    setPresetId((current) => (presets.some((p) => p.id === current) ? current : presets[0]!.id));
    setMinSimilarity(SLIDER_BY_CATEGORY[category].def);
    setVisible(PAGE_SIZE);
  }, [category, presets]);

  const preset = presets.find((p) => p.id === presetId) ?? presets[0]!;

  // Similitud de TODAS las entradas de la categoría contra el preset activo
  // (~decenas de vectores de 21-24 dims por variante: barato en cliente).
  const ranked = useMemo(() => {
    return entries
      .map((entry) => ({ entry, similarity: similarityOf(entry, category, preset) }))
      .filter((r) => r.similarity >= minSimilarity)
      .sort((x, y) => y.similarity - x.similarity || x.entry.id.localeCompare(y.entry.id));
  }, [entries, category, preset, minSimilarity]);

  const page = ranked.slice(0, visible);

  const loadMore = () => {
    pendingFocusRef.current = visible; // primera tarjeta nueva
    setVisible((v) => v + PAGE_SIZE);
  };

  useEffect(() => {
    if (pendingFocusRef.current === null) return;
    const index = pendingFocusRef.current;
    pendingFocusRef.current = null;
    const links = gridSectionRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-card-link]');
    links?.[index]?.focus();
  }, [visible]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-ref-muted">
        {category === 'poses'
          ? 'Elegí la pose que querés dibujar; el grid ordena las referencias por parecido.'
          : 'Elegí el tipo de mano que buscás; el grid ordena las referencias por parecido.'}
      </p>

      {/* Chips de presets */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Presets de búsqueda">
        {presets.map((p) => {
          const selected = p.id === preset.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setPresetId(p.id);
                setVisible(PAGE_SIZE);
              }}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent ${
                selected
                  ? 'border-ref-accent bg-ref-accent text-ref-bg'
                  : 'border-ref-panel text-ref-muted hover:text-ref-ink hover:border-ref-accent/60'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Umbral de similitud mínima (configurable — REQ-002/F4) */}
      <div className="flex items-center gap-3">
        <label htmlFor="min-similarity" className="text-sm text-ref-muted">
          Similitud mínima
        </label>
        <input
          id="min-similarity"
          type="range"
          min={SLIDER_BY_CATEGORY[category].min}
          max={SLIDER_BY_CATEGORY[category].max}
          step={SLIDER_BY_CATEGORY[category].step}
          value={minSimilarity}
          onChange={(e) => {
            setMinSimilarity(Number(e.target.value));
            setVisible(PAGE_SIZE);
          }}
          className="w-44 accent-ref-accent"
        />
        <span className="text-sm font-medium text-ref-ink" aria-live="polite">
          {Math.round(minSimilarity * 100)}%
        </span>
      </div>

      <p className="text-caption text-ref-muted" aria-live="polite">
        {ranked.length} referencia{ranked.length === 1 ? '' : 's'} para “{preset.label}”
      </p>

      <div ref={gridSectionRef}>
        {ranked.length === 0 ? (
          <div className="panel flex min-h-48 flex-col items-center justify-center gap-2 p-8 text-center">
            <p className="text-lg font-medium text-ref-ink">Ninguna referencia llega a esa similitud</p>
            <p className="text-sm text-ref-muted">Bajá la similitud mínima o probá otro preset.</p>
          </div>
        ) : (
          <>
            <ReferenceGrid items={page.map((r) => toItem(r.entry, r.similarity))} />
            {ranked.length > visible && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="rounded border border-ref-accent px-4 py-2 text-sm font-medium text-ref-accent hover:bg-ref-accent/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ref-accent"
                >
                  Mostrar más ({ranked.length - page.length} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
