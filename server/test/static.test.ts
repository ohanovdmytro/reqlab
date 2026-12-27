// SPA serving beyond the legacy static tests (which live in proxy.test.ts).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { rawRequest, startApp, tmpDir, type TestApp } from './helpers.ts';

let t: TestApp;
let root: string;

before(async () => {
  root = tmpDir('reqlab-dist-');
  const dist = path.join(root, 'dist');
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>spa</title>');
  fs.writeFileSync(path.join(dist, 'assets', 'index-abc123.js'), 'export{}');
  fs.writeFileSync(path.join(dist, 'favicon.svg'), '<svg/>');
  t = await startApp({ webDist: dist });
});
after(async () => {
  await t.stop();
  fs.rmSync(root, { recursive: true, force: true });
});

const get = (p: string, headers: Record<string, string> = {}, method = 'GET') => rawRequest(t.port, { path: p, headers, method });

test('hashed assets get a long immutable cache, other files no-cache', async () => {
  let r = await get('/assets/index-abc123.js');
  assert.equal(r.status, 200);
  assert.equal(r.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.match(String(r.headers['content-type']), /^text\/javascript/);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  r = await get('/favicon.svg');
  assert.equal(r.headers['cache-control'], 'no-cache');
  assert.equal(r.headers['content-type'], 'image/svg+xml');
});

test('SPA fallback: unknown HTML navigations get index.html (no-store); others 404', async () => {
  let r = await get('/collections/123', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' });
  assert.equal(r.status, 200);
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.match(r.body.toString(), /<title>spa<\/title>/);
  r = await get('/collections/123');
  assert.equal(r.status, 404);
  r = await get('/assets/missing.js', { Accept: 'text/html' });
  assert.equal(r.status, 404, 'missing assets never fall back');
  r = await get('/missing.png', { Accept: 'image/png' });
  assert.equal(r.status, 404);
});

test('HEAD works and sends no body; other methods are 405', async () => {
  let r = await get('/', {}, 'HEAD');
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 0);
  assert.ok(Number(r.headers['content-length']) > 0);
  r = await get('/', {}, 'POST');
  assert.equal(r.status, 405);
});
