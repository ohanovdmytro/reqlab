// Serves the built SPA (web/dist): hashed /assets/* cached forever,
// index.html never cached, SPA fallback for HTML navigations.

import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendText } from './http/respond.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

const IMMUTABLE = 'public, max-age=31536000, immutable';
export const NOT_BUILT_MESSAGE =
  "The reqlab web app isn't built yet (web/dist/index.html not found).\nRun `npm run build` in the repository root, or use `npm run dev` for development.\n";

function sendFile(req: IncomingMessage, res: ServerResponse, data: Buffer, file: string, cacheControl: string): void {
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': String(data.length),
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : data);
}

async function serveIndex(req: IncomingMessage, res: ServerResponse, root: string): Promise<void> {
  const file = path.join(root, 'index.html');
  let data: Buffer;
  try {
    data = await fs.promises.readFile(file); // re-read every time: rebuilds show up without restart
  } catch {
    return sendText(res, 404, NOT_BUILT_MESSAGE, req.method);
  }
  sendFile(req, res, data, file, 'no-store');
}

const acceptsHtml = (req: IncomingMessage): boolean => /\btext\/html\b/i.test(req.headers.accept ?? '');

/** Resolves a URL path inside root; null = bad path (400), false = escapes root (403). */
function resolveInside(root: string, pathname: string): string | null | false {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const target = path.resolve(root, '.' + path.posix.normalize('/' + decoded.replace(/\\/g, '/')));
  if (target !== root && !target.startsWith(root + path.sep)) return false;
  return target;
}

export async function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string, webDist: string): Promise<void> {
  const method = req.method ?? 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    req.resume();
    res.setHeader('Allow', 'GET, HEAD');
    return sendText(res, 405, 'Method not allowed\n', method);
  }
  const root = path.resolve(webDist);
  if (pathname === '/' || pathname === '/index.html') return serveIndex(req, res, root);

  const target = resolveInside(root, pathname);
  if (target === null) return sendText(res, 400, 'Bad request path\n', method);
  if (target === false) return sendText(res, 403, 'Forbidden\n', method);

  const isAsset = pathname.startsWith('/assets/');
  try {
    // Refuse symlinks that escape the dist directory.
    const [realRoot, realTarget] = await Promise.all([fs.promises.realpath(root), fs.promises.realpath(target)]);
    if (!realTarget.startsWith(realRoot + path.sep)) return sendText(res, 403, 'Forbidden\n', method);
    const stat = await fs.promises.stat(realTarget);
    if (stat.isFile()) {
      const data = await fs.promises.readFile(realTarget);
      return sendFile(req, res, data, realTarget, isAsset ? IMMUTABLE : 'no-cache');
    }
  } catch {
    // not found: fall through
  }
  // Client-side routes: unknown navigations get the app shell.
  if (!isAsset && acceptsHtml(req)) return serveIndex(req, res, root);
  return sendText(res, 404, 'Not found\n', method);
}
