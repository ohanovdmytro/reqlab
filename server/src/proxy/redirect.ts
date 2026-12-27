// Manual redirect policy (fetch-spec style).

export const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

const CONTENT_HEADERS = new Set([
  'content-length', 'content-type', 'transfer-encoding',
  'content-encoding', 'content-language', 'content-location',
]);
const CROSS_ORIGIN_STRIP = new Set(['authorization', 'cookie', 'proxy-authorization']);

export interface HopState {
  method: string;
  headers: [string, string][];
  body: Buffer;
}

/** Resolves a Location header against the current URL; null if unusable (not http/https). */
export function resolveLocation(location: string | undefined, base: URL): URL | null {
  if (!location) return null;
  try {
    const next = new URL(location, base);
    return next.protocol === 'http:' || next.protocol === 'https:' ? next : null;
  } catch {
    return null;
  }
}

/**
 * Request for the next hop:
 * - 303 (except HEAD), and 301/302 after POST, become GET without body or content headers.
 * - 307/308 keep method and body.
 * - A cross-origin hop drops Authorization, Cookie, Proxy-Authorization and any caller-set Host.
 */
export function nextHop(status: number, from: URL, to: URL, cur: HopState): HopState {
  let { method, headers, body } = cur;
  const upper = method.toUpperCase();
  if ((status === 303 && upper !== 'HEAD') || ((status === 301 || status === 302) && upper === 'POST')) {
    method = 'GET';
    body = Buffer.alloc(0);
    headers = headers.filter(([k]) => !CONTENT_HEADERS.has(k.toLowerCase()));
  }
  if (to.origin !== from.origin) {
    headers = headers.filter(([k]) => {
      const lk = k.toLowerCase();
      // A caller-supplied Host would point at the old origin.
      return !CROSS_ORIGIN_STRIP.has(lk) && lk !== 'host';
    });
  }
  return { method, headers, body };
}
