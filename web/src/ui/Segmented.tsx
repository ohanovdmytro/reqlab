import { useRef, type KeyboardEvent } from 'react';
import { cx } from './cx.ts';
import s from './Segmented.module.css';
import { useIndicator } from './useIndicator.ts';

interface Props<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}

/** Radio group styled as a segmented control with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange, label }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const ind = useIndicator(ref, '[aria-checked="true"]', [value, options.length]);
  const onKey = (e: KeyboardEvent): void => {
    const i = options.findIndex((o) => o.value === value);
    let n = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % options.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + options.length) % options.length;
    if (n < 0) return;
    e.preventDefault();
    onChange(options[n]!.value);
    (ref.current?.children[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <div ref={ref} role="radiogroup" aria-label={label} className={s.seg} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} className={s.opt} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
      <span aria-hidden className={cx(s.thumb, ind.ready && s.anim)} style={{ transform: `translateX(${ind.x}px)`, width: ind.w }} />
    </div>
  );
}
