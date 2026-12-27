import { useEffect, useRef } from 'react';
import { useApp } from '../../store/store.ts';

/** Applies settings.theme to <html data-theme>, with a 150 ms cross-fade on root surfaces only. */
export function useTheme(): void {
  const theme = useApp((s) => s.settings.theme);
  const first = useRef(true);
  useEffect(() => {
    const root = document.documentElement;
    if (!first.current) {
      root.classList.add('theme-fade');
      setTimeout(() => root.classList.remove('theme-fade'), 200);
    }
    first.current = false;
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
  }, [theme]);
}
