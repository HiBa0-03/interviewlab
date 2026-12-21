"use client";

import { useCallback, useEffect, useState } from "react";

interface AsyncState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
}

/**
 * Charge des données asynchrones et gère les états "chargement / erreur / données".
 * Important : `fetcher` doit être stable (créé avec useCallback), sinon la requête boucle.
 */
export function useAsyncData<T>(fetcher: () => Promise<T>) {
  const [state, setState] = useState<AsyncState<T>>({ data: null, error: null, loading: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetcher()
      .then((data) => {
        if (!cancelled) setState({ data, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState((previous) => ({ data: previous.data, error, loading: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [fetcher, version]);

  /** Recharge en affichant l'état de chargement. */
  const reload = useCallback(() => {
    setState((previous) => ({ ...previous, error: null, loading: true }));
    setVersion((v) => v + 1);
  }, []);

  /** Recharge sans état de chargement visible (utilisé par le polling). */
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const setData = useCallback((updater: (current: T | null) => T | null) => {
    setState((previous) => ({ ...previous, data: updater(previous.data) }));
  }, []);

  return { ...state, reload, refresh, setData };
}
