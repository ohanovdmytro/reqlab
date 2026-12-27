import { JsonSyntaxError, posToLineCol, prettyJson } from '../lib/json/format.ts';
import { prettyMarkup } from '../lib/format/markup.ts';

export interface FormatRequest {
  id: number;
  text: string;
  lang: 'json' | 'xml' | 'html';
}

export type FormatResponse = { id: number; ok: true; text: string } | { id: number; ok: false; message: string };

/** Pure: pretty-prints a response body (runs inside the worker). */
export function formatBody({ id, text, lang }: FormatRequest): FormatResponse {
  try {
    if (lang === 'json') return { id, ok: true, text: prettyJson(text) };
    return { id, ok: true, text: prettyMarkup(text, lang === 'html') };
  } catch (e) {
    if (e instanceof JsonSyntaxError) {
      const lc = posToLineCol(text, e.pos);
      return { id, ok: false, message: `${e.message} at line ${lc.line}, col ${lc.col}` };
    }
    return { id, ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
