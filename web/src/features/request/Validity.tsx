import { CircleAlert, CircleCheck } from 'lucide-react';
import s from './BodyTab.module.css';

export type ValidityState = { ok: true; text: string } | { ok: false; text: string } | null;

/** Fixed slot for "Valid JSON" / error text; truncates instead of growing. */
export function Validity({ state }: { state: ValidityState }) {
  return (
    <span className={`${s.valid} ${state ? (state.ok ? s.ok : s.bad) : ''}`} role="status" title={state?.text}>
      {state && (state.ok ? <CircleCheck aria-hidden /> : <CircleAlert aria-hidden />)}
      <span className={s.validText}>{state?.text ?? ''}</span>
    </span>
  );
}
