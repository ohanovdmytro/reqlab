import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Bootstrap, Environment, WorkspaceExport } from '../../shared/types.ts';
import { api, sampleRequest, startApp, type TestApp } from './helpers.ts';

let a: TestApp;
let b: TestApp;
before(async () => { [a, b] = await Promise.all([startApp(), startApp()]); });
after(async () => { await Promise.all([a.stop(), b.stop()]); });

async function seed(t: TestApp): Promise<void> {
  const call = (m: string, p: string, body?: unknown) => api(t.port, m, p, body);
  await call('POST', '/api/collections', { id: 'c1', name: 'One' });
  await call('POST', '/api/collections', { id: 'c2', name: 'Two' });
  await call('POST', '/api/requests', { id: 'r1', collectionId: 'c1', name: 'R1', request: sampleRequest() });
  await call('POST', '/api/requests', { id: 'r2', collectionId: 'c1', name: 'R2', request: sampleRequest({ method: 'DELETE' }) });
  await call('POST', '/api/requests', { id: 'r3', collectionId: 'c2', name: 'R3', request: sampleRequest({ url: 'http://three' }) });
  await call('POST', '/api/environments', { id: 'e1', name: 'Dev', variables: [{ id: 'v', key: 'k', value: 'v', enabled: true, secret: true }] });
  await call('POST', '/api/history', {
    request: sampleRequest(), method: 'GET', url: 'https://h',
    response: { ok: true, status: 200, statusText: 'OK', httpVersion: '1.1', headers: [], bodyBase64: 'aGk=', bodySize: 2, wireSize: 2, truncated: false, finalUrl: 'https://h', redirects: [], timings: { totalMs: 1 } },
  });
}

test('export -> import (replace) round trip into a fresh workspace, with history', async () => {
  await seed(a);
  const exp = (await api<WorkspaceExport>(a.port, 'GET', '/api/export?history=true')).body;
  assert.equal(exp.format, 'reqlab-workspace');
  assert.equal(exp.version, 1);
  assert.equal(typeof exp.exportedAt, 'number');
  assert.deepEqual(exp.collections.map((c) => [c.id, c.requests.map((r) => r.id)]), [['c1', ['r1', 'r2']], ['c2', ['r3']]]);
  assert.equal(exp.history?.length, 1);

  const noHist = (await api<WorkspaceExport>(a.port, 'GET', '/api/export')).body;
  assert.equal(noHist.history, undefined, 'history only on request');

  // b has unrelated data that replace must wipe
  await api(b.port, 'POST', '/api/collections', { id: 'old', name: 'Old' });
  await api(b.port, 'POST', '/api/environments', { id: 'old-env', name: 'Old' });
  const res = await api<Bootstrap>(b.port, 'POST', '/api/import?mode=replace', exp);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.collections, exp.collections);
  assert.deepEqual(res.body.environments, exp.environments);
  assert.equal(res.body.history.items.length, 1);
  assert.equal(res.body.history.items[0]!.id, exp.history![0]!.id);
  const again = (await api<WorkspaceExport>(b.port, 'GET', '/api/export?history=1')).body;
  assert.deepEqual({ ...again, exportedAt: 0 }, { ...exp, exportedAt: 0 });
});

test('import merge upserts by id and keeps everything else', async () => {
  const exp = (await api<WorkspaceExport>(a.port, 'GET', '/api/export')).body;
  // change b: rename c1 locally, add a local-only collection
  await api(b.port, 'PATCH', '/api/collections/c1', { name: 'Local name' });
  await api(b.port, 'POST', '/api/collections', { id: 'local', name: 'Local only' });
  await api(b.port, 'POST', '/api/requests', { id: 'r-local', collectionId: 'c1', name: 'Local req', request: sampleRequest() });

  // incoming: c1 renamed, r3 moved into c1, new env
  const c1 = exp.collections.find((c) => c.id === 'c1')!;
  const c2 = exp.collections.find((c) => c.id === 'c2')!;
  const incoming: WorkspaceExport = {
    ...exp,
    collections: [{ ...c1, name: 'Imported name', requests: [...c1.requests, { ...c2.requests[0]!, collectionId: 'c1' }] }],
    environments: [{ id: 'e2', name: 'New', variables: [], sortOrder: 5, createdAt: 1, updatedAt: 2 }],
  };
  const res = (await api<Bootstrap>(b.port, 'POST', '/api/import?mode=merge', incoming)).body;
  const byId = new Map(res.collections.map((c) => [c.id, c]));
  assert.equal(byId.get('c1')!.name, 'Imported name');
  assert.deepEqual(byId.get('c1')!.requests.map((r) => r.id).sort(), ['r-local', 'r1', 'r2', 'r3']);
  assert.deepEqual(byId.get('c2')!.requests, [], 'r3 moved to c1');
  assert.ok(byId.has('local'));
  assert.deepEqual(res.environments.map((e: Environment) => e.id).sort(), ['e1', 'e2']);
  assert.equal(res.history.items.length, 1, 'merge without history leaves history alone');

  // default mode is merge
  const def = await api<Bootstrap>(b.port, 'POST', '/api/import', { ...exp, collections: [], environments: [] });
  assert.equal(def.status, 200);
  assert.ok(def.body.collections.some((c) => c.id === 'local'));
});

test('replace without history keeps history; validation errors', async () => {
  const exp = (await api<WorkspaceExport>(a.port, 'GET', '/api/export')).body;
  const res = (await api<Bootstrap>(b.port, 'POST', '/api/import?mode=replace', exp)).body;
  assert.deepEqual(res.collections.map((c) => c.id), ['c1', 'c2']);
  assert.equal(res.history.items.length, 1);

  const bad = async (body: unknown, qs = 'mode=merge') => api(b.port, 'POST', `/api/import?${qs}`, body);
  let r = await bad({ ...exp, format: 'postman' });
  assert.equal(r.status, 400);
  assert.match(r.body.error.message, /format/);
  r = await bad({ ...exp, version: 2 });
  assert.match(r.body.error.message, /version is unsupported/);
  r = await bad(exp, 'mode=overwrite');
  assert.match(r.body.error.message, /mode must be/);
  r = await bad({ ...exp, collections: [{ id: 'x', name: 'x' }] });
  assert.match(r.body.error.message, /collections\[0\]\.sortOrder/);
  r = await bad({ ...exp, collections: [...exp.collections, exp.collections[0]] });
  assert.match(r.body.error.message, /duplicate id "c1"/);
  r = await bad({ ...exp, history: [{ id: 'h' }] }, 'mode=replace');
  assert.equal(r.status, 400);
  // nothing changed by the failed imports
  const now = (await api<Bootstrap>(b.port, 'GET', '/api/bootstrap')).body;
  assert.deepEqual(now.collections.map((c) => c.id), ['c1', 'c2']);
  assert.equal(now.history.items.length, 1);
});
