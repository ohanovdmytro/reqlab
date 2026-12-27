import type { EditorView } from '@codemirror/view';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { MATCH_CAP, findAll, showMatch } from '../../ui/code/search.ts';
import { IconButton } from '../../ui/Button.tsx';
import { cx } from '../../ui/cx.ts';
import { MOD } from '../../ui/Kbd.tsx';
import s from './ResponseBody.module.css';

export interface FindHandle {
  focus: () => void;
}

interface Props {
  view: EditorView | null;
  /** Narrow toolbar: show a search icon; the box opens over the toolbar's right side. */
  compact: boolean;
}

/** Find in body with a fixed-width counter (finding 14). */
export const FindBox = forwardRef<FindHandle, Props>(function FindBox({ view, compact }, ref) {
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [matches, setMatches] = useState<number[]>([]);
  const [cur, setCur] = useState(-1);
  const shown = !compact || open || !!q;
  useImperativeHandle(ref, () => ({ focus: () => (shown ? input.current?.select() : setOpen(true)) }), [shown]);
  useEffect(() => {
    if (compact && open) input.current?.focus();
  }, [compact, open]);

  useEffect(() => {
    if (!view) return;
    const t = setTimeout(() => {
      const m = findAll(view, q);
      setMatches(m);
      const c = m.length ? 0 : -1;
      setCur(c);
      showMatch(view, q, c >= 0 ? m[c]! : null);
    }, 160);
    return () => clearTimeout(t);
  }, [q, view]);

  const step = (dir: number): void => {
    if (!view || !matches.length) return;
    const c = (cur + dir + matches.length) % matches.length;
    setCur(c);
    showMatch(view, q, matches[c]!);
  };
  if (!shown) return <IconButton size="sm" label="Find in body" shortcut={`${MOD} F`} icon={<Search />} onClick={() => setOpen(true)} />;
  const count = !q ? '' : matches.length ? `${cur + 1}/${matches.length >= MATCH_CAP ? `${MATCH_CAP}+` : matches.length}` : '0/0';
  return (
    <div
      className={cx(s.find, compact && s.findFloat)}
      onBlur={(e) => {
        if (compact && !q && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <Search className={s.findIcon} aria-hidden />
      <input
        ref={input}
        className={s.findInput}
        placeholder="Find in body"
        aria-label="Find in response body"
        spellCheck={false}
        value={q}
        onChange={(e) => setQ(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            step(e.shiftKey ? -1 : 1);
          } else if (e.key === 'Escape' && (q || (compact && open))) {
            e.preventDefault();
            e.stopPropagation();
            if (q) setQ('');
            else setOpen(false);
          }
        }}
      />
      <span className={s.findCount} aria-live="polite">{count}</span>
      <IconButton size="sm" label="Previous match" shortcut="⇧ Enter" icon={<ChevronUp />} onClick={() => step(-1)} disabled={!matches.length} />
      <IconButton size="sm" label="Next match" shortcut="Enter" icon={<ChevronDown />} onClick={() => step(1)} disabled={!matches.length} />
    </div>
  );
});
