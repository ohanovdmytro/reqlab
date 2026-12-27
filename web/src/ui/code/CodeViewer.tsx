import { foldGutter, foldKeymap } from '@codemirror/language';
import { foldingWithCounts } from './foldSummary.ts';
import { Compartment, EditorState, type StateEffect } from '@codemirror/state';
import { EditorView, drawSelection, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap } from '@codemirror/commands';
import { useEffect, useRef } from 'react';
import s from './Code.module.css';
import { languageFor, type CodeLang } from './languages.ts';
import { findExtension } from './search.ts';
import { codeTheme } from './theme.ts';

const wrapC = new Compartment();

interface Cached {
  state: EditorState;
  /** CodeMirror's own scroll snapshot (anchored to a document position, so it survives re-measuring). */
  scroll: StateEffect<unknown>;
}

/** Viewer states (folds, selection) + scroll per tab/view, kept across tab switches (finding 8). */
const cache = new Map<string, Cached>();
export const dropViewerStates = (prefix: string): void => {
  for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k);
};

interface Props {
  /** Identity of this document view, e.g. `${tabId}:${responseAt}:pretty`. */
  stateKey: string;
  text: string;
  lang: CodeLang;
  wrap: boolean;
  label: string;
  onView?: (v: EditorView | null) => void;
  onFind?: () => void;
}

/** Read-only, virtualised code viewer with folding and line numbers. */
export function CodeViewer({ stateKey, text, lang, wrap, label, onView, onFind }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onFindRef = useRef(onFind);
  onFindRef.current = onFind;

  useEffect(() => {
    const cached = cache.get(stateKey);
    const state =
      cached && cached.state.doc.length === text.length
        ? cached.state
        : EditorState.create({
            doc: text,
            extensions: [
              EditorState.readOnly.of(true),
              EditorView.editable.of(false),
              EditorView.contentAttributes.of({ 'aria-label': label, tabindex: '0', 'aria-readonly': 'true' }),
              lineNumbers(),
              foldingWithCounts,
              foldGutter({ openText: '▾', closedText: '▸' }),
              drawSelection(),
              languageFor(lang),
              codeTheme,
              findExtension,
              wrapC.of(wrap ? EditorView.lineWrapping : []),
              keymap.of([{ key: 'Mod-f', run: () => (onFindRef.current?.(), true) }, ...foldKeymap, ...defaultKeymap]),
            ],
          });
    const v = new EditorView({ state, parent: host.current! });
    viewRef.current = v;
    const restored = cached && state === cached.state ? cached : null;
    // Scroll position is captured while scrolling: on unmount the DOM is already detached (scrollTop reads 0).
    let snapshot = restored?.scroll ?? v.scrollSnapshot();
    let pending = 0;
    const onScroll = (): void => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        snapshot = v.scrollSnapshot();
      });
    };
    const raf = requestAnimationFrame(() => {
      if (restored) v.dispatch({ effects: restored.scroll });
      v.scrollDOM.addEventListener('scroll', onScroll, { passive: true });
    });
    onView?.(v);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(pending);
      v.scrollDOM.removeEventListener('scroll', onScroll);
      cache.set(stateKey, { state: v.state, scroll: snapshot });
      onView?.(null);
      v.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey, text, lang]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    const has = wrapC.get(v.state) === EditorView.lineWrapping;
    if (has !== wrap) v.dispatch({ effects: wrapC.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [wrap, stateKey, text]);

  return <div ref={host} className={s.viewer} />;
}
