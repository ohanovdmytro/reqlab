import { Lock, LockOpen, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { VarMap } from '../lib/vars/vars.ts';
import { IconButton } from './Button.tsx';
import { Checkbox } from './Checkbox.tsx';
import { cx } from './cx.ts';
import s from './KVTable.module.css';
import { VarInput } from './VarInput.tsx';

export interface KVLike {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  description?: string;
  secret?: boolean;
}

type Field = 'key' | 'value' | 'description';

interface Props<T extends KVLike> {
  rows: T[];
  onChange: (rows: T[]) => void;
  makeRow: (patch: Partial<KVLike>) => T;
  label: string;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  keyListId?: string;
  valueListFor?: (key: string) => string | undefined;
  description?: boolean;
  vars?: VarMap;
  secrets?: Set<string>;
  /** Environment editor: lock toggle + masked values. */
  secretColumn?: boolean;
  /** Optional column after the key (form-data type). */
  extra?: { header: string; width: number; render: (row: T, set: (p: Partial<T>) => void) => ReactNode };
  /** Custom value cell (form-data file picker); return null for the default input. */
  renderValue?: (row: T, set: (p: Partial<T>) => void) => ReactNode | null;
}

/** Editable key/value table with a trailing "ghost" row that turns into a new row on input. */
export function KVTable<T extends KVLike>(p: Props<T>) {
  const { rows, onChange } = p;
  const refs = useRef(new Map<string, HTMLInputElement>());
  const [pendingFocus, setPendingFocus] = useState<{ id: string; field: Field; caret: number } | null>(null);

  useLayoutEffect(() => {
    if (!pendingFocus) return;
    const el = refs.current.get(`${pendingFocus.id}:${pendingFocus.field}`);
    if (el) {
      el.focus();
      el.setSelectionRange(pendingFocus.caret, pendingFocus.caret);
    }
    setPendingFocus(null);
  }, [pendingFocus]);

  const set = (id: string, patch: Partial<T>): void => onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const remove = (id: string): void => onChange(rows.filter((r) => r.id !== id));
  const addFrom = (field: Field, text: string, caret: number): void => {
    const row = p.makeRow({ [field]: text });
    onChange([...rows, row]);
    setPendingFocus({ id: row.id, field, caret });
  };
  const bind = (id: string, field: Field) => (el: HTMLInputElement | null) => {
    if (el) refs.current.set(`${id}:${field}`, el);
    else refs.current.delete(`${id}:${field}`);
  };
  const onEnter = (idx: number, field: Field) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const next = rows[idx + 1];
    refs.current.get(next ? `${next.id}:${field}` : `ghost:${field}`)?.focus();
  };

  const cols = 4 + (p.description ? 1 : 0) + (p.extra ? 1 : 0) + (p.secretColumn ? 1 : 0);
  const input = (row: T | null, idx: number, field: Field, placeholder: string) => {
    const ghost = row === null;
    const id = row?.id ?? 'ghost';
    const value = row ? (row[field] ?? '') : '';
    const masked = field === 'value' && row?.secret;
    const common = {
      ref: bind(id, field),
      className: cx(s.cell, field === 'description' && s.desc),
      placeholder,
      'aria-label': `${placeholder}${ghost ? ' (new row)' : ` row ${idx + 1}`}`,
      onKeyDown: onEnter(idx, field),
    };
    if (ghost) {
      return <input {...common} value="" spellCheck={false} autoComplete="off" list={field === 'key' ? p.keyListId : undefined} onChange={(e) => addFrom(field, e.currentTarget.value, e.currentTarget.selectionStart ?? 0)} />;
    }
    return (
      <VarInput
        {...common}
        type={masked ? 'password' : 'text'}
        value={value}
        vars={field === 'description' ? undefined : p.vars}
        secrets={p.secrets}
        list={field === 'key' ? p.keyListId : field === 'value' ? p.valueListFor?.(row.key) : undefined}
        onChange={(e) => set(row.id, { [field]: e.currentTarget.value } as Partial<T>)}
      />
    );
  };

  return (
    <div className={s.wrap}>
      <table className={s.table} aria-label={p.label}>
        <colgroup>
          <col style={{ width: 36 }} />
          <col style={{ width: p.description ? '28%' : '36%' }} />
          {p.extra && <col style={{ width: p.extra.width }} />}
          <col />
          {p.description && <col style={{ width: '26%' }} />}
          {p.secretColumn && <col style={{ width: 32 }} />}
          <col style={{ width: 32 }} />
        </colgroup>
        <thead>
          <tr>
            <th className={s.th} aria-label="Enabled" />
            <th className={s.th}>{p.keyPlaceholder ?? 'Key'}</th>
            {p.extra && <th className={s.th}>{p.extra.header}</th>}
            <th className={s.th}>{p.valuePlaceholder ?? 'Value'}</th>
            {p.description && <th className={s.th}>Description</th>}
            {p.secretColumn && <th className={s.th} aria-label="Secret" />}
            <th className={s.th} aria-label="Remove" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={row.id} className={cx(s.row, !row.enabled && s.off)}>
              <td className={cx(s.td, s.chk)}>
                <Checkbox checked={row.enabled} onChange={(v) => set(row.id, { enabled: v } as Partial<T>)} ariaLabel={`Enable row ${idx + 1}`} />
              </td>
              <td className={s.td}>{input(row, idx, 'key', p.keyPlaceholder ?? 'Key')}</td>
              {p.extra && <td className={s.td}>{p.extra.render(row, (patch) => set(row.id, patch))}</td>}
              <td className={s.td}>{p.renderValue?.(row, (patch) => set(row.id, patch)) ?? input(row, idx, 'value', p.valuePlaceholder ?? 'Value')}</td>
              {p.description && <td className={s.td}>{input(row, idx, 'description', 'Description')}</td>}
              {p.secretColumn && (
                <td className={cx(s.td, s.iconCell)}>
                  <IconButton
                    size="sm"
                    label={row.secret ? 'Secret: value hidden (click to show)' : 'Mark as secret (hide value)'}
                    icon={row.secret ? <Lock /> : <LockOpen />}
                    on={!!row.secret}
                    onClick={() => set(row.id, { secret: !row.secret } as Partial<T>)}
                  />
                </td>
              )}
              <td className={cx(s.td, s.del)}>
                <IconButton size="sm" className={s.delBtn} label="Remove row" icon={<Trash2 />} onClick={() => remove(row.id)} />
              </td>
            </tr>
          ))}
          <tr className={cx(s.row, s.ghost)}>
            <td className={cx(s.td, s.chk)} />
            <td className={s.td}>{input(null, rows.length, 'key', p.keyPlaceholder ?? 'Key')}</td>
            {p.extra && <td className={s.td} />}
            <td className={s.td}>{input(null, rows.length, 'value', p.valuePlaceholder ?? 'Value')}</td>
            {p.description && <td className={s.td}>{input(null, rows.length, 'description', 'Description')}</td>}
            {Array.from({ length: cols - 3 - (p.description ? 1 : 0) - (p.extra ? 1 : 0) }, (_, i) => (
              <td key={i} className={s.td} />
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
