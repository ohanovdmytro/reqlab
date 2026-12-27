import { ChevronDown } from 'lucide-react';
import { useRef, useState } from 'react';
import { METHODS, isStandardMethod, sanitizeMethod } from '../../lib/request/model.ts';
import { cx } from '../../ui/cx.ts';
import { Menu } from '../../ui/Menu.tsx';
import s from './UrlBar.module.css';

/** Editable method (custom methods allowed) with a menu of standard ones. */
export function MethodPicker({ value, onChange, onDone }: { value: string; onChange: (m: string) => void; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cls = isStandardMethod(value) ? `m-${value}` : 'm-other';
  return (
    <div className={s.method}>
      <input
        ref={input}
        className={cx(s.methodInput, cls)}
        value={value}
        maxLength={24}
        aria-label="HTTP method (type for a custom one)"
        spellCheck={false}
        autoComplete="off"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(sanitizeMethod(e.currentTarget.value))}
        onBlur={() => !value && onChange('GET')}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            onDone();
          }
        }}
      />
      <Menu
        open={open}
        onOpenChange={setOpen}
        trigger={
          <button type="button" className={s.methodCaret} aria-label="Choose method" tabIndex={-1}>
            <ChevronDown aria-hidden />
          </button>
        }
        items={[
          ...METHODS.map((m) => ({
            label: <span className={cx(s.methodItem, `m-${m}`)}>{m}</span>,
            hint: m === value ? '✓' : undefined,
            onSelect: () => {
              setOpen(false);
              onChange(m);
              setTimeout(onDone, 0);
            },
          })),
          { type: 'sep' as const },
          { type: 'note' as const, text: 'Type in the box for a custom method' },
        ]}
      />
    </div>
  );
}
