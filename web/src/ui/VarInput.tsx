import { forwardRef, type InputHTMLAttributes } from 'react';
import { describeVars, findVars, varState, type VarMap } from '../lib/vars/vars.ts';
import { cx } from './cx.ts';
import s from './VarInput.module.css';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  value: string;
  vars?: VarMap;
  secrets?: Set<string>;
}

/** Input that colours text containing {{variables}} and explains them in a tooltip. */
export const VarInput = forwardRef<HTMLInputElement, Props>(function VarInput({ value, vars, secrets, className, title, ...rest }, ref) {
  const found = vars ? findVars(value) : [];
  const missing = vars ? found.some((v) => varState(v.name, vars) === 'missing') : false;
  return (
    <input
      ref={ref}
      value={value}
      spellCheck={false}
      autoComplete="off"
      title={found.length && vars ? describeVars(value, vars, secrets) : title}
      aria-invalid={missing || undefined}
      className={cx(className, found.length > 0 && s.hasVar, missing && s.missing)}
      {...rest}
    />
  );
});
