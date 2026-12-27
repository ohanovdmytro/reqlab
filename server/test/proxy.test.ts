// Port of legacy/test/proxy.test.js (all 31 tests). Differences from legacy are
// marked "NEW:" — they follow the new contract (hostname-only guard, /health version,
// web/dist static layout).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { ProxySuccess } from '../../shared/types.ts';
import {
  closeServer, encodeMeta, json, listen, pairs, proxyRaw, rawRequest, readAll, startApp, targetHandler, tmpDir, type TestApp,
} from './helpers.ts';
import { zstdCompressSync } from './upstream.ts';

let t: TestApp;
let appPort: number;
let target: http.Server;
let targetBase: string;
let other: http.Server;
let otherBase: string;
let distDir: string;
let secretRoot: string;

before(async () => {
  secretRoot = tmpDir('reqlab-static-');
  distDir = path.join(secretRoot, 'dist');
  fs.mkdirSync(path.join(distDir, 'css'), { recursive: true });
  fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><title>reqlab test</title>');
  fs.writeFileSync(path.join(distDir, 'app.js'), 'console.log(1)');
  fs.writeFileSync(path.join(distDir, 'css', 'site.css'), 'body{}');
  fs.writeFileSync(path.join(secretRoot, 'secret.txt'), 'TOP SECRET');

  t = await startApp({ webDist: distDir });
  appPort = t.port;
  target = http.createServer(targetHandler);
  targetBase = `http://127.0.0.1:${await listen(target)}`;
  other = http.createServer(targetHandler);
  otherBase = `http://127.0.0.1:${await listen(other)}`;
});

after(async () => {
  await Promise.all([t.stop(), closeServer(target), closeServer(other)]);
  fs.rmSync(secretRoot, { recursive: true, force: true });
});

async function proxy(meta: Record<string, unknown>, body?: string | Buffer, extra: Record<string, string> = {}): Promise<any> {
  const r = await proxyRaw(appPort, meta, body, extra);
  assert.equal(r.status, 200, `proxy HTTP status, body: ${JSON.stringify(r.env)}`);
  assert.match(String(r.headers['content-type']), /^application\/json/);
  return r.env;
}

const bodyOf = (env: ProxySuccess): Buffer => Buffer.from(env.bodyBase64, 'base64');
const echoed = (env: ProxySuccess): { method: string; url: string; rawHeaders: string[]; bodyBase64: string } =>
  JSON.parse(bodyOf(env).toString('utf8'));
const raw = (opts: Parameters<typeof rawRequest>[1]) => rawRequest(appPort, opts);

// ---------------------------------------------------------------------------

test('health endpoint', async () => {
  const r = await raw({ path: '/health' });
  assert.equal(r.status, 200);
  // NEW: includes the server version.
  assert.deepEqual(json(r), { ok: true, version: t.app.config.version });
});

test('method, headers (case + duplicates) and body are forwarded verbatim', async () => {
  const env = await proxy({
    url: `${targetBase}/echo?x=1&y=two`,
    method: 'PATCH',
    headers: [['X-Custom', 'One'], ['x-custom', 'two'], ['Content-Type', 'text/plain'], ['X-Empty', '']],
  }, 'hello body');
  assert.equal(env.ok, true);
  assert.equal(env.status, 200);
  assert.equal(env.statusText, 'OK');
  assert.equal(env.httpVersion, '1.1');
  assert.equal(env.finalUrl, `${targetBase}/echo?x=1&y=two`);
  assert.deepEqual(env.redirects, []);
  assert.equal(typeof env.timings.totalMs, 'number');
  assert.equal(typeof env.timings.ttfbMs, 'number');
  assert.equal(env.dialedUrl, undefined, 'no dialedUrl without a localhost alias');
  const e = echoed(env);
  assert.equal(e.method, 'PATCH');
  assert.equal(e.url, '/echo?x=1&y=two');
  assert.equal(Buffer.from(e.bodyBase64, 'base64').toString(), 'hello body');
  const h = pairs(e.rawHeaders);
  assert.deepEqual(h.filter(([k]) => k.toLowerCase() === 'x-custom'), [['X-Custom', 'One'], ['x-custom', 'two']]);
  assert.deepEqual(h.find(([k]) => k === 'Content-Length'), ['Content-Length', '10']);
  assert.deepEqual(h.find(([k]) => k === 'X-Empty'), ['X-Empty', '']);
  assert.ok(h.find(([k]) => k === 'Host'), 'Host added when absent');
  assert.equal(h.find(([k]) => k.toLowerCase() === 'accept-encoding'), undefined, 'no Accept-Encoding added');
  assert.equal(h.find(([k]) => k.toLowerCase() === 'user-agent'), undefined, 'no User-Agent added');
});

test('GET and DELETE may carry a body; caller Host/Content-Length respected', async () => {
  for (const method of ['GET', 'DELETE']) {
    const env = await proxy({ url: `${targetBase}/echo`, method, headers: [['Host', 'custom.example']] }, '{"a":1}');
    const e = echoed(env);
    assert.equal(e.method, method);
    assert.equal(Buffer.from(e.bodyBase64, 'base64').toString(), '{"a":1}');
    const h = pairs(e.rawHeaders);
    assert.deepEqual(h.filter(([k]) => k.toLowerCase() === 'host'), [['Host', 'custom.example']]);
  }
  const env = await proxy({ url: `${targetBase}/echo`, method: 'GET', headers: [] });
  const h = pairs(echoed(env).rawHeaders);
  assert.equal(h.find(([k]) => k.toLowerCase() === 'content-length'), undefined, 'bodiless GET gets no Content-Length');
});

test('binary body round-trips byte for byte (2 MB)', async () => {
  const bin = crypto.randomBytes(2 * 1024 * 1024);
  const env = await proxy({ url: `${targetBase}/echo`, method: 'PUT', headers: [['Content-Type', 'application/octet-stream']] }, bin);
  const e = echoed(env);
  assert.ok(Buffer.from(e.bodyBase64, 'base64').equals(bin));
});

test('duplicate Set-Cookie and header casing preserved in response', async () => {
  const env = await proxy({ url: `${targetBase}/cookies`, method: 'GET', headers: [] });
  assert.equal(env.ok, true);
  const cookies = env.headers.filter(([k]: [string, string]) => k.toLowerCase() === 'set-cookie').map(([, v]: [string, string]) => v);
  assert.deepEqual(cookies, ['a=1; Path=/', 'b=2; HttpOnly']);
  assert.ok(env.headers.some(([k, v]: [string, string]) => k === 'X-Mixed-Case' && v === 'yes'));
  assert.equal(bodyOf(env).toString(), 'ok');
});

for (const enc of ['gzip', 'br', 'deflate', ...(typeof zstdCompressSync === 'function' ? ['zstd'] : [])]) {
  test(`${enc} response is decompressed`, async () => {
    const env = await proxy({ url: `${targetBase}/${enc}`, method: 'GET', headers: [] });
    assert.equal(env.ok, true);
    const expected = Buffer.from('hello compressed world '.repeat(200));
    assert.ok(bodyOf(env).equals(expected));
    assert.equal(env.bodySize, expected.length);
    assert.ok(env.wireSize > 0 && env.wireSize < env.bodySize, `wireSize ${env.wireSize} < bodySize ${env.bodySize}`);
    assert.equal(env.truncated, false);
    assert.ok(env.headers.some(([k, v]: [string, string]) => k.toLowerCase() === 'content-encoding' && v === enc));
  });
}

test('undecodable body is returned raw', async () => {
  const env = await proxy({ url: `${targetBase}/bad-gzip`, method: 'GET', headers: [] });
  assert.equal(env.ok, true);
  assert.equal(bodyOf(env).toString(), 'this is not gzip');
  assert.equal(env.bodySize, env.wireSize);
});

test('non-2xx is a success envelope', async () => {
  for (const code of [404, 500]) {
    const env = await proxy({ url: `${targetBase}/status?code=${code}`, method: 'GET', headers: [] });
    assert.equal(env.ok, true);
    assert.equal(env.status, code);
    assert.equal(bodyOf(env).toString(), `status ${code}`);
  }
});

test('redirects followed by default, relative Location resolved, hops recorded', async () => {
  const env = await proxy({ url: `${targetBase}/redirect?code=302&to=/echo`, method: 'GET', headers: [] });
  assert.equal(env.ok, true);
  assert.equal(env.status, 200);
  assert.equal(env.finalUrl, `${targetBase}/echo`);
  assert.deepEqual(env.redirects, [{ status: 302, url: `${targetBase}/redirect?code=302&to=/echo`, location: `${targetBase}/echo` }]);
});

test('redirects not followed when followRedirects is false', async () => {
  const env = await proxy({ url: `${targetBase}/redirect?code=302&to=/echo`, method: 'GET', headers: [], followRedirects: false });
  assert.equal(env.ok, true);
  assert.equal(env.status, 302);
  assert.deepEqual(env.redirects, []);
  assert.ok(env.headers.some(([k, v]: [string, string]) => k === 'Location' && v === '/echo'));
});

test('303 after POST switches to GET and drops body + content headers', async () => {
  const env = await proxy({
    url: `${targetBase}/redirect?code=303&to=/echo`,
    method: 'POST',
    headers: [['Content-Type', 'application/json'], ['X-Keep', 'yes']],
  }, '{"x":1}');
  const e = echoed(env);
  assert.equal(e.method, 'GET');
  assert.equal(e.bodyBase64, '');
  const h = pairs(e.rawHeaders);
  assert.equal(h.find(([k]) => k.toLowerCase() === 'content-type'), undefined);
  assert.equal(h.find(([k]) => k.toLowerCase() === 'content-length'), undefined);
  assert.deepEqual(h.find(([k]) => k === 'X-Keep'), ['X-Keep', 'yes']);
  assert.equal(env.redirects[0].status, 303);
});

test('302 after POST switches to GET', async () => {
  const env = await proxy({ url: `${targetBase}/redirect?code=302&to=/echo`, method: 'POST', headers: [] }, 'data');
  assert.equal(echoed(env).method, 'GET');
});

test('307 and 308 keep method and body', async () => {
  for (const code of [307, 308]) {
    const env = await proxy({ url: `${targetBase}/redirect?code=${code}&to=/echo`, method: 'POST', headers: [['Content-Type', 'text/plain']] }, 'keep me');
    const e = echoed(env);
    assert.equal(e.method, 'POST');
    assert.equal(Buffer.from(e.bodyBase64, 'base64').toString(), 'keep me');
  }
});

test('cross-origin redirect drops Authorization and Cookie', async () => {
  const to = encodeURIComponent(`${otherBase}/echo`);
  const env = await proxy({
    url: `${targetBase}/redirect?code=302&to=${to}`,
    method: 'GET',
    headers: [['Authorization', 'Bearer s3cret'], ['Cookie', 'sid=1'], ['X-Other', 'kept']],
  });
  assert.equal(env.finalUrl, `${otherBase}/echo`);
  const h = pairs(echoed(env).rawHeaders).map(([k, v]) => [k.toLowerCase(), v]);
  assert.equal(h.find(([k]) => k === 'authorization'), undefined);
  assert.equal(h.find(([k]) => k === 'cookie'), undefined);
  assert.deepEqual(h.find(([k]) => k === 'x-other'), ['x-other', 'kept']);
  assert.deepEqual(h.find(([k]) => k === 'host'), ['host', new URL(otherBase).host]);
});

test('same-origin redirect keeps Authorization', async () => {
  const env = await proxy({ url: `${targetBase}/redirect?code=302&to=/echo`, method: 'GET', headers: [['Authorization', 'Bearer s3cret']] });
  const h = pairs(echoed(env).rawHeaders);
  assert.deepEqual(h.find(([k]) => k === 'Authorization'), ['Authorization', 'Bearer s3cret']);
});

test('10 redirects allowed, 11th fails with TOO_MANY_REDIRECTS', async () => {
  const ok = await proxy({ url: `${targetBase}/chain?n=9`, method: 'GET', headers: [] });
  assert.equal(ok.ok, true);
  assert.equal(ok.redirects.length, 10);
  const env = await proxy({ url: `${targetBase}/loop`, method: 'GET', headers: [] });
  assert.equal(env.ok, false);
  assert.equal(env.error.code, 'TOO_MANY_REDIRECTS');
  assert.equal(typeof env.timings.totalMs, 'number');
});

test('timeout produces TIMEOUT error envelope', async () => {
  const env = await proxy({ url: `${targetBase}/slow`, method: 'GET', headers: [], timeoutMs: 200 });
  assert.equal(env.ok, false);
  assert.equal(env.error.code, 'TIMEOUT');
  assert.ok(env.timings.totalMs >= 190 && env.timings.totalMs < 2000, `totalMs=${env.timings.totalMs}`);
});

test('connection refused produces ECONNREFUSED envelope', async () => {
  const tmp = http.createServer();
  const port = await listen(tmp);
  await closeServer(tmp);
  const env = await proxy({ url: `http://127.0.0.1:${port}/`, method: 'GET', headers: [] });
  assert.equal(env.ok, false);
  assert.equal(env.error.code, 'ECONNREFUSED');
  assert.equal(typeof env.error.message, 'string');
});

test('DNS failure produces ENOTFOUND (or EAI_AGAIN) envelope', async () => {
  const env = await proxy({ url: 'http://reqlab-does-not-exist.invalid/', method: 'GET', headers: [], timeoutMs: 10000 });
  assert.equal(env.ok, false);
  assert.ok(['ENOTFOUND', 'EAI_AGAIN'].includes(env.error.code), env.error.code);
});

test('bad meta and bad URL', async () => {
  // missing header
  let r = await raw({ method: 'POST', path: '/proxy' });
  assert.equal(r.status, 200);
  assert.equal(json(r).error.code, 'BAD_META');
  // not base64
  r = await raw({ method: 'POST', path: '/proxy', headers: { 'x-reqlab-meta': '%%%not base64%%%' } });
  assert.equal(json(r).error.code, 'BAD_META');
  // base64 of non-JSON
  r = await raw({ method: 'POST', path: '/proxy', headers: { 'x-reqlab-meta': Buffer.from('{nope').toString('base64') } });
  assert.equal(json(r).error.code, 'BAD_META');
  // wrong field types
  let env = await proxy({ url: `${targetBase}/echo`, method: 'GET', headers: 'x' });
  assert.equal(env.error.code, 'BAD_META');
  env = await proxy({ url: `${targetBase}/echo`, method: 'GET', headers: [], timeoutMs: 'soon' });
  assert.equal(env.error.code, 'BAD_META');
  // NEW: invalid history payload
  env = await proxy({ url: `${targetBase}/echo`, method: 'GET', headers: [], history: { request: { method: 'GET' } } });
  assert.equal(env.error.code, 'BAD_META');
  assert.match(env.error.message, /history/);
  // bad URLs
  env = await proxy({ url: 'not a url', method: 'GET', headers: [] });
  assert.equal(env.ok, false);
  assert.equal(env.error.code, 'BAD_URL');
  env = await proxy({ url: 'ftp://example.com/file', method: 'GET', headers: [] });
  assert.equal(env.error.code, 'BAD_URL');
  // invalid header name surfaces Node's code
  env = await proxy({ url: `${targetBase}/echo`, method: 'GET', headers: [['Bad Header', 'x']] });
  assert.equal(env.ok, false);
  assert.equal(env.error.code, 'ERR_INVALID_HTTP_TOKEN');
});

test('meta with non-ASCII (UTF-8) header value decodes correctly', async () => {
  const env = await proxy({ url: `${targetBase}/echo?q=${encodeURIComponent('ü')}`, method: 'GET', headers: [] });
  assert.equal(env.ok, true);
  assert.equal(echoed(env).url, '/echo?q=%C3%BC');
});

test('declared body over 100 MB is rejected with BODY_TOO_LARGE', async () => {
  const r = await new Promise<{ status: number; body: Buffer }>((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port: appPort, method: 'POST', path: '/proxy', agent: false,
      headers: { 'x-reqlab-meta': encodeMeta({ url: `${targetBase}/echo`, method: 'POST', headers: [] }), 'Content-Length': String(100 * 1024 * 1024 + 1) },
    }, async (res) => resolve({ status: res.statusCode ?? 0, body: await readAll(res) }));
    req.on('error', reject);
    req.write('x'); // never finish; server must answer anyway
  });
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.body.toString()).error.code, 'BODY_TOO_LARGE');
});

test('Host header guard (DNS rebinding)', async () => {
  const meta = encodeMeta({ url: `${targetBase}/echo`, method: 'GET', headers: [] });
  for (const host of [`evil.example:${appPort}`, 'evil.example', `localhost.evil.example:${appPort}`, `reqlab.local.evil.example`, 'local host', 'user@localhost']) {
    const r = await raw({ method: 'POST', path: '/proxy', headers: { Host: host, 'x-reqlab-meta': meta } });
    assert.equal(r.status, 403, host);
    assert.equal(json(r).error.code, 'FORBIDDEN');
  }
  // NEW: hostnames are compared without the port, and REQLAB_HOSTS names are accepted.
  for (const host of [`localhost:${appPort}`, `127.0.0.1:${appPort}`, `[::1]:${appPort}`, `127.0.0.1:${appPort + 1}`, 'localhost', 'reqlab.localhost', 'REQLAB.LOCAL:443']) {
    const r = await raw({ method: 'POST', path: '/proxy', headers: { Host: host, 'x-reqlab-meta': meta } });
    assert.equal(r.status, 200, host);
    assert.equal(json(r).ok, true);
  }
});

test('Origin guard and no CORS headers', async () => {
  const meta = encodeMeta({ url: `${targetBase}/echo`, method: 'GET', headers: [] });
  for (const origin of ['http://evil.example', `http://localhost.evil.example:${appPort}`, 'null', `ftp://localhost:${appPort}`, 'file://']) {
    const r = await raw({ method: 'POST', path: '/proxy', headers: { Origin: origin, 'x-reqlab-meta': meta } });
    assert.equal(r.status, 403, origin);
    assert.equal(json(r).error.code, 'FORBIDDEN');
    assert.ok(!Object.keys(r.headers).some((k) => k.startsWith('access-control-')));
  }
  // NEW: any port and http or https, as long as the hostname is allowed (e.g. the Vite dev server).
  for (const origin of [`http://localhost:${appPort}`, `http://127.0.0.1:${appPort}`, `http://localhost:${appPort + 1}`, 'https://reqlab.local']) {
    const r = await raw({ method: 'POST', path: '/proxy', headers: { Origin: origin, 'x-reqlab-meta': meta } });
    assert.equal(r.status, 200, origin);
    assert.ok(!Object.keys(r.headers).some((k) => k.startsWith('access-control-')));
  }
  const pre = await raw({
    method: 'OPTIONS', path: '/proxy',
    headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-reqlab-meta' },
  });
  assert.equal(pre.status, 403);
  assert.ok(!Object.keys(pre.headers).some((k) => k.startsWith('access-control-')));
});

test('static: index served with no-store, assets with content types', async () => {
  for (const p of ['/', '/index.html']) {
    const r = await raw({ path: p });
    assert.equal(r.status, 200);
    assert.match(String(r.headers['content-type']), /^text\/html/);
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.match(r.body.toString(), /reqlab test/);
  }
  // edits show up without restart
  fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><title>edited</title>');
  assert.match((await raw({ path: '/' })).body.toString(), /edited/);

  let r = await raw({ path: '/app.js' });
  assert.equal(r.status, 200);
  assert.match(String(r.headers['content-type']), /^text\/javascript/);
  r = await raw({ path: '/css/site.css?v=1' });
  assert.equal(r.status, 200);
  assert.match(String(r.headers['content-type']), /^text\/css/);
  r = await raw({ path: '/missing.js' });
  assert.equal(r.status, 404);
  r = await raw({ path: '/css' });
  assert.equal(r.status, 404);
});

test('static: path traversal attempts never escape web/dist', async () => {
  for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/css/../../secret.txt', '/..%2fsecret.txt', '/%2e%2e%5csecret.txt', '/%00', '/assets/..%2f..%2fsecret.txt']) {
    for (const accept of [undefined, 'text/html']) {
      const r = await raw({ path: p, headers: accept ? { Accept: accept } : {} });
      assert.ok([200, 400, 403, 404].includes(r.status), `${p} -> ${r.status}`);
      assert.doesNotMatch(r.body.toString(), /TOP SECRET/, p);
    }
  }
});

test('static: missing web/dist gives a plain 404 explaining how to build', async () => {
  const empty = await startApp(); // its webDist does not exist
  try {
    const r = await rawRequest(empty.port, { path: '/' });
    assert.equal(r.status, 404);
    assert.match(String(r.headers['content-type']), /^text\/plain/);
    assert.match(r.body.toString(), /isn't built yet/);
    assert.match(r.body.toString(), /npm run build/);
  } finally {
    await empty.stop();
  }
});

test('server binds to 127.0.0.1 only', () => {
  assert.equal((t.app.server.address() as { address: string }).address, '127.0.0.1');
  assert.equal(t.app.config.host, '127.0.0.1');
});
