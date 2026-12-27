import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx.ts';
import s from './Button.module.css';
import { Tooltip } from './Tooltip.tsx';

type Variant = 'secondary' | 'primary' | 'ghost' | 'danger' | 'dangerSolid';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }, ref) {
  return <button ref={ref} type={type} className={cx(s.btn, variant !== 'secondary' && s[variant], size !== 'md' && s[size], className)} {...rest} />;
});

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  shortcut?: string;
  icon: ReactNode;
  size?: Size;
  on?: boolean;
  bordered?: boolean;
  /** Hide the tooltip (e.g. when used as a menu trigger that already says what it does). */
  noTooltip?: boolean;
}

/** Square icon button; its label is both the accessible name and the tooltip. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, shortcut, icon, size = 'md', on, bordered, noTooltip, className, type = 'button', ...rest },
  ref,
) {
  const btn = (
    <button ref={ref} type={type} aria-label={label} className={cx(s.btn, s.icon, size !== 'md' && s[size], on && s.on, bordered && s.bordered, className)} {...rest}>
      {icon}
    </button>
  );
  return noTooltip ? btn : <Tooltip label={label} shortcut={shortcut}>{btn}</Tooltip>;
});
