import { codeFolding, syntaxTree } from '@codemirror/language';
import type { EditorState, Extension } from '@codemirror/state';

const VALUE_NODES = new Set(['Property', 'Object', 'Array', 'String', 'Number', 'True', 'False', 'Null']);

/** Number of entries inside a folded JSON object/array, or null for other languages. */
function countEntries(state: EditorState, from: number): { n: number; kind: 'keys' | 'items' } | null {
  const node = syntaxTree(state).resolveInner(from, -1);
  const container = node.name === 'Object' || node.name === 'Array' ? node : node.parent;
  if (!container || (container.name !== 'Object' && container.name !== 'Array')) return null;
  let n = 0;
  for (let c = container.firstChild; c; c = c.nextSibling) if (VALUE_NODES.has(c.name)) n++;
  return { n, kind: container.name === 'Object' ? 'keys' : 'items' };
}

/** Folding whose placeholder shows "… 12 items" for JSON (legacy behaviour). */
export const foldingWithCounts: Extension = codeFolding({
  preparePlaceholder: (state, range) => countEntries(state, range.from),
  placeholderDOM: (_view, onclick, prepared: { n: number; kind: string } | null) => {
    const el = document.createElement('span');
    el.className = 'cm-foldPlaceholder';
    el.setAttribute('aria-label', 'folded code (click to unfold)');
    el.title = 'Unfold';
    el.textContent = prepared ? `… ${prepared.n} ${prepared.n === 1 ? prepared.kind.slice(0, -1) : prepared.kind}` : '…';
    el.onclick = onclick;
    return el;
  },
});
