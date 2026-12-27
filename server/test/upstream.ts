// Throwaway upstream used by the proxy tests.

import type { IncomingMessage, ServerResponse } from 'node:http';
import zlib from 'node:zlib';

function readAll(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function echo(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readAll(req);
  const out = JSON.stringify({ method: req.method, url: req.url, rawHeaders: req.rawHeaders, bodyBase64: body.toString('base64') });
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(out);
}

export const zstdCompressSync = (zlib as unknown as { zstdCompressSync?: (b: Buffer) => Buffer }).zstdCompressSync;

export function targetHandler(req: IncomingMessage, res: ServerResponse): void {
  const u = new URL(req.url ?? '/', 'http://x');
  const p = u.pathname;
  if (p === '/echo') {
    void echo(req, res);
    return;
  }
  req.resume();
  if (p === '/cookies') {
    res.setHeader('Set-Cookie', ['a=1; Path=/', 'b=2; HttpOnly']);
    res.setHeader('X-Mixed-Case', 'yes');
    res.end('ok');
    return;
  }
  if (p === '/gzip' || p === '/br' || p === '/deflate' || p === '/zstd') {
    const plain = Buffer.from('hello compressed world '.repeat(200));
    const enc = p.slice(1);
    let data: Buffer;
    if (enc === 'gzip') data = zlib.gzipSync(plain);
    else if (enc === 'br') data = zlib.brotliCompressSync(plain);
    else if (enc === 'deflate') data = zlib.deflateSync(plain);
    else data = zstdCompressSync!(plain);
    res.writeHead(200, { 'Content-Encoding': enc, 'Content-Type': 'text/plain' });
    res.end(data);
    return;
  }
  if (p === '/bad-gzip') {
    res.writeHead(200, { 'Content-Encoding': 'gzip' });
    res.end('this is not gzip');
    return;
  }
  if (p === '/status') {
    const code = Number(u.searchParams.get('code'));
    res.writeHead(code, { 'Content-Type': 'text/plain' });
    res.end(`status ${code}`);
    return;
  }
  if (p === '/bytes') {
    const n = Number(u.searchParams.get('n'));
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    res.end(Buffer.alloc(n, 0x61));
    return;
  }
  if (p === '/redirect') {
    const code = Number(u.searchParams.get('code'));
    res.writeHead(code, { Location: u.searchParams.get('to') ?? '/' });
    res.end();
    return;
  }
  if (p === '/loop') {
    res.writeHead(302, { Location: '/loop' });
    res.end();
    return;
  }
  if (p === '/chain') {
    const n = Number(u.searchParams.get('n'));
    res.writeHead(302, { Location: n > 0 ? `/chain?n=${n - 1}` : '/echo' });
    res.end();
    return;
  }
  if (p === '/slow') {
    setTimeout(() => { if (!res.destroyed) res.end('late'); }, 3000).unref();
    return;
  }
  res.writeHead(404);
  res.end('nope');
}
