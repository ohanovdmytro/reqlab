import * as RS from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from './cx.ts';
import s from './Select.module.css';

export interface SelectOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Separator before this option. */
  sepBefore?: boolean;
}

interface Props<T extends string> {
  value: T;
  onChange: (v: T) => void;
  options: SelectOption<T>[];
  label: string;
  size?: 'sm' | 'md';
  variant?: 'default' | 'ghost';
  className?: string;
  id?: string;
}

/** Custom-styled listbox (no native chevrons; finding 16). */
export function Select<T extends string>({ value, onChange, options, label, size = 'md', variant = 'default', className, id }: Props<T>) {
  return (
    <RS.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <RS.Trigger id={id} aria-label={label} className={cx(s.trigger, size === 'sm' && s.sm, variant === 'ghost' && s.ghost, className)}>
        <span className={s.value}>
          <RS.Value />
        </span>
        <RS.Icon asChild>
          <ChevronDown className={s.chev} aria-hidden />
        </RS.Icon>
      </RS.Trigger>
      <RS.Portal>
        <RS.Content className={s.content} position="popper" sideOffset={4} collisionPadding={8}>
          <RS.Viewport className={s.viewport}>
            {options.map((o) => (
              <div key={o.value}>
                {o.sepBefore && <RS.Separator className={s.sep} />}
                <RS.Item value={o.value} className={s.item}>
                  <RS.ItemIndicator>
                    <Check className={s.check} aria-hidden />
                  </RS.ItemIndicator>
                  <RS.ItemText>{o.label}</RS.ItemText>
                </RS.Item>
              </div>
            ))}
          </RS.Viewport>
        </RS.Content>
      </RS.Portal>
    </RS.Root>
  );
}
