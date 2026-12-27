import type { FormDataField, KV, RawLanguage, RequestDoc } from '../../../../shared/types.ts';
import { uid } from '../ids.ts';
import { prettyJson } from '../json/format.ts';
import { blankRequest, RAW_TYPES } from '../request/model.ts';
import { appendQuery, splitUrl, parseQuery } from '../url/url.ts';
import { shellSplit } from './shell.ts';

export interface CurlImport {
  request: RequestDoc;
  warnings: string[];
}

type Code = 'X' | 'H' | 'd' | 'draw' | 'dbin' | 'due' | 'json' | 'F' | 'Fs' | 'u' | 'b' | 'url' | 'A' | 'e' | 'm' | 'T' | 'bearer' | 'L' | 'k' | 'G' | 'I' | '_';

const LONG: Record<string, Code> = {
  '--request': 'X', '--header': 'H', '--data': 'd', '--data-ascii': 'd', '--data-raw': 'draw', '--data-binary': 'dbin',
  '--data-urlencode': 'due', '--json': 'json', '--form': 'F', '--form-string': 'Fs', '--user': 'u', '--cookie': 'b', '--url': 'url',
  '--user-agent': 'A', '--referer': 'e', '--max-time': 'm', '--upload-file': 'T', '--oauth2-bearer': 'bearer',
  '--connect-timeout': '_', '--output': '_', '--proxy': '_', '--cookie-jar': '_', '--write-out': '_', '--cacert': '_', '--cert': '_',
  '--key': '_', '--retry': '_', '--resolve': '_', '--connect-to': '_', '--limit-rate': '_', '--interface': '_', '--proxy-user': '_',
  '--range': '_', '--dump-header': '_', '--trace': '_', '--trace-ascii': '_', '--config': '_', '--max-redirs': '_', '--aws-sigv4': '_',
  '--ciphers': '_', '--stderr': '_',
};
const LONG_FLAG: Record<string, Code> = { '--location': 'L', '--location-trusted': 'L', '--insecure': 'k', '--get': 'G', '--head': 'I' };
const SHORT: Record<string, Code> = {
  X: 'X', H: 'H', d: 'd', F: 'F', u: 'u', b: 'b', A: 'A', e: 'e', m: 'm', T: 'T',
  o: '_', x: '_', c: '_', w: '_', E: '_', K: '_', r: '_', U: '_', Y: '_', y: '_', z: '_', D: '_', C: '_', P: '_', Q: '_', t: '_',
};
const SILENT_FLAGS = /^--(compressed|silent|show-error|verbose|include|fail|fail-with-body|no-buffer|globoff|http1\.0|http1\.1|http2|http2-prior-knowledge|http3|ipv4|ipv6|progress-bar|no-keepalive|tcp-nodelay|path-as-is|tlsv1(\.\d)?|ssl|no-progress-meter|raw|remote-name|remote-header-name|anyauth|digest|ntlm|basic|negotiate)$/;

function formDecode(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
}

function encodeUrlencodeArg(v: string): string {
  const eq = v.indexOf('=');
  if (eq > 0) return `${v.slice(0, eq)}=${encodeURIComponent(v.slice(eq + 1))}`;
  if (eq === 0) return encodeURIComponent(v.slice(1));
  return encodeURIComponent(v);
}

const row = (key: string, value: string): KV => ({ id: uid(), key, value, enabled: true });
const baseName = (p: string): string => p.split(/[/\\]/).pop() ?? p;

/** True when pasted text looks like a cURL command. */
export const looksLikeCurl = (text: string): boolean => /^\s*(\$\s+)?curl(\.exe)?\s/i.test(text);

export function parseCurl(cmd: string): CurlImport {
  const t = shellSplit(String(cmd || '').trim());
  if (t[0] === '$') t.shift();
  if (!t.length || !/(^|[/\\])curl(\.exe)?$/i.test(t[0]!)) throw new Error('Not a cURL command (it should start with "curl")');
  const warnings: string[] = [];
  let method: string | null = null;
  let url: string | null = null;
  const headers: [string, string][] = [];
  const data: { type: 'raw' | 'urlencode'; v: string }[] = [];
  const form: { v: string; literal: boolean }[] = [];
  const cookies: string[] = [];
  let user: string | null = null;
  let bearer: string | null = null;
  /** File curl reads the body from: `-T file` (PUT) or `--data-binary @file` (POST). */
  let upload: string | null = null;
  let uploadPut = false;
  let follow = false;
  let insecure = false;
  let get = false;
  let head = false;
  let timeoutMs: number | null = null;
  const hasHeaderNamed = (n: string): boolean => headers.some((h) => h[0].toLowerCase() === n);

  const handle = (code: Code, val = ''): void => {
    switch (code) {
      case 'X': method = val; break;
      case 'H': {
        const i = val.indexOf(':');
        if (i < 0) {
          if (/;$/.test(val)) headers.push([val.slice(0, -1).trim(), '']);
          else warnings.push(`Ignored header without a colon: ${val}`);
        } else headers.push([val.slice(0, i).trim(), val.slice(i + 1).replace(/^\s+/, '')]);
        break;
      }
      case 'dbin':
        // `--data-binary @file` sends the file as-is: import it as a binary body to re-select.
        if (val.startsWith('@') && val.length > 1) {
          upload = val.slice(1);
          uploadPut = false;
          break;
        }
        data.push({ type: 'raw', v: val });
        break;
      case 'd': case 'draw':
        if (code === 'd' && val.startsWith('@')) warnings.push(`Body read from file "${val.slice(1)}" by curl cannot be loaded here; the reference was kept as text.`);
        data.push({ type: 'raw', v: val });
        break;
      case 'json':
        data.push({ type: 'raw', v: val });
        if (!hasHeaderNamed('content-type')) headers.push(['Content-Type', 'application/json']);
        if (!hasHeaderNamed('accept')) headers.push(['Accept', 'application/json']);
        break;
      case 'due': data.push({ type: 'urlencode', v: val }); break;
      case 'F': form.push({ v: val, literal: false }); break;
      case 'Fs': form.push({ v: val, literal: true }); break;
      case 'u': user = val; break;
      case 'bearer': bearer = val; break;
      case 'b':
        if (val.indexOf('=') >= 0) cookies.push(val);
        else warnings.push(`Cookie file "${val}" was ignored.`);
        break;
      case 'url': url = val; break;
      case 'A': headers.push(['User-Agent', val]); break;
      case 'e': headers.push(['Referer', val]); break;
      case 'm': {
        const f = parseFloat(val);
        if (f > 0) timeoutMs = Math.round(f * 1000);
        break;
      }
      case 'T': upload = val; uploadPut = true; break;
      case 'L': follow = true; break;
      case 'k': insecure = true; break;
      case 'G': get = true; break;
      case 'I': head = true; break;
      case '_': break;
    }
  };

  for (let i = 1; i < t.length; i++) {
    const tok = t[i]!;
    if (tok === '--') continue;
    if (tok.startsWith('--')) {
      let name = tok;
      let val: string | undefined;
      const eq = tok.indexOf('=');
      if (eq > 0 && LONG[tok.slice(0, eq)]) {
        name = tok.slice(0, eq);
        val = tok.slice(eq + 1);
      }
      const code = LONG[name];
      if (code) {
        if (val === undefined) val = t[++i] ?? '';
        handle(code, val);
      } else if (LONG_FLAG[name]) handle(LONG_FLAG[name]!);
      else if (!SILENT_FLAGS.test(name)) warnings.push(`Ignored option ${name}`);
    } else if (tok.length > 1 && tok[0] === '-') {
      for (let j = 1; j < tok.length; j++) {
        const c = tok[j]!;
        const code = SHORT[c];
        if (code) {
          let val = tok.slice(j + 1);
          if (!val) val = t[++i] ?? '';
          handle(code, val);
          break;
        }
        if (c === 'L' || c === 'k' || c === 'G' || c === 'I') handle(c);
      }
    } else if (url === null) url = tok;
    else warnings.push(`Ignored extra argument ${tok}`);
  }

  const req = blankRequest();
  req.url = url ?? '';
  const hasData = data.length > 0 || form.length > 0;
  const binaryPost = upload !== null && !uploadPut;
  req.method = (method ?? (head ? 'HEAD' : (hasData || binaryPost) && !get ? 'POST' : upload ? 'PUT' : 'GET')).toUpperCase();
  if (cookies.length) headers.push(['Cookie', cookies.join('; ')]);
  const ctIdx = headers.findIndex((h) => h[0].toLowerCase() === 'content-type');
  const ctVal = ctIdx >= 0 ? headers[ctIdx]![1] : '';

  if (get && data.length) {
    const qs = data.map((d) => (d.type === 'urlencode' ? encodeUrlencodeArg(d.v) : d.v)).join('&');
    req.url = req.url ? appendQuery(req.url, qs) : `?${qs}`;
  } else if (form.length) {
    req.body.mode = 'formdata';
    req.body.formdata = form.map((f): FormDataField => {
      const i = f.v.indexOf('=');
      const key = i < 0 ? f.v : f.v.slice(0, i);
      let value = i < 0 ? '' : f.v.slice(i + 1);
      if (!f.literal && value.startsWith('@')) {
        const fname = (value.slice(1).split(';')[0] ?? '').replace(/^"|"$/g, '');
        return { id: uid(), key, value: '', enabled: true, kind: 'file', file: { name: baseName(fname) } };
      }
      if (!f.literal && value.startsWith('<')) warnings.push(`Form field "${key}" reads from file ${value.slice(1)}; kept as text.`);
      if (!f.literal) value = value.replace(/;(type|filename|headers|encoder)=[^;]*$/i, '');
      return { id: uid(), key, value, enabled: true, kind: 'text', file: null };
    });
    if (ctIdx >= 0 && /^multipart\/form-data\s*$/i.test(ctVal)) headers.splice(ctIdx, 1);
  } else if (data.length) {
    const allRaw = data.every((d) => d.type === 'raw');
    const joined = data.map((d) => d.v).join('&');
    const looksForm = /^[^=&\s{}[\]"]+=[^&\s]*(&[^=&\s{}[\]"]+=[^&\s]*)*$/.test(joined);
    const ctForm = !ctVal || /^application\/x-www-form-urlencoded/i.test(ctVal);
    if (ctForm && (!allRaw || (looksForm && !/^\s*[[{]/.test(joined)))) {
      req.body.mode = 'urlencoded';
      const rows: KV[] = [];
      for (const d of data) {
        if (d.type === 'raw') {
          for (const seg of d.v.split('&')) {
            if (!seg) continue;
            const i = seg.indexOf('=');
            rows.push(row(formDecode(i < 0 ? seg : seg.slice(0, i)), i < 0 ? '' : formDecode(seg.slice(i + 1))));
          }
        } else {
          const v = d.v;
          const at = v.indexOf('@');
          const eq = v.indexOf('=');
          if (at > 0 && (eq < 0 || at < eq)) {
            warnings.push(`--data-urlencode from file "${v.slice(at + 1)}" cannot be loaded.`);
            rows.push(row(v.slice(0, at), ''));
          } else if (eq >= 0) rows.push(row(v.slice(0, eq), v.slice(eq + 1)));
          else rows.push(row(v, ''));
        }
      }
      req.body.urlencoded = rows;
      if (ctIdx >= 0 && /^application\/x-www-form-urlencoded\s*$/i.test(ctVal)) headers.splice(ctIdx, 1);
    } else {
      req.body.mode = 'raw';
      let lang: RawLanguage = 'text';
      if (/json/i.test(ctVal)) lang = 'json';
      else if (/xml/i.test(ctVal)) lang = 'xml';
      else if (/html/i.test(ctVal)) lang = 'html';
      else if (/javascript/i.test(ctVal)) lang = 'javascript';
      else if (!ctVal && /^\s*[[{]/.test(joined)) {
        try {
          prettyJson(joined, true);
          lang = 'json';
        } catch {
          /* keep text */
        }
      }
      req.body.raw = { language: lang, text: joined };
      if (ctIdx >= 0 && ctVal.trim().toLowerCase() === RAW_TYPES[lang]) headers.splice(ctIdx, 1);
      else if (ctIdx < 0 && ctForm) headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
    }
  } else if (upload) {
    req.body.mode = 'binary';
    req.body.binary = { name: baseName(upload) };
    // The default type for a binary body is generated automatically; keep only a specific one.
    if (ctIdx >= 0 && /^application\/octet-stream\s*$/i.test(ctVal)) headers.splice(ctIdx, 1);
  }
  if (upload && req.body.mode !== 'binary') warnings.push(`Body file "${upload}" was ignored because other body data was given.`);

  req.headers = headers.map(([k, v]) => row(k, v));
  req.params = parseQuery(splitUrl(req.url).query).map((p) => row(p.key, p.value));
  const u = user as string | null;
  const bt = bearer as string | null;
  if (u !== null) {
    const i = u.indexOf(':');
    req.auth.type = 'basic';
    req.auth.basic = { username: i < 0 ? u : u.slice(0, i), password: i < 0 ? '' : u.slice(i + 1) };
  } else if (bt) {
    req.auth.type = 'bearer';
    req.auth.bearer = { token: bt };
  }
  req.settings.followRedirects = follow;
  req.settings.insecureTLS = insecure;
  if (timeoutMs) req.settings.timeoutMs = timeoutMs;
  return { request: req, warnings };
}

/** Names of files an imported request references; they must be re-selected before sending. */
export function filesToSelect(r: RequestDoc): string[] {
  if (r.body.mode === 'binary') return [r.body.binary?.name ?? 'a file'];
  if (r.body.mode === 'formdata') return r.body.formdata.filter((f) => f.enabled && f.kind === 'file').map((f) => f.file?.name ?? f.key);
  return [];
}

/** True when an imported request references files that must be selected before sending. */
export const needsFiles = (r: RequestDoc): boolean => filesToSelect(r).length > 0;
