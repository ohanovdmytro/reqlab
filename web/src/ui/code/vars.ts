import { Facet, RangeSetBuilder, type Extension } from '@codemirror/state';
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view';
import { VAR_RE_SRC, varState, type VarMap } from '../../lib/vars/vars.ts';

/** The variables {{names}} resolve against. Reconfigure via a Compartment. */
export const varsFacet = Facet.define<VarMap, VarMap>({ combine: (v) => v[v.length - 1] ?? {} });

const ok = Decoration.mark({ class: 'cm-var-ok' });
const missing = Decoration.mark({ class: 'cm-var-missing', attributes: { title: 'Unresolved variable' } });

function build(view: EditorView): DecorationSet {
  const vars = view.state.facet(varsFacet);
  const b = new RangeSetBuilder<Decoration>();
  const re = new RegExp(VAR_RE_SRC, 'g');
  for (const { from, to } of view.visibleRanges) {
    const text = view.state.doc.sliceString(from, to);
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const name = m[1] ?? '';
      b.add(from + m.index, from + m.index + m[0].length, varState(name, vars) === 'missing' ? missing : ok);
    }
  }
  return b.finish();
}

/** Highlights {{variables}} in the visible ranges (incremental, viewport-only). */
export const varHighlighter: Extension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.startState.facet(varsFacet) !== u.state.facet(varsFacet)) this.decorations = build(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);
