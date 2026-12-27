// Runs one proxied exchange including manual redirects. Never rejects.

import { performance } from 'node:perf_hooks';
import type { ProxyFailure, ProxyResult, RedirectHop } from '../../../shared/types.ts';
import { resolveDialTarget, type DialTarget } from './alias.ts';
import { decodeBody } from './decode.ts';
import { MAX_REDIRECTS, MAX_RESPONSE_BODY } from './limits.ts';
import type { ParsedMeta } from './meta.ts';
import { collectBody, sendOne, type Track } from './outbound.ts';
import { REDIRECT_STATUSES, nextHop, resolveLocation, type HopState } from './redirect.ts';

export interface ProxyOptions {
  localhostAlias: string | null;
}

export const round1 = (n: number): number => Math.round(n * 10) / 10;

export function failure(code: string, message: string, totalMs = 0): ProxyFailure {
  return { ok: false, error: { code, message }, timings: { totalMs: round1(totalMs) } };
}

function rawHeaderPairs(raw: string[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) out.push([raw[i] as string, raw[i + 1] as string]);
  return out;
}

function describeError(err: unknown, url: URL | null, dial: DialTarget | null): { code: string; message: string } {
  const e = err as { code?: unknown; message?: unknown } | null;
  const code = e && e.code ? String(e.code) : 'REQUEST_FAILED';
  let message = e && typeof e.message === 'string' && e.message ? e.message : String(err);
  const via = dial?.rewritten ? ` (dialled ${dial.hostname}:${dial.port} via the localhost alias)` : '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') message = `DNS lookup failed for "${dial?.rewritten ? dial.hostname : url?.hostname}" (${code})${via}`;
  else if (code === 'ECONNREFUSED') message = `Connection refused by ${url?.host}${via}`;
  else if (via) message += via;
  return { code, message };
}

export function performProxy(meta: ParsedMeta, body: Buffer, opts: ProxyOptions): Promise<ProxyResult> {
  const start = performance.now();
  return new Promise((resolve) => {
    let done = false;
    let currentUrl: URL | null = null;
    let currentDial: DialTarget | null = null;
    const track: Track = { req: null, res: null };

    const finish = (env: ProxyResult): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      env.timings.totalMs = round1(performance.now() - start);
      resolve(env);
    };
    const fail = (code: string, message: string): void => finish(failure(code, message));

    const timer = setTimeout(() => {
      fail('TIMEOUT', `Request timed out after ${meta.timeoutMs} ms`);
      track.res?.destroy();
      track.req?.destroy();
    }, meta.timeoutMs);

    (async () => {
      let url: URL;
      try {
        url = new URL(meta.url);
      } catch {
        return fail('BAD_URL', `Invalid URL: ${meta.url}`);
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return fail('BAD_URL', `Unsupported protocol "${url.protocol}" (only http: and https: are allowed)`);
      }

      let hop: HopState = { method: meta.method, headers: meta.headers.slice(), body };
      const redirects: RedirectHop[] = [];

      for (;;) {
        const dial = resolveDialTarget(url, opts.localhostAlias);
        currentUrl = url;
        currentDial = dial;
        const res = await sendOne({ url, dial, method: hop.method, headers: hop.headers, body: hop.body, insecureTLS: meta.insecureTLS }, track);
        if (done) { res.destroy(); return; }
        const ttfbMs = performance.now() - start;
        const status = res.statusCode ?? 0;

        if (meta.followRedirects && REDIRECT_STATUSES.has(status)) {
          const next = resolveLocation(res.headers.location, url);
          if (next) {
            res.destroy();
            if (redirects.length >= MAX_REDIRECTS) {
              return fail('TOO_MANY_REDIRECTS', `Exceeded ${MAX_REDIRECTS} redirects (last: ${url.href} -> ${next.href})`);
            }
            redirects.push({ status, url: url.href, location: next.href });
            hop = nextHop(status, url, next, hop);
            url = next;
            continue;
          }
          // Missing, unresolvable or non-http(s) Location: return this response as final.
        }

        const wire = await collectBody(res, MAX_RESPONSE_BODY, track);
        if (done) return;
        const decoded = await decodeBody(wire.buf, res.headers['content-encoding'], wire.truncated, MAX_RESPONSE_BODY);
        if (done) return;
        return finish({
          ok: true,
          status,
          statusText: res.statusMessage || '',
          httpVersion: res.httpVersion,
          headers: rawHeaderPairs(res.rawHeaders),
          bodyBase64: decoded.buf.toString('base64'),
          bodySize: decoded.buf.length,
          wireSize: wire.buf.length,
          truncated: wire.truncated || decoded.truncated,
          finalUrl: url.href,
          redirects,
          timings: { totalMs: 0, ttfbMs: round1(ttfbMs) },
          ...(dial.rewritten ? { dialedUrl: dial.dialedUrl } : {}),
        });
      }
    })().catch((err: unknown) => {
      const { code, message } = describeError(err, currentUrl, currentDial);
      fail(code, message);
    });
  });
}
