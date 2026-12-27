const ANSI_C: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', a: '\x07', b: '\b', e: '\x1b', f: '\f', v: '\v', '0': '\0' };

/** Splits a POSIX-ish shell command line: quotes, $'…', escapes and line continuations (\, ^, `). */
export function shellSplit(s: string): string[] {
  const out: string[] = [];
  let i = 0;
  let cur: string | null = null;
  const n = s.length;
  const push = (): void => {
    if (cur !== null) {
      out.push(cur);
      cur = null;
    }
  };
  while (i < n) {
    const c = s[i]!;
    if ((c === '\\' || c === '^' || c === '`') && (s[i + 1] === '\n' || (s[i + 1] === '\r' && s[i + 2] === '\n'))) {
      i += s[i + 1] === '\r' ? 3 : 2;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      push();
      i++;
      continue;
    }
    let tok: string = cur ?? '';
    if (c === "'") {
      const j = s.indexOf("'", i + 1);
      if (j < 0) {
        tok += s.slice(i + 1);
        i = n;
      } else {
        tok += s.slice(i + 1, j);
        i = j + 1;
      }
      cur = tok;
      continue;
    }
    if (c === '$' && s[i + 1] === "'") {
      i += 2;
      while (i < n && s[i] !== "'") {
        if (s[i] === '\\' && i + 1 < n) {
          const e = s[i + 1]!;
          if (e === 'x') {
            const hm = s.slice(i + 2, i + 4).match(/^[0-9a-fA-F]{1,2}/);
            if (hm) {
              tok += String.fromCharCode(parseInt(hm[0], 16));
              i += 2 + hm[0].length;
              continue;
            }
          }
          if (e === 'u') {
            const hm = s.slice(i + 2, i + 6).match(/^[0-9a-fA-F]{1,4}/);
            if (hm) {
              tok += String.fromCharCode(parseInt(hm[0], 16));
              i += 2 + hm[0].length;
              continue;
            }
          }
          tok += Object.prototype.hasOwnProperty.call(ANSI_C, e) ? ANSI_C[e] : `\\${e}`;
          i += 2;
        } else tok += s[i++];
      }
      i++;
      cur = tok;
      continue;
    }
    if (c === '"') {
      i++;
      while (i < n && s[i] !== '"') {
        if (s[i] === '\\' && i + 1 < n && '"\\$`\n'.indexOf(s[i + 1]!) >= 0) {
          if (s[i + 1] !== '\n') tok += s[i + 1];
          i += 2;
        } else tok += s[i++];
      }
      i++;
      cur = tok;
      continue;
    }
    if (c === '\\' && i + 1 < n) {
      cur = tok + s[i + 1];
      i += 2;
      continue;
    }
    cur = tok + c;
    i++;
  }
  push();
  return out;
}

/** Single-quotes a string for POSIX shells. */
export const shq = (s: string): string => `'${String(s).replace(/'/g, "'\\''")}'`;
