// Localhost alias: loopback URLs dial REQLAB_LOCALHOST_ALIAS instead, keeping Host.
// The upstream listens on 127.0.0.1 only; the alias is "127.0.0.1", so a request to
// http://[::1]:<port>/ only succeeds if it was really rewritten.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { Bootstrap } from '../../shared/types.ts';
import { resolveDialTarget } from '../src/proxy/alias.ts';
import { api, closeServer, listen, pairs, proxyRaw, startApp, targetHandler, type TestApp } from './helpers.ts';

let t: TestApp;
let target: http.Server;
let port: number;

before(async () => {
  t = await startApp({ localhostAlias: '127.0.0.1' });
  target = http.createServer(targetHandler);
  port = await listen(target);
});
after(async () => {
  await Promise.all([t.stop(), closeServer(target)]);
});

const echoedHeaders = (env: any): [string, string][] => pairs(JSON.parse(Buffer.from(env.bodyBase64, 'base64').toString()).rawHeaders);

test('resolveDialTarget rewrites only loopback names', () => {
  const alias = 'host.docker.internal';
  for (const u of ['http://localhost:3000/a?b=1', 'http://127.0.0.1:3000/a?b=1', 'http://[::1]:3000/a?b=1', 'http://0.0.0.0:3000/a?b=1', 'http://LOCALHOST:3000/a?b=1']) {
    const d = resolveDialTarget(new URL(u), alias);
    assert.deepEqual(d, { hostname: alias, port: 3000, rewritten: true, dialedUrl: 'http://host.docker.internal:3000/a?b=1' }, u);
  }
  assert.equal(resolveDialTarget(new URL('https://localhost/x'), alias).port, 443);
  for (const u of ['http://example.com/', 'http://10.0.0.1:3000/', 'http://localhost.example.com/', 'http://127.0.0.2/']) {
    assert.equal(resolveDialTarget(new URL(u), alias).rewritten, false, u);
  }
  assert.equal(resolveDialTarget(new URL('http://localhost:1/'), null).rewritten, false);
  assert.equal(resolveDialTarget(new URL('http://localhost:1/'), 'fd00::1').dialedUrl, 'http://[fd00::1]:1/');
});

test('server info exposes the alias', async () => {
  const b = (await api<Bootstrap>(t.port, 'GET', '/api/bootstrap')).body;
  assert.equal(b.server.localhostAlias, '127.0.0.1');
});

test('loopback request dials the alias, Host keeps the original, dialedUrl reported', async () => {
  for (const host of ['localhost', '[::1]', '0.0.0.0']) {
    const url = `http://${host}:${port}/echo?x=1`;
    const { env } = await proxyRaw(t.port, { url, method: 'GET', headers: [] });
    assert.equal(env.ok, true, JSON.stringify(env));
    assert.equal(env.finalUrl, url);
    assert.equal(env.dialedUrl, `http://127.0.0.1:${port}/echo?x=1`);
    assert.deepEqual(echoedHeaders(env).filter(([k]) => k.toLowerCase() === 'host'), [['Host', `${host}:${port}`]]);
  }
});

test('caller-set Host wins; non-loopback URLs are not rewritten', async () => {
  let { env } = await proxyRaw(t.port, { url: `http://localhost:${port}/echo`, method: 'GET', headers: [['Host', 'api.test']] });
  assert.deepEqual(echoedHeaders(env).filter(([k]) => k.toLowerCase() === 'host'), [['Host', 'api.test']]);
  assert.equal(env.dialedUrl, `http://127.0.0.1:${port}/echo`);

  // 127.0.0.1 is itself loopback, so use the alias-free check via a refused port on a non-loopback-looking name
  ({ env } = await proxyRaw(t.port, { url: 'http://reqlab-does-not-exist.invalid/', method: 'GET', headers: [], timeoutMs: 10000 }));
  assert.equal(env.ok, false);
  assert.doesNotMatch(env.error.message, /localhost alias/);
});

test('redirects to localhost are dialled via the alias too', async () => {
  const to = encodeURIComponent(`http://localhost:${port}/echo`);
  const { env } = await proxyRaw(t.port, { url: `http://[::1]:${port}/redirect?code=302&to=${to}`, method: 'GET', headers: [] });
  assert.equal(env.ok, true, JSON.stringify(env));
  assert.equal(env.finalUrl, `http://localhost:${port}/echo`);
  assert.equal(env.dialedUrl, `http://127.0.0.1:${port}/echo`);
  assert.deepEqual(env.redirects.map((r: any) => r.status), [302]);
  assert.deepEqual(echoedHeaders(env).filter(([k]) => k.toLowerCase() === 'host'), [['Host', `localhost:${port}`]]);
});

test('errors mention the alias', async () => {
  const dead = http.createServer();
  const deadPort = await listen(dead);
  await closeServer(dead);
  const { env } = await proxyRaw(t.port, { url: `http://localhost:${deadPort}/`, method: 'GET', headers: [] });
  assert.equal(env.ok, false);
  assert.equal(env.error.code, 'ECONNREFUSED');
  assert.match(env.error.message, new RegExp(`localhost:${deadPort}.*127\\.0\\.0\\.1:${deadPort} via the localhost alias`));

  const t2 = await startApp({ localhostAlias: 'reqlab-alias.invalid' });
  try {
    const r = await proxyRaw(t2.port, { url: `http://localhost:${port}/`, method: 'GET', headers: [], timeoutMs: 10000 });
    assert.equal(r.env.ok, false);
    assert.ok(['ENOTFOUND', 'EAI_AGAIN'].includes(r.env.error.code));
    assert.match(r.env.error.message, /reqlab-alias\.invalid/);
  } finally {
    await t2.stop();
  }
});
