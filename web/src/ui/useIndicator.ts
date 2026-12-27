import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * Measures the selected item inside `container` (found by `selector`) so a single
 * indicator element can slide to it with a transform.
 */
export function useIndicator(container: RefObject<HTMLElement | null>, selector: string, deps: unknown[]): { x: number; w: number; ready: boolean } {
  const [pos, setPos] = useState({ x: 0, w: 0, ready: false });
  const animate = useRef(false);
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const measure = (): void => {
      const sel = el.querySelector<HTMLElement>(selector);
      if (!sel) {
        setPos((p) => (p.w === 0 ? p : { x: 0, w: 0, ready: animate.current }));
        return;
      }
      const x = sel.offsetLeft;
      const w = sel.offsetWidth;
      setPos((p) => (p.x === x && p.w === w && p.ready === animate.current ? p : { x, w, ready: animate.current }));
      animate.current = true;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return pos;
}
