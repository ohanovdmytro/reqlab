import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { api, rawRequest, startApp, type TestApp } from './helpers.ts';

let t: TestApp;
before(async () => { t = await startApp({ allowedHosts: ['localhost', '127.0.0.1', '::1', 'reqlab.localhost', 'custom.test'] }); });
after(() => t.stop());

const noCors = (headers: Record<string, unknown>): void => {
  assert.ok(!Object.keys(headers).some((k) => k.startsWith('access-control-')), 'no Access-Control-* headers');
};

test('API: foreign Host is rejected with ApiError 403; allowed hostnames on any port pass', async () => {
  for (const host of ['evil.example', `evil.example:${t.port}`, 'reqlab.local']) {
    const r = await api(t.port, 'GET', '/api/bootstrap', undefined, { Host: host });
    assert.equal(r.status, 403, host);
    assert.equal(r.body.error.code, 'FORBIDDEN');
    noCors(r.headers);
  }
  for (const host of ['localhost', 'localhost:1', `[::1]:${t.port}`, 'custom.test:8089', 'reqlab.localhost']) {
    const r = await api(t.port, 'GET', '/api/bootstrap', undefined, { Host: host });
    assert.equal(r.status, 200, host);
  }
});

test('API: request without a Host header is rejected', async () => {
  const reply = await new Promise<string>((resolve, reject) => {
    const sock = net.connect(t.port, '127.0.0.1', () => sock.end('GET /api/bootstrap HTTP/1.0\r\n\r\n'));
    let data = '';
    sock.on('data', (c) => { data += c.toString(); });
    sock.on('end', () => resolve(data));
    sock.on('error', reject);
  });
  assert.match(reply, /^HTTP\/1\.\d 403/);
});

test('API: Origin must be http(s) with an allowed hostname', async () => {
  for (const origin of ['http://evil.example', 'null', 'chrome-extension://abc', 'http://localhost.evil.example', 'http://localhost/path']) {
    const r = await api(t.port, 'GET', '/api/bootstrap', undefined, { Origin: origin });
    assert.equal(r.status, 403, origin);
    assert.equal(r.body.error.code, 'FORBIDDEN');
    noCors(r.headers);
  }
  for (const origin of ['http://localhost:5173', 'https://custom.test', 'http://127.0.0.1:1', 'http://[::1]:5050']) {
    const r = await api(t.port, 'GET', '/api/bootstrap', undefined, { Origin: origin });
    assert.equal(r.status, 200, origin);
    noCors(r.headers);
  }
});

test('API: OPTIONS is always 403 without CORS headers', async () => {
  for (const p of ['/api/bootstrap', '/api/collections', '/api/nope', '/proxy']) {
    const r = await rawRequest(t.port, {
      method: 'OPTIONS', path: p,
      headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'content-type' },
    });
    assert.equal(r.status, 403, p);
    noCors(r.headers);
  }
});

test('API: mutations require Content-Type: application/json (415), bodiless DELETE exempt', async () => {
  for (const [method, p] of [['POST', '/api/collections'], ['PUT', '/api/settings'], ['PATCH', '/api/collections/x'], ['PUT', '/api/tabs']] as const) {
    for (const ct of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x']) {
      const headers: Record<string, string> = ct ? { 'Content-Type': ct } : {};
      const r = await rawRequest(t.port, { method, path: p, headers, body: '{"name":"x"}' });
      assert.equal(r.status, 415, `${method} ${p} ${ct}`);
      assert.equal(JSON.parse(r.body.toString()).error.code, 'UNSUPPORTED_MEDIA_TYPE');
    }
  }
  // charset parameter is fine
  let r = await rawRequest(t.port, { method: 'POST', path: '/api/collections', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: '{"name":"ok"}' });
  assert.equal(r.status, 200);
  // DELETE without body: no Content-Type needed
  r = await rawRequest(t.port, { method: 'DELETE', path: '/api/history' });
  assert.equal(r.status, 200);
  // DELETE with a body must be JSON
  r = await rawRequest(t.port, { method: 'DELETE', path: '/api/history', headers: { 'Content-Type': 'text/plain', 'Content-Length': '1' }, body: 'x' });
  assert.equal(r.status, 415);
  // GET needs no Content-Type
  r = await rawRequest(t.port, { path: '/api/collections' });
  assert.equal(r.status, 200);
});

test('/health and static are not guarded', async () => {
  const r = await rawRequest(t.port, { path: '/health', headers: { Host: 'evil.example' } });
  assert.equal(r.status, 200);
});
