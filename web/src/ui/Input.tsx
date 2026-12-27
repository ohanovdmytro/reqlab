import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx.ts';
import s from './Input.module.css';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: 'sm' | 'md';
  mono?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ size = 'md', mono, className, ...rest }, ref) {
  return <input ref={ref} spellCheck={false} autoComplete="off" className={cx(s.input, size === 'sm' && s.sm, mono && s.mono, className)} {...rest} />;
});

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { mono?: boolean }>(function TextArea({ mono, className, ...rest }, ref) {
  return <textarea ref={ref} spellCheck={false} className={cx(s.input, s.textarea, mono && s.mono, className)} {...rest} />;
});
