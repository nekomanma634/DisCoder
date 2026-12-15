import { useCallback, useEffect, useRef, useState } from 'react';

export function useClipboard(resetDelayMs = 1500) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copy = useCallback(
    (text: string) => {
      navigator.clipboard?.writeText(text).then(() => {
        setCopiedValue(text);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopiedValue((prev) => (prev === text ? null : prev));
        }, resetDelayMs);
      });
    },
    [resetDelayMs]
  );

  return { copiedValue, copy };
}