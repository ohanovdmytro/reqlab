import type { ProxyMeta, ProxyResult, ProxySuccess, RequestDoc } from '../../../shared/types.ts';
import { b64ToBytes, bytesToB64, encodeMeta, utf8Encode } from '../lib/bytes/base64.ts';
import { MULTIPART_PLACEHOLDER, type Header, type ResolvedRequest } from '../lib/http/resolve.ts';
import { STATUS_TEXT } from '../lib/http/status.ts';
import { binaryKey, fileStore } from './files.ts';

export class UserError extends Error {}

export interface Materialized {
  bytes: Uint8Array | null;
  headers: Header[];
}

/** Turns the resolved body into bytes (reading picked files) and fills in the multipart boundary. */
export async function materializeBody(res: ResolvedRequest, tabId: string): Promise<Materialized> {
  const b = res.body;
  const headers = res.headers.map((h): Header => [h[0], h[1]]);
  if (b.mode === 'none') return { bytes: null, headers };
  if (b.mode === 'text') return { bytes: utf8Encode(b.text), headers };
  if (b.mode === 'binary') {
    const f = fileStore.get(binaryKey(tabId));
    if (!f) throw new UserError(b.fileName ? `Re-select the body file "${b.fileName}" (files are not kept after reload).` : 'Choose a file for the binary body (Body tab).');
    return { bytes: new Uint8Array(await f.arrayBuffer()), headers };
  }
  const fd = new FormData();
  for (const f of b.fields) {
    if (f.kind === 'file') {
      const file = fileStore.get(f.fieldId);
      if (!file) {
        throw new UserError(`Form field "${f.key || '(unnamed)'}" has no file loaded${f.fileName ? ` — re-select "${f.fileName}" (files are not kept after reload).` : '.'}`);
      }
      fd.append(f.key, file, file.name);
    } else fd.append(f.key, f.value);
  }
  const r = new Response(fd);
  const ct = r.headers.get('content-type');
  const bytes = new Uint8Array(await r.arrayBuffer());
  const i = headers.findIndex((h) => h[0] === 'Content-Type' && h[1] === MULTIPART_PLACEHOLDER);
  if (i >= 0 && ct) headers[i] = ['Content-Type', ct];
  return { bytes, headers };
}

export interface SendOptions {
  res: ResolvedRequest;
  body: Materialized;
  settings: RequestDoc['settings'];
  signal: AbortSignal;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fail = (code: string, message: string, totalMs = 0): ProxyResult => ({ ok: false, error: { code, message }, timings: { totalMs } });
const snippet = (s: string): string => (s ? (s.length > 300 ? `${s.slice(0, 300)}…` : s) : '(empty body)');

/** Narrows the /proxy JSON into a ProxyResult, defending against malformed input. */
export function parseProxyResult(j: unknown, fallbackUrl: string): ProxyResult {
  if (!isRecord(j) || typeof j.ok !== 'boolean') return fail('PROXY_BAD_RESPONSE', 'The server returned a response that is not reqlab JSON.');
  const timings = isRecord(j.timings) && typeof j.timings.totalMs === 'number'
    ? { totalMs: j.timings.totalMs, ...(typeof j.timings.ttfbMs === 'number' ? { ttfbMs: j.timings.ttfbMs } : {}) }
    : { totalMs: 0 };
  const historyId = typeof j.historyId === 'string' ? j.historyId : undefined;
  if (!j.ok) {
    const er = isRecord(j.error) ? j.error : {};
    return { ok: false, error: { code: String(er.code ?? 'ERROR'), message: String(er.message ?? 'Unknown error') }, timings, ...(historyId ? { historyId } : {}) };
  }
  const status = typeof j.status === 'number' ? j.status : 0;
  const headers = Array.isArray(j.headers)
    ? j.headers.filter((x): x is unknown[] => Array.isArray(x) && x.length >= 2).map((x): [string, string] => [String(x[0]), String(x[1])])
    : [];
  const out: ProxySuccess = {
    ok: true,
    status,
    statusText: typeof j.statusText === 'string' && j.statusText ? j.statusText : STATUS_TEXT[status] ?? '',
    httpVersion: typeof j.httpVersion === 'string' ? j.httpVersion : '',
    headers,
    bodyBase64: typeof j.bodyBase64 === 'string' ? j.bodyBase64 : '',
    bodySize: typeof j.bodySize === 'number' ? j.bodySize : 0,
    wireSize: typeof j.wireSize === 'number' ? j.wireSize : 0,
    truncated: j.truncated === true,
    finalUrl: typeof j.finalUrl === 'string' && j.finalUrl ? j.finalUrl : fallbackUrl,
    redirects: Array.isArray(j.redirects)
      ? j.redirects.filter(isRecord).map((r) => ({ status: Number(r.status) || 0, url: String(r.url ?? ''), location: String(r.location ?? '') }))
      : [],
    timings,
  };
  if (typeof j.dialedUrl === 'string') out.dialedUrl = j.dialedUrl;
  if (historyId) out.historyId = historyId;
  return out;
}

/** Sends through the local server's /proxy; asks it to record history for `history`. */
export async function sendViaProxy(o: SendOptions, history: ProxyMeta['history']): Promise<ProxyResult> {
  const meta: ProxyMeta = {
    url: o.res.url,
    method: o.res.method,
    headers: o.body.headers,
    followRedirects: o.settings.followRedirects,
    timeoutMs: Math.max(1, Math.round(o.settings.timeoutMs) || 30000),
    insecureTLS: o.settings.insecureTLS,
    history,
  };
  const t0 = performance.now();
  let r: Response;
  try {
    r = await fetch('/proxy', {
      method: 'POST',
      headers: { 'x-reqlab-meta': encodeMeta(meta), 'Content-Type': 'application/octet-stream' },
      body: (o.body.bytes as Uint8Array<ArrayBuffer> | null) ?? undefined,
      signal: o.signal,
      cache: 'no-store',
      credentials: 'same-origin',
    });
  } catch (e) {
    if (o.signal.aborted) throw e;
    return fail('PROXY_UNREACHABLE', `Could not reach the reqlab server at ${location.origin}/proxy — ${e instanceof Error ? e.message : String(e)}`, performance.now() - t0);
  }
  const text = await r.text();
  let j: unknown = null;
  try {
    j = JSON.parse(text);
  } catch {
    j = null;
  }
  if (r.status !== 200) {
    const parsed = parseProxyResult(j, o.res.url);
    if (!parsed.ok && parsed.error.code !== 'PROXY_BAD_RESPONSE') {
      return { ...parsed, error: { ...parsed.error, code: parsed.error.code === 'FORBIDDEN' ? 'PROXY_FORBIDDEN' : parsed.error.code } };
    }
    return fail(r.status === 403 ? 'PROXY_FORBIDDEN' : `PROXY_HTTP_${r.status}`, `The server answered HTTP ${r.status}: ${snippet(text)}`, performance.now() - t0);
  }
  return parseProxyResult(j, o.res.url);
}

const FORBIDDEN_HEADERS = /^(accept-charset|accept-encoding|access-control-request-headers|access-control-request-method|connection|content-length|cookie|cookie2|date|dnt|expect|host|keep-alive|origin|referer|set-cookie|te|trailer|transfer-encoding|upgrade|user-agent|via|proxy-.*|sec-.*)$/i;

export interface DirectResult {
  result: ProxyResult;
  /** Headers the browser drops or replaces. */
  droppedHeaders: string[];
}

/** Sends with the browser's fetch (subject to CORS and forbidden headers). */
export async function sendDirect(o: SendOptions): Promise<DirectResult> {
  const dropped: string[] = [];
  const h = new Headers();
  for (const [n, v] of o.body.headers) {
    if (FORBIDDEN_HEADERS.test(n)) dropped.push(n);
    try {
      h.append(n, v);
    } catch (e) {
      return { result: fail('REQUEST_INVALID', `The browser rejected header "${n}": ${e instanceof Error ? e.message : String(e)}`), droppedHeaders: dropped };
    }
  }
  if (o.body.bytes && (o.res.method === 'GET' || o.res.method === 'HEAD')) {
    return { result: fail('REQUEST_INVALID', 'Browsers cannot send a body with GET or HEAD. Use Proxy mode or set the body to none.'), droppedHeaders: dropped };
  }
  const tctl = new AbortController();
  const onAbort = (): void => tctl.abort();
  o.signal.addEventListener('abort', onAbort);
  let timedOut = false;
  const ms = Math.max(1, o.settings.timeoutMs || 30000);
  const timer = setTimeout(() => {
    timedOut = true;
    tctl.abort();
  }, ms);
  const t0 = performance.now();
  try {
    const r = await fetch(o.res.url, {
      method: o.res.method,
      headers: h,
      body: (o.body.bytes as Uint8Array<ArrayBuffer> | null) ?? undefined,
      redirect: o.settings.followRedirects ? 'follow' : 'manual',
      signal: tctl.signal,
      credentials: 'omit',
      cache: 'no-store',
      mode: 'cors',
    });
    const ttfb = performance.now() - t0;
    if (r.type === 'opaqueredirect') {
      return {
        result: fail('REDIRECT_HIDDEN', 'The server answered with a redirect. With "Follow redirects" off, browsers hide redirect responses from pages. Use Proxy mode to inspect it.', ttfb),
        droppedHeaders: dropped,
      };
    }
    const buf = new Uint8Array(await r.arrayBuffer());
    const headers: [string, string][] = [];
    r.headers.forEach((v, k) => headers.push([k, v]));
    return {
      result: {
        ok: true, status: r.status, statusText: r.statusText || STATUS_TEXT[r.status] || '', httpVersion: '', headers,
        bodyBase64: bytesToB64(buf), bodySize: buf.length, wireSize: buf.length, truncated: false, finalUrl: r.url || o.res.url,
        redirects: r.redirected ? [{ status: 0, url: o.res.url, location: r.url }] : [],
        timings: { totalMs: performance.now() - t0, ttfbMs: ttfb },
      },
      droppedHeaders: dropped,
    };
  } catch (e) {
    if (timedOut) return { result: fail('TIMEOUT', `No response within ${ms} ms.`, performance.now() - t0), droppedHeaders: dropped };
    if (o.signal.aborted) throw e;
    return { result: fail('FETCH_FAILED', e instanceof Error ? e.message : String(e), performance.now() - t0), droppedHeaders: dropped };
  } finally {
    clearTimeout(timer);
    o.signal.removeEventListener('abort', onAbort);
  }
}

export const decodeBody = (r: ProxySuccess): Uint8Array => b64ToBytes(r.bodyBase64);
