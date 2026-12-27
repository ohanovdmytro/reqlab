import { SearchCursor } from '@codemirror/search';
import { RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';

/** Toolbar-driven find for the read-only viewer: highlights visible matches, marks the current one. */

export const MATCH_CAP = 10000;

interface SearchSpec {
  q: string;
  cur: { from: number; to: number } | null;
}

const setSearch = StateEffect.define<SearchSpec>();

const field = StateField.define<SearchSpec>({
  create: () => ({ q: '', cur: null }),
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setSearch)) return e.value;
    return v;
  },
});

const mark = Decoration.mark({ class: 'cm-mark' });
const current = Decoration.mark({ class: 'cm-mark-current' });

function build(view: EditorView): DecorationSet {
  const { q, cur } = view.state.field(field);
  const b = new RangeSetBuilder<Decoration>();
  if (!q) return b.finish();
  const needle = q.toLowerCase();
  for (const { from, to } of view.visibleRanges) {
    const start = Math.max(0, from - needle.length);
    const text = view.state.doc.sliceString(start, Math.min(view.state.doc.length, to + needle.length)).toLowerCase();
    let i = text.indexOf(needle);
    while (i >= 0) {
      const a = start + i;
      if (a >= from && a < to) b.add(a, a + needle.length, cur && cur.from === a ? current : mark);
      i = text.indexOf(needle, i + Math.max(1, needle.length));
    }
  }
  return b.finish();
}

const plugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(v: EditorView) {
      this.decorations = build(v);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.startState.field(field) !== u.state.field(field)) this.decorations = build(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);

export const findExtension: Extension = [field, plugin];

/** Start offsets of up to MATCH_CAP case-insensitive matches. */
export function findAll(view: EditorView, q: string): number[] {
  const out: number[] = [];
  if (!q) return out;
  const c = new SearchCursor(view.state.doc, q, 0, view.state.doc.length, (s) => s.toLowerCase());
  while (!c.next().done && out.length < MATCH_CAP) out.push(c.value.from);
  return out;
}

/** Sets the highlighted query and reveals the current match (unfolding is done by CodeMirror's scroll). */
export function showMatch(view: EditorView, q: string, from: number | null): void {
  const cur = from === null ? null : { from, to: from + q.length };
  view.dispatch({
    effects: [setSearch.of({ q, cur }), ...(cur ? [EditorView.scrollIntoView(cur.from, { y: 'center', x: 'center' })] : [])],
    selection: cur ? { anchor: cur.from, head: cur.to } : undefined,
  });
}
