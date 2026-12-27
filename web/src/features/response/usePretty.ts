import { useEffect, useState } from 'react';
import { formatInWorker } from '../../workers/formatClient.ts';
import type { BodyData } from './responseData.ts';

export const PRETTY_GUARD = 8 * 1024 * 1024;

export type PrettyState = { status: 'raw'; text: string } | { status: 'pending'; text: string } | { status: 'done'; text: string } | { status: 'failed'; text: string; note: string };

const done = new WeakMap<BodyData, PrettyState>();

/**
 * Pretty text for JSON/XML/HTML: the raw text is shown at once and replaced by the
 * formatted text when the worker finishes. Other languages are shown as-is.
 */
export function usePretty(d: BodyData, enabled: boolean): PrettyState {
  const text = d.text ?? '';
  const formattable = d.lang === 'json' || d.lang === 'xml' || d.lang === 'html';
  const initial: PrettyState = done.get(d) ?? (formattable && enabled ? { status: 'pending', text } : { status: 'raw', text });
  const [state, setState] = useState<PrettyState>(initial);
  useEffect(() => {
    const cached = done.get(d);
    if (cached) {
      setState(cached);
      return;
    }
    if (!formattable || !enabled) {
      setState({ status: 'raw', text });
      return;
    }
    setState({ status: 'pending', text });
    let alive = true;
    void formatInWorker(text, d.lang as 'json' | 'xml' | 'html').then((r) => {
      const st: PrettyState = r.ok ? { status: 'done', text: r.text } : { status: 'failed', text, note: `Body is not valid ${d.lang?.toUpperCase()} (${r.message}) — shown as plain text.` };
      done.set(d, st);
      if (alive) setState(st);
    });
    return () => {
      alive = false;
    };
  }, [d, enabled, formattable, text]);
  return state;
}
