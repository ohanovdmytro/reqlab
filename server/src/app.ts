// Wires config, database, guard, API router, proxy and static serving into an http.Server.

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Config } from './config.ts';
import type { AppContext } from './context.ts';
import { openDatabase, type DB } from './db/sqlite.ts';
import { createApiRouter } from './api/index.ts';
import { checkHostAndOrigin, checkJsonContentType, type GuardFailure } from './http/guard.ts';
import { sendJson, sendText } from './http/respond.ts';
import { handleProxy } from './proxy/handler.ts';
import { failure } from './proxy/perform.ts';
import { MAX_HEADER_SIZE } from './proxy/limits.ts';
import { serveStatic } from './static.ts';

export interface App {
  server: http.Server;
  db: DB;
  config: Config;
  /** Starts listening on config.host:config.port; resolves with the bound address. */
  listen(): Promise<AddressInfo>;
  /** Stops accepting connections, closes open ones, closes the database. */
  close(): Promise<void>;
}

export function createApp(config: Config): App {
  const db = openDatabase(config.dataDir);
  const ctx: AppContext = { config, db };
  const api = createApiRouter(ctx);

  const reject = (res: ServerResponse, isProxy: boolean, f: GuardFailure): void => {
    if (isProxy) sendJson(res, f.status, failure(f.code, f.message));
    else sendJson(res, f.status, { error: { code: f.code, message: f.message } });
  };

  async function dispatch(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://reqlab.invalid');
    } catch {
      req.resume();
      return sendText(res, 400, 'Bad request path\n', req.method);
    }
    const { pathname } = url;

    if (pathname === '/health') {
      req.resume();
      return sendJson(res, 200, { ok: true, version: config.version });
    }

    const isProxy = pathname === '/proxy';
    const isApi = pathname === '/api' || pathname.startsWith('/api/');
    if (!isProxy && !isApi) return serveStatic(req, res, pathname, config.webDist);

    if (req.method === 'OPTIONS') {
      req.resume();
      return reject(res, isProxy, { status: 403, code: 'FORBIDDEN', message: 'Cross-origin access is not allowed' });
    }
    const denied = checkHostAndOrigin(req, config.allowedHosts) ?? (isApi ? checkJsonContentType(req) : null);
    if (denied) {
      req.resume();
      return reject(res, isProxy, denied);
    }
    if (isProxy) return handleProxy(ctx, req, res);
    return api.handle(req, res, url);
  }

  const server = http.createServer({ maxHeaderSize: MAX_HEADER_SIZE }, (req, res) => {
    dispatch(req, res).catch((err: unknown) => {
      console.error(err);
      if (!res.headersSent) sendText(res, 500, `Internal error: ${(err as Error)?.message}\n`, req.method);
      else res.destroy();
    });
  });

  let closed = false;
  return {
    server,
    db,
    config,
    listen: () => new Promise((resolve, rejectListen) => {
      server.once('error', rejectListen);
      server.listen(config.port, config.host, () => {
        server.removeListener('error', rejectListen);
        resolve(server.address() as AddressInfo);
      });
    }),
    close: () => new Promise((resolve) => {
      if (closed) return resolve();
      closed = true;
      const force = setTimeout(() => server.closeAllConnections(), 5000);
      force.unref();
      server.close(() => {
        clearTimeout(force);
        db.close();
        resolve();
      });
      server.closeIdleConnections();
    }),
  };
}
