import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx.ts';
import s from './Tabs.module.css';
import { useIndicator } from './useIndicator.ts';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  /** Count pill (hidden when 0/undefined). */
  count?: number;
  /** Neutral dot meaning "configured". */
  marker?: boolean;
  markerLabel?: string;
}

interface Props<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  idPrefix: string;
  /** Content placed at the right end of the tab row (same toolbar height). */
  end?: ReactNode;
  className?: string;
}

/** Tab list with a single sliding underline and roving tabindex. */
export function Tabs<T extends string>({ items, value, onChange, label, idPrefix, end, className }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const ind = useIndicator(ref, '[aria-selected="true"]', [value, items.length]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const i = items.findIndex((x) => x.id === value);
    let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % items.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + items.length) % items.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = items.length - 1;
    if (n < 0) return;
    e.preventDefault();
    const next = items[n]!;
    onChange(next.id);
    ref.current?.querySelector<HTMLElement>(`#${idPrefix}-tab-${next.id}`)?.focus();
  };
  return (
    <div ref={ref} role="tablist" aria-label={label} className={cx(s.list, className)} onKeyDown={onKey}>
      {items.map((it) => (
        <button
          key={it.id}
          id={`${idPrefix}-tab-${it.id}`}
          role="tab"
          type="button"
          aria-selected={it.id === value}
          aria-controls={`${idPrefix}-panel`}
          tabIndex={it.id === value ? 0 : -1}
          className={s.tab}
          onClick={() => onChange(it.id)}
        >
          {it.label}
          {!!it.count && <span className={s.count} aria-label={`${it.count} items`}>{it.count}</span>}
          {it.marker && <span className={s.marker} role="img" aria-label={it.markerLabel ?? 'configured'} />}
        </button>
      ))}
      <span aria-hidden className={cx(s.indicator, ind.ready && s.anim)} style={{ transform: `translateX(${ind.x}px) scaleX(${ind.w})` }} />
      {end && (
        <>
          <span className={s.spacer} />
          <div className={s.end}>{end}</div>
        </>
      )}
    </div>
  );
}

export const tabsStyles = s;
