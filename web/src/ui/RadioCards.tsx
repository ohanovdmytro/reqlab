import { useRef, type KeyboardEvent } from 'react';
import { cx } from './cx.ts';
import s from './RadioCards.module.css';

interface Option<T extends string> {
  value: T;
  title: string;
  description: string;
}

interface Props<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}

/** Radio group of bordered cards with a title and a description (custom, not native radios). */
export function RadioCards<T extends string>({ options, value, onChange, label }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent): void => {
    const i = options.findIndex((o) => o.value === value);
    let n = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') n = (i + 1) % options.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') n = (i - 1 + options.length) % options.length;
    if (n < 0) return;
    e.preventDefault();
    onChange(options[n]!.value);
    ref.current?.querySelectorAll<HTMLElement>('[role=radio]')[n]?.focus();
  };
  return (
    <div ref={ref} role="radiogroup" aria-label={label} className={s.group} onKeyDown={onKey}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={cx(s.card, on && s.on)} onClick={() => onChange(o.value)}>
            <span className={s.dot} aria-hidden />
            <span className={s.body}>
              <span className={s.title}>{o.title}</span>
              <span className={s.desc}>{o.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
