// Tiny typed router: METHOD + path pattern with :params. Handlers return the
// JSON response body; throwing HttpError produces an ApiError response.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { HttpError, notFound, toApiError } from './errors.ts';
import { readJson } from './body.ts';
import { sendJson } from './respond.ts';

export interface RouteContext {
  req: IncomingMessage;
  res: ServerResponse;
  params: Record<string, string>;
  query: URLSearchParams;
  /** Parsed JSON body (undefined when empty or for GET/HEAD). */
  body: unknown;
}

export type Handler = (ctx: RouteContext) => unknown;

export interface RouteOptions {
  /** Max JSON body size in bytes (default 10 MB). */
  bodyLimit?: number;
}

interface Route {
  method: string;
  segments: string[];
  handler: Handler;
  bodyLimit: number;
}

const DEFAULT_BODY_LIMIT = 10 * 1024 * 1024;
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class Router {
  private readonly routes: Route[] = [];

  add(method: string, pattern: string, handler: Handler, options: RouteOptions = {}): this {
    this.routes.push({
      method,
      segments: pattern.split('/').filter(Boolean),
      handler,
      bodyLimit: options.bodyLimit ?? DEFAULT_BODY_LIMIT,
    });
    return this;
  }

  get(p: string, h: Handler, o?: RouteOptions): this { return this.add('GET', p, h, o); }
  post(p: string, h: Handler, o?: RouteOptions): this { return this.add('POST', p, h, o); }
  put(p: string, h: Handler, o?: RouteOptions): this { return this.add('PUT', p, h, o); }
  patch(p: string, h: Handler, o?: RouteOptions): this { return this.add('PATCH', p, h, o); }
  delete(p: string, h: Handler, o?: RouteOptions): this { return this.add('DELETE', p, h, o); }

  private match(method: string, pathname: string): { route: Route; params: Record<string, string> } | { allow: string[] } {
    const parts = pathname.split('/').filter(Boolean);
    const allow: string[] = [];
    for (const route of this.routes) {
      const params = matchSegments(route.segments, parts);
      if (!params) continue;
      if (route.method === method || (method === 'HEAD' && route.method === 'GET')) return { route, params };
      allow.push(route.method);
    }
    return { allow };
  }

  /** Dispatches the request; always responds (JSON). */
  async handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const method = req.method ?? 'GET';
    try {
      const m = this.match(method, url.pathname);
      if (!('route' in m)) {
        req.resume();
        if (m.allow.length) {
          throw new HttpError(405, 'METHOD_NOT_ALLOWED', `${method} is not allowed on ${url.pathname}`, { Allow: [...new Set(m.allow)].join(', ') });
        }
        throw notFound(`No route for ${method} ${url.pathname}`);
      }
      let body: unknown;
      if (BODY_METHODS.has(method)) body = await readJson(req, m.route.bodyLimit);
      else req.resume();
      const result = await m.route.handler({ req, res, params: m.params, query: url.searchParams, body });
      if (!res.headersSent) sendJson(res, 200, result);
    } catch (err) {
      const { status, body, headers } = toApiError(err);
      if (status === 500) console.error(err);
      if (!res.headersSent) sendJson(res, status, body, headers);
      else res.destroy();
    }
  }
}

function matchSegments(pattern: string[], parts: string[]): Record<string, string> | null {
  if (pattern.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const p = pattern[i] as string;
    const v = parts[i] as string;
    if (p.startsWith(':')) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(v);
      } catch {
        return null;
      }
      params[p.slice(1)] = decoded;
    } else if (p !== v) {
      return null;
    }
  }
  return params;
}
