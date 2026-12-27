import { useCallback, type KeyboardEvent, type RefObject } from 'react';

/**
 * Roving tabindex for a vertical list: only one row (data-row) is a tab stop;
 * arrows/Home/End move focus between rows (finding 6).
 */
export function useRovingList(ref: RefObject<HTMLElement | null>): { onKeyDown: (e: KeyboardEvent) => void; onFocus: (e: React.FocusEvent) => void } {
  const rows = useCallback((): HTMLElement[] => Array.from(ref.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []), [ref]);
  const focusRow = (list: HTMLElement[], el: HTMLElement | undefined): void => {
    if (!el) return;
    for (const r of list) r.tabIndex = r === el ? 0 : -1;
    el.focus();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    const list = rows();
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    let n = -1;
    if (e.key === 'ArrowDown') n = Math.min(list.length - 1, i + 1);
    else if (e.key === 'ArrowUp') n = Math.max(0, i - 1);
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = list.length - 1;
    if (n < 0) return;
    e.preventDefault();
    focusRow(list, list[n]);
  };
  const onFocus = (e: React.FocusEvent): void => {
    const list = rows();
    const t = e.target as HTMLElement;
    if (list.includes(t)) for (const r of list) r.tabIndex = r === t ? 0 : -1;
  };
  return { onKeyDown, onFocus };
}

/** Makes sure exactly one row is tabbable after a render. */
export function ensureOneTabStop(container: HTMLElement | null): void {
  if (!container) return;
  const list = Array.from(container.querySelectorAll<HTMLElement>('[data-row]'));
  if (!list.length) return;
  if (!list.some((r) => r.tabIndex === 0)) list[0]!.tabIndex = 0;
}
