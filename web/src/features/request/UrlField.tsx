import { useEffect, useLayoutEffect, useRef, type ClipboardEvent, type ReactNode } from 'react';
import { findVars, varState, type VarMap } from '../../lib/vars/vars.ts';
import s from './UrlBar.module.css';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
  onPasteCurl: (text: string) => boolean;
  vars: VarMap;
  invalid: boolean;
  focusSignal: number;
  describedBy?: string;
}

/** Highlighted copy of the URL drawn under a transparent input ({{vars}}, faint query). */
function mirror(v: string, vars: VarMap): ReactNode[] {
  const out: ReactNode[] = [];
  const qi = v.indexOf('?');
  const push = (text: string, from: number): void => {
    if (!text) return;
    const inQuery = qi >= 0 && from >= qi;
    out.push(<span key={`${from}`} className={inQuery ? s.query : undefined}>{text}</span>);
  };
  let pos = 0;
  for (const m of findVars(v)) {
    if (qi > pos && qi < m.from) {
      push(v.slice(pos, qi), pos);
      pos = qi;
    }
    push(v.slice(pos, m.from), pos);
    out.push(
      <span key={`v${m.from}`} className={varState(m.name, vars) === 'missing' ? 'var-missing' : 'var-ok'}>
        {v.slice(m.from, m.to)}
      </span>,
    );
    pos = m.to;
  }
  if (qi > pos) {
    push(v.slice(pos, qi), pos);
    pos = qi;
  }
  push(v.slice(pos), pos);
  return out;
}

export function UrlField({ value, onChange, onEnter, onPasteCurl, vars, invalid, focusSignal, describedBy }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const sync = (): void => {
    if (shadow.current && input.current) shadow.current.scrollLeft = input.current.scrollLeft;
  };
  useLayoutEffect(sync, [value]);
  useEffect(() => {
    if (focusSignal) input.current?.focus();
  }, [focusSignal]);
  const onPaste = (e: ClipboardEvent<HTMLInputElement>): void => {
    const text = e.clipboardData.getData('text');
    if (onPasteCurl(text)) e.preventDefault();
  };
  return (
    <div className={s.urlWrap}>
      <div ref={shadow} className={s.mirror} aria-hidden>
        {mirror(value, vars)}
      </div>
      <input
        ref={input}
        className={s.urlInput}
        value={value}
        placeholder="Enter a URL, or paste a cURL command"
        aria-label="Request URL"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.currentTarget.value);
          requestAnimationFrame(sync);
        }}
        onScroll={sync}
        onSelect={sync}
        onKeyUp={sync}
        onPaste={onPaste}
        onKeyDown={(e) => {
          requestAnimationFrame(sync);
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            onEnter();
          }
        }}
      />
    </div>
  );
}
