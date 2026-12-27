import type { ReactNode } from 'react';
import { cx } from './cx.ts';
import s from './Checkbox.module.css';

interface Props {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  /** Accessible name when there is no visible label. */
  ariaLabel?: string;
  disabled?: boolean;
  title?: string;
}

export function Checkbox({ checked, onChange, label, ariaLabel, disabled, title }: Props) {
  const box = (
    <input
      type="checkbox"
      className={s.box}
      checked={checked}
      disabled={disabled}
      aria-label={label ? undefined : ariaLabel}
      title={title}
      onChange={(e) => onChange(e.currentTarget.checked)}
    />
  );
  if (!label) return box;
  return (
    <label className={cx(s.wrap, disabled && s.disabled)} title={title}>
      {box}
      <span className={s.label}>{label}</span>
    </label>
  );
}
