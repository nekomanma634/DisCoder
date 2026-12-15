import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { isAbortError } from '../utils/fetch';

export interface UseAsyncDataOptions<T> {
  initialData: T;
  enabled?: boolean;
  initialLoading?: boolean;
  resetOnError?: boolean;
  defaultErrorMessage?: string;
}

export interface UseAsyncDataResult<T> {
  data: T;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useAsyncData<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList,
  options: UseAsyncDataOptions<T>
): UseAsyncDataResult<T> {
  const {
    initialData,
    enabled = true,
    initialLoading = true,
    resetOnError = false,
    defaultErrorMessage = 'データの読み込みに失敗しました。',
  } = options;

  const [data, setData] = useState<T>(initialData);
  const [loading, setLoading] = useState<boolean>(initialLoading);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const initialDataRef = useRef(initialData);
  initialDataRef.current = initialData;

  const refetch = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetcherRef
      .current(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        if (resetOnError) {
          setData(initialDataRef.current);
        }
        setError(err instanceof Error ? err.message : defaultErrorMessage);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, reloadTick, resetOnError, defaultErrorMessage, ...deps]);

  return { data, loading, error, refetch };
}