/** Re-indents XML / HTML. Tolerant of malformed input; never throws. */

const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const RAWTEXT = new Set(['script', 'style', 'textarea', 'title']);

type MTok =
  | { t: 'open'; text: string; name: string; self: boolean }
  | { t: 'close'; text: string; name: string }
  | { t: 'text' | 'comment' | 'cdata' | 'decl'; text: string }
  | { t: 'raw'; text: string; name: string };

function tokenize(s: string, isHtml: boolean): MTok[] {
  const n = s.length;
  const toks: MTok[] = [];
  let i = 0;
  while (i < n) {
    if (s[i] === '<') {
      let j: number;
      if (s.startsWith('<!--', i)) {
        j = s.indexOf('-->', i + 4);
        j = j < 0 ? n : j + 3;
        toks.push({ t: 'comment', text: s.slice(i, j) });
        i = j;
        continue;
      }
      if (s.startsWith('<![CDATA[', i)) {
        j = s.indexOf(']]>', i);
        j = j < 0 ? n : j + 3;
        toks.push({ t: 'cdata', text: s.slice(i, j) });
        i = j;
        continue;
      }
      if (s[i + 1] === '!' || s[i + 1] === '?') {
        j = s.indexOf('>', i);
        j = j < 0 ? n : j + 1;
        toks.push({ t: 'decl', text: s.slice(i, j) });
        i = j;
        continue;
      }
      if (s[i + 1] === '/') {
        j = s.indexOf('>', i);
        j = j < 0 ? n : j + 1;
        const text = s.slice(i, j);
        const nm = text.match(/^<\/\s*([^\s>]*)/)?.[1] ?? '';
        toks.push({ t: 'close', text, name: isHtml ? nm.toLowerCase() : nm });
        i = j;
        continue;
      }
      if (/[A-Za-z_:]/.test(s[i + 1] ?? '')) {
        j = i + 1;
        let q: string | null = null;
        while (j < n) {
          const c = s[j];
          if (q) {
            if (c === q) q = null;
          } else if (c === '"' || c === "'") q = c;
          else if (c === '>') break;
          j++;
        }
        j = Math.min(n, j + 1);
        const text = s.slice(i, j);
        let nm = text.match(/^<([^\s/>]+)/)?.[1] ?? '';
        if (isHtml) nm = nm.toLowerCase();
        const self = /\/\s*>$/.test(text);
        toks.push({ t: 'open', text, name: nm, self });
        i = j;
        if (isHtml && !self && RAWTEXT.has(nm)) {
          const re = new RegExp(`<\\/${nm}\\s*>`, 'ig');
          re.lastIndex = i;
          const m = re.exec(s);
          const end = m ? m.index : n;
          if (end > i) toks.push({ t: 'raw', text: s.slice(i, end), name: nm });
          i = end;
        }
        continue;
      }
    }
    let j = s.indexOf('<', i + 1);
    if (j < 0) j = n;
    toks.push({ t: 'text', text: s.slice(i, j) });
    i = j;
  }
  return toks;
}

const flat = (t: string): string => t.replace(/\s*\r?\n\s*/g, ' ');

export function prettyMarkup(src: string, isHtml: boolean): string {
  const toks = tokenize(String(src), isHtml);
  const lines: string[] = [];
  const stack: string[] = [];
  const push = (d: number, text: string): void => {
    lines.push('  '.repeat(d) + text);
  };
  for (let k = 0; k < toks.length; k++) {
    const tk = toks[k]!;
    const d = stack.length;
    if (tk.t === 'open') {
      if (tk.self || (isHtml && VOID.has(tk.name))) {
        push(d, flat(tk.text));
        continue;
      }
      const a = toks[k + 1];
      const b = toks[k + 2];
      if (a && a.t === 'close' && a.name === tk.name) {
        push(d, flat(tk.text) + flat(a.text));
        k += 1;
        continue;
      }
      if (a && (a.t === 'text' || (a.t === 'raw' && tk.name !== 'script' && tk.name !== 'style')) && b && b.t === 'close' && b.name === tk.name) {
        const tt = a.text.trim();
        if (tt.length <= 120 && tt.indexOf('\n') < 0) {
          push(d, flat(tk.text) + tt + flat(b.text));
          k += 2;
          continue;
        }
      }
      push(d, flat(tk.text));
      stack.push(tk.name);
    } else if (tk.t === 'close') {
      const idx = stack.lastIndexOf(tk.name);
      if (idx >= 0) stack.length = idx;
      push(stack.length, flat(tk.text));
    } else if (tk.t === 'text') {
      for (const ln of tk.text.trim().split(/\r?\n/)) {
        const x = ln.trim();
        if (x) push(d, x);
      }
    } else if (tk.t === 'raw') {
      const rawLines = tk.text.replace(/^\s*\n/, '').replace(/\s+$/, '').split(/\r?\n/);
      let min = Infinity;
      for (const l of rawLines) if (l.trim()) min = Math.min(min, l.match(/^[ \t]*/)?.[0].length ?? 0);
      if (min === Infinity) min = 0;
      for (const l of rawLines) push(d, l.slice(min));
    } else {
      const ls = tk.text.split(/\r?\n/);
      ls.forEach((l, q) => {
        const x = q === 0 ? l.trim() : l.replace(/\s+$/, '');
        if (x || q === 0) push(d, x);
      });
    }
  }
  return lines.join('\n');
}
