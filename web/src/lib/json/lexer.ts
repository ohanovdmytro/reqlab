/** Tolerant-free JSON lexer that keeps numbers and strings exactly as written. */

export type TokType = 'eof' | '{' | '}' | '[' | ']' | ':' | ',' | 'str' | 'num' | 'lit' | 'var';

export interface Tok {
  t: TokType;
  text: string;
  pos: number;
}

export class JsonSyntaxError extends Error {
  readonly pos: number;
  constructor(message: string, pos: number) {
    super(message);
    this.name = 'JsonSyntaxError';
    this.pos = pos;
  }
}

const NUM_RE = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const STR_STOP = /["\\\u0000-\u001f]/g;
const HEX4 = /^[0-9a-fA-F]{4}$/;

export class JsonLexer {
  private i = 0;
  private readonly n: number;
  private readonly s: string;
  private readonly allowVars: boolean;

  constructor(src: string, allowVars = false) {
    this.s = src;
    this.n = src.length;
    this.allowVars = allowVars;
  }

  private fail(msg: string, pos: number): never {
    throw new JsonSyntaxError(msg, pos);
  }

  private tryVar(i: number): Tok | null {
    const s = this.s;
    if (!this.allowVars || s[i] !== '{' || s[i + 1] !== '{') return null;
    const j = s.indexOf('}}', i + 2);
    if (j > 0 && s.slice(i + 2, j).indexOf('\n') < 0) {
      this.i = j + 2;
      return { t: 'var', text: s.slice(i, j + 2), pos: i };
    }
    return null;
  }

  next(): Tok {
    const s = this.s;
    const n = this.n;
    let i = this.i;
    if (i === 0 && s.charCodeAt(0) === 0xfeff) i = 1;
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) i++;
      else break;
    }
    this.i = i;
    if (i >= n) return { t: 'eof', text: '', pos: i };
    const c = s[i]!;
    const v = this.tryVar(i);
    if (v) return v;
    if (c === '{' || c === '}' || c === '[' || c === ']' || c === ':' || c === ',') {
      this.i = i + 1;
      return { t: c, text: c, pos: i };
    }
    if (c === '"') {
      let j = i + 1;
      for (;;) {
        STR_STOP.lastIndex = j;
        const m = STR_STOP.exec(s);
        if (!m) this.fail('Unterminated string', i);
        j = m.index;
        const ch = s[j];
        if (ch === '"') break;
        if (ch === '\\') {
          const e = s[j + 1];
          if (e === 'u') {
            if (!HEX4.test(s.substr(j + 2, 4))) this.fail('Invalid \\u escape', j);
            j += 6;
          } else if (e !== undefined && '"\\/bfnrt'.indexOf(e) >= 0) j += 2;
          else this.fail('Invalid escape sequence', j);
          continue;
        }
        this.fail('Control character in string', j);
      }
      this.i = j + 1;
      return { t: 'str', text: s.slice(i, j + 1), pos: i };
    }
    if (c === '-' || (c >= '0' && c <= '9')) {
      NUM_RE.lastIndex = i;
      const m = NUM_RE.exec(s);
      if (!m || m[0] === '-') this.fail('Invalid number', i);
      const end = i + m[0].length;
      if (end < n && /[0-9A-Za-z_.]/.test(s[end]!)) this.fail('Invalid number', i);
      this.i = end;
      return { t: 'num', text: m[0], pos: i };
    }
    for (const lit of ['true', 'false', 'null']) {
      if (s.startsWith(lit, i)) {
        this.i = i + lit.length;
        return { t: 'lit', text: lit, pos: i };
      }
    }
    this.fail(`Unexpected character ${JSON.stringify(c)}`, i);
  }
}
