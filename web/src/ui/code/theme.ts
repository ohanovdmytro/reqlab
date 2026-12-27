import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import type { Extension } from '@codemirror/state';

/** One theme for both colour schemes: every colour is a CSS token. */
const base = EditorView.theme({
  '&': { color: 'var(--text)', backgroundColor: 'var(--surface)', height: '100%', fontSize: 'var(--fs-code)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: 'var(--lh-code)', overflow: 'auto' },
  '.cm-content': { padding: '6px 0', caretColor: 'var(--text)' },
  '.cm-line': { padding: '0 12px 0 8px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--text)', borderLeftWidth: '1.5px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--selection) !important' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-activeLine': { backgroundColor: 'var(--hover)' },
  '.cm-gutters': { backgroundColor: 'var(--sunken)', color: 'var(--text-3)', borderRight: '1px solid var(--border)', fontSize: '12px' },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '3ch', padding: '0 6px 0 10px' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--text-2)' },
  '.cm-foldGutter .cm-gutterElement': { padding: '0 4px', cursor: 'pointer', color: 'var(--text-3)' },
  '.cm-foldGutter .cm-gutterElement:hover': { color: 'var(--text)' },
  '.cm-foldPlaceholder': { backgroundColor: 'var(--sunken)', border: '1px solid var(--border)', color: 'var(--text-2)', borderRadius: '4px', padding: '0 4px', margin: '0 2px' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--accent-subtle)', outline: '1px solid var(--accent)', color: 'inherit' },
  '.cm-nonmatchingBracket': { color: 'var(--danger)' },
  '.cm-placeholder': { color: 'var(--text-3)' },
  '.cm-tooltip': { backgroundColor: 'var(--elevated)', border: '1px solid var(--border)', borderRadius: '8px', boxShadow: 'var(--shadow-pop)' },
  '.cm-searchMatch': { backgroundColor: 'var(--mark)', borderRadius: '2px' },
  '.cm-searchMatch-selected, .cm-mark-current': { backgroundColor: 'var(--mark-current)', outline: '1px solid var(--mark-current-outline)', color: '#15201a' },
  '.cm-mark': { backgroundColor: 'var(--mark)', borderRadius: '2px' },
  '.cm-panels': { backgroundColor: 'var(--surface)', color: 'var(--text)', borderTop: '1px solid var(--border)' },
  '.cm-var-ok': { color: 'var(--syn-var)', backgroundColor: 'var(--syn-var-bg)', borderRadius: '3px' },
  '.cm-var-missing': { color: 'var(--danger)', textDecoration: 'underline wavy var(--danger)', textDecorationThickness: '1px', textUnderlineOffset: '3px' },
});

const highlight = HighlightStyle.define([
  { tag: [t.propertyName, t.definition(t.propertyName)], color: 'var(--syn-key)' },
  { tag: [t.string, t.special(t.string), t.attributeValue], color: 'var(--syn-string)' },
  { tag: [t.number, t.integer, t.float], color: 'var(--syn-number)' },
  { tag: [t.bool], color: 'var(--syn-bool)' },
  { tag: [t.null, t.atom], color: 'var(--syn-null)' },
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.processingInstruction, t.documentMeta], color: 'var(--syn-keyword)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syn-comment)', fontStyle: 'italic' },
  { tag: [t.tagName, t.typeName, t.className], color: 'var(--syn-tag)' },
  { tag: [t.attributeName], color: 'var(--syn-attr)' },
  { tag: [t.variableName, t.special(t.variableName)], color: 'var(--text)' },
  { tag: [t.function(t.variableName)], color: 'var(--syn-tag)' },
  { tag: [t.punctuation, t.separator, t.bracket, t.angleBracket, t.squareBracket, t.brace], color: 'var(--syn-punct)' },
  { tag: [t.invalid], color: 'var(--danger)' },
  { tag: [t.unit, t.color], color: 'var(--syn-number)' },
]);

export const codeTheme: Extension = [base, syntaxHighlighting(highlight)];
