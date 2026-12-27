import type { KV } from '../../../../shared/types.ts';
import { uid } from '../ids.ts';

export interface UrlParts {
  base: string;
  query: string | null;
  hash: string;
}

export interface QuerySeg {
  key: string;
  value: string;
  /** Whether the segment had "=" (distinguishes "?a" from "?a="). */
  eq: boolean;
}

export function splitUrl(url: string): UrlParts {
  let u = String(url || '');
  let hash = '';
  const hi = u.indexOf('#');
  if (hi >= 0) {
    hash = u.slice(hi);
    u = u.slice(0, hi);
  }
  const qi = u.indexOf('?');
  if (qi < 0) return { base: u, query: null, hash };
  return { base: u.slice(0, qi), query: u.slice(qi + 1), hash };
}

export function parseQuery(q: string | null | undefined): QuerySeg[] {
  if (q == null || q === '') return [];
  return q.split('&').map((seg) => {
    const i = seg.indexOf('=');
    return i < 0 ? { key: seg, value: '', eq: false } : { key: seg.slice(0, i), value: seg.slice(i + 1), eq: true };
  });
}

/** Query segments of a URL. */
export const urlQuery = (url: string): QuerySeg[] => parseQuery(splitUrl(url).query);

/**
 * Rebuilds a URL's query from param rows, keeping the text as typed.
 * Rows carry no "=" flag, so for an empty value the previous URL decides "?a" vs "?a=".
 */
export function setUrlQuery(url: string, rows: KV[]): string {
  const p = splitUrl(url);
  const prev = parseQuery(p.query);
  const on = rows.filter((r) => r.enabled && !(r.key === '' && r.value === ''));
  if (!on.length) return p.base + p.hash;
  const q = on
    .map((r, i) => {
      if (r.value !== '') return `${r.key}=${r.value}`;
      const old = prev[i];
      return old && old.key === r.key && old.eq ? `${r.key}=` : r.key;
    })
    .join('&');
  return `${p.base}?${q}${p.hash}`;
}

/** Merges params parsed from the URL into table rows, keeping disabled rows and descriptions. */
export function mergeParams(rows: KV[], parsed: QuerySeg[]): KV[] {
  const out: KV[] = [];
  let pi = 0;
  for (const r of rows) {
    if (!r.enabled) {
      out.push(r);
      continue;
    }
    const p = parsed[pi];
    if (p) {
      pi++;
      out.push(p.key === r.key && p.value === r.value ? r : { ...r, key: p.key, value: p.value });
    }
  }
  for (; pi < parsed.length; pi++) {
    const p = parsed[pi]!;
    out.push({ id: uid(), key: p.key, value: p.value, enabled: true });
  }
  return out;
}

export function appendQuery(url: string, pair: string): string {
  const p = splitUrl(url);
  const q = p.query ? `${p.query}&${pair}` : pair;
  return `${p.base}?${q}${p.hash}`;
}

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:\/\//i;

export function hostOf(u: string): string {
  const rest = u.replace(SCHEME_RE, '').replace(/^\/\//, '').replace(/^[^@/?#]*@/, '');
  const hm = rest.match(/^(\[[^\]]*\]|[^:/?#]*)/);
  return (hm?.[0] ?? '').toLowerCase();
}

export function isLocalHost(host: string): boolean {
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host.startsWith('[') ||
    /^[0-9a-f]*:[0-9a-f:]*$/.test(host)
  );
}

/** Adds a scheme when missing: http:// for local hosts, https:// otherwise. */
export function normalizeUrl(input: string): string {
  let u = String(input || '').trim();
  if (!u) return u;
  if (SCHEME_RE.test(u)) return u;
  if (u.startsWith('//')) u = u.slice(2);
  return (isLocalHost(hostOf(u)) ? 'http://' : 'https://') + u;
}

/** True for loopback hosts that a Docker-hosted server would dial via its alias. */
export function isLoopbackUrl(url: string): boolean {
  const h = hostOf(normalizeUrl(url)).replace(/^\[|\]$/g, '');
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0' || h.endsWith('.localhost');
}

/** Returns a user-facing problem with a resolved URL, or null when sendable. */
export function validateUrl(resolved: string): string | null {
  if (!resolved.trim()) return 'Enter a URL';
  if (/\{\{[^}]*\}\}/.test(resolved)) return null; // reported as unresolved variable instead
  let u: URL;
  try {
    u = new URL(resolved);
  } catch {
    return 'Not a valid URL';
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return `Only http:// and https:// URLs are supported (got "${u.protocol}")`;
  if (!u.hostname) return 'The URL has no host';
  const host = hostOf(resolved);
  if (/\s/.test(host) || /\s/.test(resolved.replace(SCHEME_RE, '').split(/[/?#]/)[0] ?? '')) return 'The host contains spaces';
  return null;
}

/** "host" and "path?query" for compact display (history rows, tab titles). */
export function displayParts(url: string): { host: string; path: string } {
  const noScheme = url.replace(SCHEME_RE, '');
  const i = noScheme.search(/[/?#]/);
  if (i < 0) return { host: noScheme, path: '/' };
  return { host: noScheme.slice(0, i), path: noScheme.slice(i) || '/' };
}
