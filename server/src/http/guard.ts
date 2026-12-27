// Host/Origin guard for /proxy and /api/*. Stops DNS rebinding (Host) and
// cross-site use from a browser (Origin + forced CORS preflight that fails).

import type { IncomingMessage } from 'node:http';
import { normalizeHostname } from '../config.ts';
import { hasRequestBody } from './body.ts';

export interface GuardFailure {
  status: number;
  code: string;
  message: string;
}

const HOST_RE = /^(?:\[([0-9a-f:.]+)\]|([a-z0-9.-]+))(?::(\d{1,5}))?$/i;
const MUTATIONS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Extracts the hostname from a Host header value, or null when malformed. */
export function hostnameFromHostHeader(value: string | undefined): string | null {
  if (typeof value !== 'string') return null;
  const m = HOST_RE.exec(value.trim());
  if (!m) return null;
  return normalizeHostname(m[1] ?? m[2] ?? '');
}

function originHostname(origin: string): string | null {
  let u: URL;
  try {
    u = new URL(origin);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password || (u.pathname !== '/' && u.pathname !== '') || u.search || u.hash) return null;
  return normalizeHostname(u.hostname);
}

/** Host + Origin checks (hostnames only; ports ignored). Returns null when allowed. */
export function checkHostAndOrigin(req: IncomingMessage, allowedHosts: readonly string[]): GuardFailure | null {
  const hostHeader = req.headers.host;
  const hostname = hostnameFromHostHeader(hostHeader);
  if (hostname === null || !allowedHosts.includes(hostname)) {
    return {
      status: 403,
      code: 'FORBIDDEN',
      message: `Host "${hostHeader ?? ''}" is not allowed; use one of: ${allowedHosts.join(', ')}`,
    };
  }
  const origin = req.headers.origin;
  if (origin !== undefined) {
    const oh = originHostname(origin);
    if (oh === null || !allowedHosts.includes(oh)) {
      return { status: 403, code: 'FORBIDDEN', message: `Origin "${origin}" is not allowed` };
    }
  }
  return null;
}

/**
 * /api/* mutations must be application/json (a "non-simple" content type, so a
 * cross-origin browser request needs a preflight, which we refuse). A DELETE
 * without a body is exempt.
 */
export function checkJsonContentType(req: IncomingMessage): GuardFailure | null {
  const method = req.method ?? 'GET';
  if (!MUTATIONS.has(method)) return null;
  if (method === 'DELETE' && !hasRequestBody(req)) return null;
  const ct = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase();
  if (ct === 'application/json') return null;
  return {
    status: 415,
    code: 'UNSUPPORTED_MEDIA_TYPE',
    message: `${method} requests to /api must use Content-Type: application/json`,
  };
}
