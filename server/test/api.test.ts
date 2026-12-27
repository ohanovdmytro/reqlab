import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Bootstrap, Collection, CollectionWithRequests, Environment, SavedRequest, Settings, TabState } from '../../shared/types.ts';
import { api, rawRequest, sampleRequest, startApp, type TestApp } from './helpers.ts';

let t: TestApp;
before(async () => { t = await startApp({ localhostAlias: null }); });
after(() => t.stop());

const call = <T = any>(method: string, p: string, body?: unknown) => api<T>(t.port, method, p, body);

function assertApiError(r: { status: number; body: any }, status: number, code?: string, msg?: RegExp): void {
  assert.equal(r.status, status, JSON.stringify(r.body));
  assert.equal(typeof r.body.error.code, 'string');
  assert.equal(typeof r.body.error.message, 'string');
  if (code) assert.equal(r.body.error.code, code);
  if (msg) assert.match(r.body.error.message, msg);
}

test('bootstrap on an empty database returns defaults', async () => {
  const r = await call<Bootstrap>('GET', '/api/bootstrap');
  assert.equal(r.status, 200);
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.deepEqual(r.body.settings, {
    theme: 'system', layout: 'stacked', sendMode: 'proxy', sidebarWidth: 280, sidebarCollapsed: false, splitRatio: 0.45,
    activeEnvironmentId: null, activeTabId: null, historyLimit: 500, historyMaxBodyBytes: 1048576,
  });
  assert.deepEqual(r.body.tabs, []);
  assert.deepEqual(r.body.collections, []);
  assert.deepEqual(r.body.environments, []);
  assert.deepEqual(r.body.history, { items: [], nextCursor: null });
  assert.deepEqual(r.body.server, {
    version: t.app.config.version,
    localhostAlias: null,
    allowedHosts: ['localhost', '127.0.0.1', '::1', 'reqlab.localhost', 'reqlab.local'],
  });
});

test('PUT /api/settings validates, clamps and persists', async () => {
  let r = await call<Settings>('PUT', '/api/settings', {
    theme: 'dark', layout: 'side', sendMode: 'direct', sidebarWidth: 5000, sidebarCollapsed: true, splitRatio: 2,
    activeEnvironmentId: 'env-x', activeTabId: 'tab-1', historyLimit: 0, historyMaxBodyBytes: -5,
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    theme: 'dark', layout: 'side', sendMode: 'direct', sidebarWidth: 800, sidebarCollapsed: true, splitRatio: 0.9,
    activeEnvironmentId: 'env-x', activeTabId: 'tab-1', historyLimit: 1, historyMaxBodyBytes: 0,
  });
  // partial update keeps the rest
  r = await call<Settings>('PUT', '/api/settings', { theme: 'light', historyLimit: 500, historyMaxBodyBytes: 1048576, sidebarWidth: 10, splitRatio: 0.3 });
  assert.equal(r.body.theme, 'light');
  assert.equal(r.body.layout, 'side');
  assert.equal(r.body.sidebarWidth, 160);
  assert.equal(r.body.splitRatio, 0.3);
  const b = await call<Bootstrap>('GET', '/api/bootstrap');
  assert.deepEqual(b.body.settings, r.body);

  for (const [body, re] of [
    [{ theme: 'blue' }, /theme must be one of/],
    [{ sidebarWidth: 'wide' }, /sidebarWidth must be a finite number/],
    [{ sidebarCollapsed: 1 }, /sidebarCollapsed must be a boolean/],
    [{ activeTabId: 5 }, /activeTabId must be a string/],
    [[1, 2], /must be an object/],
  ] as const) {
    assertApiError(await call('PUT', '/api/settings', body), 400, 'VALIDATION', re);
  }
  // reset
  await call('PUT', '/api/settings', { theme: 'system', layout: 'stacked', sendMode: 'proxy', sidebarCollapsed: false, sidebarWidth: 280, splitRatio: 0.45, activeEnvironmentId: null, activeTabId: null });
});

test('malformed JSON body gives 400 BAD_JSON', async () => {
  const r = await rawRequest(t.port, { method: 'PUT', path: '/api/settings', headers: { 'Content-Type': 'application/json' }, body: '{nope' });
  assert.equal(r.status, 400);
  assert.equal(JSON.parse(r.body.toString()).error.code, 'BAD_JSON');
  assertApiError(await api(t.port, 'POST', '/api/collections', undefined, { 'Content-Type': 'application/json' }), 400, 'VALIDATION', /body must be an object/);
});

test('PUT /api/tabs replaces the ordered list', async () => {
  const tabs: TabState[] = [
    { id: 't1', request: sampleRequest(), dirty: false },
    { id: 't2', title: 'Second', savedRequestId: null, lastHistoryId: 'h1', request: sampleRequest({ method: 'POST' }), dirty: true },
    { id: 't3', savedRequestId: 'r9', request: sampleRequest({ url: 'http://x' }), dirty: false },
  ];
  let r = await call<TabState[]>('PUT', '/api/tabs', tabs);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, tabs);
  assert.deepEqual((await call<Bootstrap>('GET', '/api/bootstrap')).body.tabs, tabs);

  const reordered = [tabs[2]!, tabs[0]!];
  r = await call<TabState[]>('PUT', '/api/tabs', reordered);
  assert.deepEqual((await call<Bootstrap>('GET', '/api/bootstrap')).body.tabs, reordered);

  assertApiError(await call('PUT', '/api/tabs', { id: 't1' }), 400, 'VALIDATION', /tabs must be an array/);
  assertApiError(await call('PUT', '/api/tabs', [tabs[0], tabs[0]]), 400, 'VALIDATION', /duplicate id "t1"/);
  assertApiError(await call('PUT', '/api/tabs', [{ ...tabs[0], dirty: 'no' }]), 400, 'VALIDATION', /tabs\[0\]\.dirty must be a boolean/);
  const bad = sampleRequest() as any;
  bad.body.mode = 'protobuf';
  assertApiError(await call('PUT', '/api/tabs', [{ id: 'x', request: bad, dirty: false }]), 400, 'VALIDATION', /tabs\[0\]\.request\.body\.mode must be one of/);
  // failed validation leaves the stored list untouched
  assert.deepEqual((await call<Bootstrap>('GET', '/api/bootstrap')).body.tabs, reordered);

  r = await call<TabState[]>('PUT', '/api/tabs', []);
  assert.deepEqual(r.body, []);
});

test('collections: create, list, rename, reorder, 404s and validation', async () => {
  const a = await call<Collection>('POST', '/api/collections', { name: 'Alpha' });
  assert.equal(a.status, 200);
  assert.equal(typeof a.body.id, 'string');
  assert.equal(a.body.name, 'Alpha');
  assert.equal(typeof a.body.createdAt, 'number');
  assert.equal(a.body.createdAt, a.body.updatedAt);
  const b = await call<Collection>('POST', '/api/collections', { id: 'col-b', name: '  Beta  ' });
  assert.equal(b.body.id, 'col-b');
  assert.equal(b.body.name, 'Beta');
  assert.ok(b.body.sortOrder > a.body.sortOrder, 'new collections go to the end');

  assertApiError(await call('POST', '/api/collections', { id: 'col-b', name: 'dup' }), 409, 'CONFLICT');
  assertApiError(await call('POST', '/api/collections', { name: '' }), 400, 'VALIDATION', /name must not be empty/);
  assertApiError(await call('POST', '/api/collections', {}), 400, 'VALIDATION', /name must be a string/);
  assertApiError(await call('POST', '/api/collections', { name: 'x', id: 7 }), 400, 'VALIDATION', /id must be a string/);

  const renamed = await call<Collection>('PATCH', `/api/collections/${a.body.id}`, { name: 'Alpha 2', sortOrder: 10 });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, 'Alpha 2');
  assert.equal(renamed.body.sortOrder, 10);
  assert.ok(renamed.body.updatedAt >= a.body.updatedAt);
  assertApiError(await call('PATCH', '/api/collections/nope', { name: 'x' }), 404, 'NOT_FOUND');
  assertApiError(await call('PATCH', `/api/collections/${a.body.id}`, { sortOrder: 'first' }), 400, 'VALIDATION');

  const list = await call<CollectionWithRequests[]>('GET', '/api/collections');
  assert.deepEqual(list.body.map((c) => c.id), ['col-b', a.body.id]);
  assert.deepEqual(list.body[0]!.requests, []);

  assertApiError(await call('DELETE', '/api/collections/nope'), 404, 'NOT_FOUND');
  assert.deepEqual((await call('DELETE', `/api/collections/${a.body.id}`)).body, { ok: true });
  assert.deepEqual((await call('DELETE', '/api/collections/col-b')).body, { ok: true });
});

test('requests: create, update, move, delete; collection delete cascades', async () => {
  const c1 = (await call<Collection>('POST', '/api/collections', { name: 'One' })).body;
  const c2 = (await call<Collection>('POST', '/api/collections', { name: 'Two' })).body;

  const r1 = await call<SavedRequest>('POST', '/api/requests', { collectionId: c1.id, name: 'Get', request: sampleRequest() });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.collectionId, c1.id);
  assert.deepEqual(r1.body.request, sampleRequest());
  const r2 = (await call<SavedRequest>('POST', '/api/requests', { id: 'req-2', collectionId: c1.id, name: 'Post', request: sampleRequest({ method: 'POST' }) })).body;
  assert.equal(r2.id, 'req-2');
  assert.ok(r2.sortOrder > r1.body.sortOrder);

  assertApiError(await call('POST', '/api/requests', { id: 'req-2', collectionId: c1.id, name: 'x', request: sampleRequest() }), 409, 'CONFLICT');
  assertApiError(await call('POST', '/api/requests', { collectionId: 'missing', name: 'x', request: sampleRequest() }), 400, 'VALIDATION', /collectionId/);
  assertApiError(await call('POST', '/api/requests', { collectionId: c1.id, name: 'x' }), 400, 'VALIDATION', /request must be an object/);
  assertApiError(await call('POST', '/api/requests', { collectionId: c1.id, name: 'x', request: { ...sampleRequest(), params: [{ id: 'p', key: 1 }] } }), 400, 'VALIDATION', /request\.params\[0\]\.key must be a string/);

  // update content
  const upd = await call<SavedRequest>('PATCH', '/api/requests/req-2', { name: 'Post 2', request: sampleRequest({ url: 'http://changed' }) });
  assert.equal(upd.status, 200, JSON.stringify(upd.body));
  assert.equal(upd.body.name, 'Post 2');
  assert.equal(upd.body.request.url, 'http://changed');
  assert.equal(upd.body.sortOrder, r2.sortOrder);
  // move to another collection appends at its end
  const moved = await call<SavedRequest>('PATCH', '/api/requests/req-2', { collectionId: c2.id });
  assert.equal(moved.body.collectionId, c2.id);
  assert.equal(moved.body.sortOrder, 0);
  assertApiError(await call('PATCH', '/api/requests/req-2', { collectionId: 'missing' }), 400, 'VALIDATION');
  assertApiError(await call('PATCH', '/api/requests/nope', { name: 'x' }), 404, 'NOT_FOUND');

  let cols = (await call<CollectionWithRequests[]>('GET', '/api/collections')).body;
  assert.deepEqual(cols.find((c) => c.id === c1.id)!.requests.map((r) => r.id), [r1.body.id]);
  assert.deepEqual(cols.find((c) => c.id === c2.id)!.requests.map((r) => r.id), ['req-2']);

  // cascade
  await call('DELETE', `/api/collections/${c1.id}`);
  assertApiError(await call('PATCH', `/api/requests/${r1.body.id}`, { name: 'x' }), 404, 'NOT_FOUND');
  assertApiError(await call('DELETE', `/api/requests/${r1.body.id}`), 404, 'NOT_FOUND');
  assert.deepEqual((await call('DELETE', '/api/requests/req-2')).body, { ok: true });
  cols = (await call<CollectionWithRequests[]>('GET', '/api/collections')).body;
  assert.deepEqual(cols.map((c) => [c.id, c.requests.length]), [[c2.id, 0]]);
  await call('DELETE', `/api/collections/${c2.id}`);
});

test('environments: CRUD, validation, deleting the active one clears the setting', async () => {
  const e1 = await call<Environment>('POST', '/api/environments', { name: 'Dev' });
  assert.equal(e1.status, 200);
  assert.deepEqual(e1.body.variables, []);
  const vars = [{ id: 'v1', key: 'token', value: 'abc', enabled: true, secret: true }, { id: 'v2', key: 'base', value: 'http://x', enabled: false }];
  const e2 = (await call<Environment>('POST', '/api/environments', { id: 'env-2', name: 'Prod', variables: vars })).body;
  assert.deepEqual(e2.variables, vars);
  assert.ok(e2.sortOrder > e1.body.sortOrder);

  assertApiError(await call('POST', '/api/environments', { id: 'env-2', name: 'x' }), 409, 'CONFLICT');
  assertApiError(await call('POST', '/api/environments', { name: 'x', variables: [{ id: 'v', key: 'k', value: 'v' }] }), 400, 'VALIDATION', /variables\[0\]\.enabled must be a boolean/);

  const p = await call<Environment>('PATCH', '/api/environments/env-2', { name: 'Production', variables: [], sortOrder: -1 });
  assert.deepEqual([p.body.name, p.body.variables, p.body.sortOrder], ['Production', [], -1]);
  assertApiError(await call('PATCH', '/api/environments/nope', { name: 'x' }), 404, 'NOT_FOUND');

  const list = (await call<Environment[]>('GET', '/api/environments')).body;
  assert.deepEqual(list.map((e) => e.id), ['env-2', e1.body.id]);

  await call('PUT', '/api/settings', { activeEnvironmentId: 'env-2' });
  assert.deepEqual((await call('DELETE', '/api/environments/env-2')).body, { ok: true });
  assert.equal((await call<Bootstrap>('GET', '/api/bootstrap')).body.settings.activeEnvironmentId, null);
  assertApiError(await call('DELETE', '/api/environments/env-2'), 404, 'NOT_FOUND');
  await call('DELETE', `/api/environments/${e1.body.id}`);
});

test('unknown routes are 404 ApiError, wrong methods 405', async () => {
  assertApiError(await call('GET', '/api/nope'), 404, 'NOT_FOUND');
  assertApiError(await call('GET', '/api'), 404, 'NOT_FOUND');
  assertApiError(await call('POST', '/api/nope', {}), 404, 'NOT_FOUND');
  assertApiError(await call('GET', '/api/collections/x/y'), 404, 'NOT_FOUND');
  const r = await call('GET', '/api/settings');
  assertApiError(r, 405, 'METHOD_NOT_ALLOWED');
  assert.equal(r.headers.allow, 'PUT');
  const p = await rawRequest(t.port, { path: '/proxy' });
  assert.equal(p.status, 405);
  assert.equal(JSON.parse(p.body.toString()).error.code, 'METHOD_NOT_ALLOWED');
});
