/**
 * Hook de carga del dataset (REQ-002): estados loading/ready/error con botón
 * "Reintentar". El dataset se cachea a nivel módulo tras el primer fetch —
 * girar la cabeza nunca re-descarga nada (el estado sobrevive a re-mounts
 * de la isla dentro de la misma pestaña).
 */

import { useCallback, useEffect, useState } from 'react';

import type { DatasetEntry } from '../../scripts/types.ts';

import { fetchDataset } from './dataset.ts';

export type DatasetState =
  | { status: 'loading' }
  | { status: 'ready'; entries: DatasetEntry[] }
  | { status: 'error'; message: string };

/** Cache del módulo: `null` hasta que el primer fetch sale bien. */
let cache: DatasetEntry[] | null = null;

export function useDataset(): { state: DatasetState; retry: () => void } {
  // Estado inicial sincronizado con el server render (cache vacío en SSR ⇒
  // 'loading' en ambos lados, sin mismatch de hidratación).
  const [state, setState] = useState<DatasetState>(() =>
    cache ? { status: 'ready', entries: cache } : { status: 'loading' },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (cache) {
      setState({ status: 'ready', entries: cache });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    fetchDataset()
      .then((entries) => {
        cache = entries;
        if (!cancelled) setState({ status: 'ready', entries });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : String(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { state, retry };
}
