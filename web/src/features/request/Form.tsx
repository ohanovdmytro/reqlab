import type { ReactNode } from 'react';
import s from './Form.module.css';

/** 120 px label column aligned to the control's first line, max width 560 (finding 17). */
export const FormGrid = ({ children }: { children: ReactNode }) => <div className={s.grid}>{children}</div>;

export function FormRow({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <>
      <label className={s.label} htmlFor={htmlFor}>
        {label}
      </label>
      <div className={s.control}>
        {children}
        {hint && <div className={s.hint}>{hint}</div>}
      </div>
    </>
  );
}

export const Note = ({ children, tone }: { children: ReactNode; tone?: 'warn' }) => <p className={tone === 'warn' ? s.warn : s.note}>{children}</p>;

export const SectionTitle = ({ children }: { children: ReactNode }) => <h3 className={`caps ${s.section}`}>{children}</h3>;
