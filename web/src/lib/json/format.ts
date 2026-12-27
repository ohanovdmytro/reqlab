import { JsonLexer, JsonSyntaxError, type Tok } from './lexer.ts';

export { JsonSyntaxError };

interface Frame {
  type: '{' | '[';
}

/**
 * Pretty-prints JSON with 2-space indent, keeping every number and string exactly
 * as written (big integers, "1.50", escapes). Throws JsonSyntaxError on invalid input.
 * With allowVars, bare {{variables}} are accepted as values or keys.
 */
export function prettyJson(src: string, allowVars = false): string {
  const lx = new JsonLexer(String(src), allowVars);
  const out: string[] = [];
  const stack: Frame[] = [];
  let line = '';
  const indent = (d: number): string => '  '.repeat(d);
  const newline = (): void => {
    out.push(line);
    line = indent(stack.length);
  };
  const after = (): 'cc' | 'eof' => (stack.length ? 'cc' : 'eof');
  let expect: 'value' | 'key' | 'cc' | 'eof' = 'value';
  let tok: Tok = lx.next();
  for (;;) {
    const t = tok.t;
    if (expect === 'eof') {
      if (t !== 'eof') throw new JsonSyntaxError('Unexpected data after the end of the JSON value', tok.pos);
      break;
    }
    if (t === 'eof') throw new JsonSyntaxError('Unexpected end of input', tok.pos);
    if (expect === 'value') {
      if (t === '{' || t === '[') {
        line += t;
        const closer = t === '{' ? '}' : ']';
        const nx = lx.next();
        if (nx.t === closer) {
          line += closer;
          tok = lx.next();
          expect = after();
          continue;
        }
        stack.push({ type: t });
        newline();
        tok = nx;
        expect = t === '{' ? 'key' : 'value';
        continue;
      }
      if (t === 'str' || t === 'num' || t === 'lit' || t === 'var') {
        line += tok.text;
        tok = lx.next();
        expect = after();
        continue;
      }
      throw new JsonSyntaxError(t === '}' || t === ']' ? `Unexpected '${t}' (trailing comma?)` : 'Expected a value', tok.pos);
    }
    if (expect === 'key') {
      if (t !== 'str' && t !== 'var') {
        throw new JsonSyntaxError(t === '}' ? "Unexpected '}' (trailing comma?)" : 'Expected a property name in double quotes', tok.pos);
      }
      line += tok.text;
      tok = lx.next();
      if (tok.t !== ':') throw new JsonSyntaxError("Expected ':' after property name", tok.pos);
      line += ': ';
      tok = lx.next();
      expect = 'value';
      continue;
    }
    // expect === 'cc'
    const fr = stack[stack.length - 1]!;
    const closer = fr.type === '{' ? '}' : ']';
    if (t === ',') {
      line += ',';
      newline();
      tok = lx.next();
      expect = fr.type === '{' ? 'key' : 'value';
      continue;
    }
    if (t === closer) {
      stack.pop();
      newline();
      line += closer;
      tok = lx.next();
      expect = after();
      continue;
    }
    throw new JsonSyntaxError(`Expected ',' or '${closer}'`, tok.pos);
  }
  out.push(line);
  return out.join('\n');
}

export function posToLineCol(src: string, pos: number): { line: number; col: number } {
  let line = 1;
  let last = -1;
  for (let i = 0; i < pos && i < src.length; i++) {
    if (src.charCodeAt(i) === 10) {
      line++;
      last = i;
    }
  }
  return { line, col: pos - last };
}

export interface JsonProblem {
  message: string;
  line: number;
  col: number;
  pos: number;
}

/** Validates a JSON body that may contain {{vars}}. Null when valid or empty. */
export function validateJsonBody(src: string): JsonProblem | null {
  if (!src.trim()) return null;
  try {
    prettyJson(src, true);
    return null;
  } catch (e) {
    const pos = e instanceof JsonSyntaxError ? e.pos : 0;
    const lc = posToLineCol(src, pos);
    return { message: e instanceof Error ? e.message : String(e), line: lc.line, col: lc.col, pos };
  }
}

/** True when the text is a JSON object (allowing {{vars}}). */
export function isJsonObjectText(src: string): boolean {
  return validateJsonBody(src) === null && /^\s*(\{|\{\{)/.test(src);
}
