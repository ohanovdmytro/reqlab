import type { KV, RawLanguage, RequestDoc } from '../../../../shared/types.ts';
import { uid } from '../ids.ts';

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

export const RAW_TYPES: Record<RawLanguage, string> = {
  json: 'application/json',
  text: 'text/plain',
  xml: 'application/xml',
  html: 'text/html',
  javascript: 'application/javascript',
};

export const DEFAULT_TIMEOUT_MS = 30000;

export function blankRequest(): RequestDoc {
  return {
    method: 'GET',
    url: '',
    params: [],
    headers: [],
    auth: {
      type: 'none',
      bearer: { token: '' },
      basic: { username: '', password: '' },
      apikey: { key: 'X-API-Key', value: '', in: 'header' },
    },
    body: {
      mode: 'none',
      raw: { language: 'json', text: '' },
      formdata: [],
      urlencoded: [],
      binary: null,
      graphql: { query: '', variables: '' },
    },
    settings: { followRedirects: true, timeoutMs: DEFAULT_TIMEOUT_MS, insecureTLS: false, disabledAutoHeaders: [] },
  };
}

export const kvRow = (key = '', value = '', enabled = true): KV => ({ id: uid(), key, value, enabled });

/** Deep copy with fresh row ids (for "save as" / duplicate). */
export function cloneRequest(r: RequestDoc, freshIds = false): RequestDoc {
  const c = structuredClone(r);
  if (freshIds) {
    for (const list of [c.params, c.headers, c.body.urlencoded]) for (const row of list) row.id = uid();
    for (const f of c.body.formdata) f.id = uid();
  }
  return c;
}

/** Stable structural comparison (ignores row ids). */
export function requestsEqual(a: RequestDoc, b: RequestDoc): boolean {
  return canonical(a) === canonical(b);
}

function canonical(r: RequestDoc): string {
  return JSON.stringify(r, (k, v: unknown) => (k === 'id' ? undefined : v));
}

/** True when nothing has been entered. */
export function isBlankRequest(r: RequestDoc): boolean {
  return requestsEqual(r, blankRequest());
}

const METHOD_RE = /[^A-Z0-9!#$%&'*+.^_`|~-]/g;
/** Upper-cases and strips characters not allowed in an HTTP token. */
export const sanitizeMethod = (m: string): string => m.toUpperCase().replace(METHOD_RE, '');

export function isStandardMethod(m: string): boolean {
  return (METHODS as readonly string[]).includes(m);
}
