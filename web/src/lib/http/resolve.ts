import type { RequestDoc } from '../../../../shared/types.ts';
import { b64EncodeUtf8 } from '../bytes/base64.ts';
import { prettyJson } from '../json/format.ts';
import { RAW_TYPES } from '../request/model.ts';
import { appendQuery, normalizeUrl } from '../url/url.ts';
import { substitute, type VarMap } from '../vars/vars.ts';

export type Header = [string, string];

export type AutoSource = 'Auth' | 'Body' | 'Default';

export interface AutoHeader {
  name: string;
  value: string;
  source: AutoSource;
  /** A user header with the same name replaces it. */
  overridden: boolean;
  /** Switched off for this request (Default headers only). */
  off: boolean;
}

export type ResolvedField = { key: string; kind: 'text'; value: string } | { key: string; kind: 'file'; fieldId: string; fileName: string };

export type ResolvedBody =
  | { mode: 'none' }
  | { mode: 'text'; kind: 'raw' | 'urlencoded' | 'graphql'; text: string }
  | { mode: 'formdata'; fields: ResolvedField[] }
  | { mode: 'binary'; fileName: string };

export interface ResolvedRequest {
  method: string;
  url: string;
  headers: Header[];
  autoHeaders: AutoHeader[];
  body: ResolvedBody;
  unresolved: Set<string>;
  errors: string[];
}

export const DEFAULT_HEADERS: Header[] = [
  ['Accept', '*/*'],
  ['User-Agent', 'reqlab/1.0'],
];

export const MULTIPART_PLACEHOLDER = 'multipart/form-data; boundary=<computed at send>';

export const getHeader = (pairs: readonly Header[], name: string): string | null => {
  const l = name.toLowerCase();
  for (const [k, v] of pairs) if (k.toLowerCase() === l) return v;
  return null;
};
export const hasHeader = (pairs: readonly Header[], name: string): boolean => getHeader(pairs, name) !== null;

/** Resolves variables, auth and body into what will be sent (file bytes are attached later). */
export function resolveRequest(req: RequestDoc, vars: VarMap): ResolvedRequest {
  const unresolved = new Set<string>();
  const S = (s: string): string => substitute(s, vars, unresolved);
  const errors: string[] = [];
  const method = req.method.trim().toUpperCase() || 'GET';
  let url = normalizeUrl(S(req.url));

  const auto: Omit<AutoHeader, 'overridden' | 'off'>[] = [];
  const a = req.auth;
  if (a.type === 'bearer') {
    const tok = S(a.bearer.token).trim();
    if (tok) auto.push({ name: 'Authorization', value: `Bearer ${tok}`, source: 'Auth' });
  } else if (a.type === 'basic') {
    const user = S(a.basic.username);
    const pass = S(a.basic.password);
    if (user || pass) auto.push({ name: 'Authorization', value: `Basic ${b64EncodeUtf8(`${user}:${pass}`)}`, source: 'Auth' });
  } else if (a.type === 'apikey') {
    const name = S(a.apikey.key).trim();
    const val = S(a.apikey.value);
    if (name) {
      if (a.apikey.in === 'query') {
        if (url) url = appendQuery(url, `${encodeURIComponent(name)}=${encodeURIComponent(val)}`);
      } else auto.push({ name, value: val, source: 'Auth' });
    }
  }

  const b = req.body;
  let body: ResolvedBody = { mode: 'none' };
  let ct: string | null = null;
  switch (b.mode) {
    case 'raw':
      body = { mode: 'text', kind: 'raw', text: S(b.raw.text) };
      ct = RAW_TYPES[b.raw.language] ?? 'text/plain';
      break;
    case 'urlencoded': {
      const sp = new URLSearchParams();
      for (const r of b.urlencoded) if (r.enabled && (r.key || r.value)) sp.append(S(r.key), S(r.value));
      body = { mode: 'text', kind: 'urlencoded', text: sp.toString() };
      ct = 'application/x-www-form-urlencoded';
      break;
    }
    case 'formdata': {
      const fields: ResolvedField[] = [];
      for (const f of b.formdata) {
        if (!f.enabled || !(f.key || f.value || f.file)) continue;
        if (f.kind === 'file') fields.push({ key: S(f.key), kind: 'file', fieldId: f.id, fileName: f.file?.name ?? '' });
        else fields.push({ key: S(f.key), kind: 'text', value: S(f.value) });
      }
      body = { mode: 'formdata', fields };
      ct = MULTIPART_PLACEHOLDER;
      break;
    }
    case 'binary':
      body = { mode: 'binary', fileName: b.binary?.name ?? '' };
      ct = b.binary?.type || 'application/octet-stream';
      break;
    case 'graphql': {
      const q = S(b.graphql.query);
      let vtxt = S(b.graphql.variables).trim();
      if (!vtxt) vtxt = '{}';
      try {
        const pretty = prettyJson(vtxt, true);
        if (!pretty.startsWith('{')) throw new Error('must be a JSON object');
      } catch (e) {
        errors.push(`GraphQL variables are not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
      }
      body = { mode: 'text', kind: 'graphql', text: `{"query":${JSON.stringify(q)},"variables":${vtxt}}` };
      ct = 'application/json';
      break;
    }
    default:
      body = { mode: 'none' };
  }
  if (ct) auto.unshift({ name: 'Content-Type', value: ct, source: 'Body' });
  for (const [n, v] of DEFAULT_HEADERS) auto.push({ name: n, value: v, source: 'Default' });

  const user: Header[] = [];
  for (const r of req.headers) {
    if (!r.enabled) continue;
    const k = S(r.key).trim();
    if (!k) continue;
    user.push([k, S(r.value)]);
  }
  const disabled = new Set(req.settings.disabledAutoHeaders.map((x) => x.toLowerCase()));
  const autoHeaders: AutoHeader[] = auto.map((h) => ({
    ...h,
    overridden: hasHeader(user, h.name),
    off: h.source === 'Default' && disabled.has(h.name.toLowerCase()),
  }));
  const headers: Header[] = [];
  for (const h of autoHeaders) if (!h.overridden && !h.off) headers.push([h.name, h.value]);
  headers.push(...user);
  return { method, url, headers, autoHeaders, body, unresolved, errors };
}

/** Every {{variable}} name used anywhere in the request that does not resolve. */
export function unresolvedVars(req: RequestDoc, vars: VarMap): string[] {
  return [...resolveRequest(req, vars).unresolved];
}
