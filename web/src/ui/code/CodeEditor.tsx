import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, indentUnit } from '@codemirror/language';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder as cmPlaceholder } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import type { VarMap } from '../../lib/vars/vars.ts';
import { cx } from '../cx.ts';
import s from './Code.module.css';
import { languageFor, type CodeLang } from './languages.ts';
import { codeTheme } from './theme.ts';
import { varHighlighter, varsFacet } from './vars.ts';

const langC = new Compartment();
const varsC = new Compartment();
const phC = new Compartment();

/** Editor states per tab+editor, so switching tabs keeps selection and undo history (finding 8). */
const states = new Map<string, EditorState>();
export const dropEditorStates = (prefix: string): void => {
  for (const k of [...states.keys()]) if (k.startsWith(prefix)) states.delete(k);
};

interface Props {
  /** Identity of the document (e.g. `${tabId}:raw`). */
  stateKey: string;
  value: string;
  onChange: (v: string) => void;
  lang: CodeLang;
  vars?: VarMap;
  placeholder?: string;
  label: string;
  className?: string;
}

function baseExtensions(onDoc: Extension): Extension {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    foldGutter({ openText: '▾', closedText: '▸' }),
    history(),
    drawSelection(),
    indentOnInput(),
    indentUnit.of('  '),
    EditorState.tabSize.of(2),
    bracketMatching(),
    closeBrackets(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    search({ top: true }),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, indentWithTab]),
    codeTheme,
    varHighlighter,
    onDoc,
  ];
}

export function CodeEditor({ stateKey, value, onChange, lang, vars = {}, placeholder = '', label, className }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const keyRef = useRef(stateKey);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const syncing = useRef(false);
  /** Last text handed to onChange (or synced in), to skip O(document) comparisons on echo. */
  const emitted = useRef<string | null>(null);
  /**
   * Edits reach the store at most once per frame. Serialising the document and updating the
   * request (dirty check, variable scan, persistence) is O(document); doing it per transaction
   * made multi-transaction inserts (e.g. CDP Input.insertText) quadratic.
   */
  const pending = useRef<number | null>(null);
  const flush = (): void => {
    if (pending.current === null) return;
    cancelAnimationFrame(pending.current);
    pending.current = null;
    const v = view.current;
    if (!v) return;
    const text = v.state.doc.toString();
    emitted.current = text;
    onChangeRef.current(text);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;

  const create = (doc: string): EditorState =>
    EditorState.create({
      doc,
      extensions: [
        baseExtensions(
          EditorView.updateListener.of((u) => {
            if (!u.docChanged || syncing.current || pending.current !== null) return;
            pending.current = requestAnimationFrame(() => {
              pending.current = -1;
              flushRef.current();
            });
          }),
        ),
        // Commit before the next key (⌘Enter / ⌘S see the latest text) and on blur.
        EditorView.domEventHandlers({
          keydown: () => (flushRef.current(), false),
          blur: () => (flushRef.current(), false),
        }),
        langC.of(languageFor(lang)),
        varsC.of(varsFacet.of(vars)),
        phC.of(placeholder ? cmPlaceholder(placeholder) : []),
        EditorView.contentAttributes.of({ 'aria-label': label }),
      ],
    });

  // mount
  useEffect(() => {
    const v = new EditorView({ state: states.get(stateKey) ?? create(value), parent: host.current! });
    view.current = v;
    return () => {
      flushRef.current();
      states.set(keyRef.current, v.state);
      v.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // switch documents (tab change) without remounting
  useEffect(() => {
    const v = view.current;
    if (!v || keyRef.current === stateKey) return;
    flushRef.current();
    states.set(keyRef.current, v.state);
    keyRef.current = stateKey;
    emitted.current = null;
    v.setState(states.get(stateKey) ?? create(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);

  // external value changes (beautify, cURL import, cached state out of date)
  useEffect(() => {
    const v = view.current;
    if (!v || pending.current !== null || value === emitted.current) return;
    const cur = v.state.doc.toString();
    emitted.current = value;
    if (cur === value) return;
    syncing.current = true;
    v.dispatch({ changes: { from: 0, to: cur.length, insert: value } });
    syncing.current = false;
  }, [value, stateKey]);

  useEffect(() => {
    view.current?.dispatch({ effects: [langC.reconfigure(languageFor(lang)), varsC.reconfigure(varsFacet.of(vars)), phC.reconfigure(placeholder ? cmPlaceholder(placeholder) : [])] });
  }, [lang, vars, placeholder, stateKey]);

  return <div ref={host} className={cx(s.editor, className)} />;
}
