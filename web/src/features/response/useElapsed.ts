import { useEffect, useState } from 'react';

/** Milliseconds since `start` (performance.now based), ticking every 100 ms while active. */
export function useElapsed(start: number | null): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (start === null) return;
    setNow(performance.now());
    const t = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(t);
  }, [start]);
  return start === null ? 0 : Math.max(0, now - start);
}
