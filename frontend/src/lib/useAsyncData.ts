import { useCallback, useEffect, useState } from "react";

interface State<T> {
  loader?: () => Promise<T>;
  key: number;
  data?: T;
  error: unknown;
}

/**
 * Load data in an effect without race conditions: responses for an outdated
 * `loader` (e.g. a previous page or search term) are ignored. State is only
 * set from promise callbacks, and `loading` is derived rather than stored.
 *
 * `loader` must be memoised (useCallback) – a new identity triggers a load.
 */
export function useAsyncData<T>(loader: () => Promise<T>) {
  const [key, setKey] = useState(0);
  const [state, setState] = useState<State<T>>({ key: -1, error: null });

  useEffect(() => {
    let ignore = false;
    loader().then(
      (data) => {
        if (!ignore) setState({ loader, key, data, error: null });
      },
      (error) => {
        if (!ignore) setState((s) => ({ ...s, loader, key, error }));
      }
    );
    return () => {
      ignore = true;
    };
  }, [loader, key]);

  /** Reload, showing the loading state. */
  const reload = useCallback(() => setKey((k) => k + 1), []);

  /** Re-fetch in the background without flipping `loading` (for polling). */
  const refreshSilently = useCallback(() => {
    loader().then(
      (data) => setState((s) => (s.loader === loader ? { ...s, data, error: null } : s)),
      () => undefined
    );
  }, [loader]);

  const loading = state.loader !== loader || state.key !== key;
  return { data: state.data, error: state.error, loading, reload, refreshSilently };
}
