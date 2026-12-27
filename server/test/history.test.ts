import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { HistoryEntry, HistoryPage, HistorySummary, ProxyResult } from '../../shared/types.ts';
import { api, closeServer, listen, proxyRaw, sampleRequest, startApp, targetHandler, type TestApp } from './helpers.ts';

let t: TestApp;
let target: http.Server;
let base: string;

before(async () => {
  t = await startApp();
  target = http.createServer(targetHandler);
  base = `http://127.0.0.1:${await listen(target)}`;
});
after(async () => {
  await Promise.all([t.stop(), closeServer(target)]);
});

const call = <T = any>(method: string, p: string, body?: unknown) => api<T>(t.port, method, p, body);

async function proxyWithHistory(url: string, extra: Record<string, unknown> = {}): Promise<ProxyResult> {
  const r = await proxyRaw(t.port, { url, method: 'GET', headers: [], history: { request: sampleRequest({ url }), tabId: 'tab-1' }, ...extra });
  assert.equal(r.status, 200);
  return r.env;
}

test('proxy records history for success and failure and returns historyId', async () => {
  await call('DELETE', '/api/history');
  const ok = await proxyWithHistory(`${base}/status?code=201`);
  assert.equal(ok.ok, true);
  assert.equal(typeof ok.historyId, 'string');

  const entry = (await call<HistoryEntry>('GET', `/api/history/${ok.historyId}`)).body;
  assert.equal(entry.id, ok.historyId);
  assert.equal(entry.method, 'GET');
  assert.equal(entry.url, `${base}/status?code=201`);
  assert.equal(entry.ok, true);
  assert.equal(entry.status, 201);
  assert.equal(entry.errorCode, null);
  assert.equal(entry.bodySize, 'status 201'.length);
  assert.equal(typeof entry.totalMs, 'number');
  assert.deepEqual(entry.request, sampleRequest({ url: `${base}/status?code=201` }));
  assert.ok(entry.response && entry.response.ok);
  if (entry.response?.ok) {
    assert.equal(Buffer.from(entry.response.bodyBase64, 'base64').toString(), 'status 201');
    assert.equal(entry.response.bodyOmitted, undefined);
    assert.equal(entry.response.historyId, undefined);
  }

  const fail = await proxyWithHistory('http://reqlab-does-not-exist.invalid/', { timeoutMs: 10000 });
  assert.equal(fail.ok, false);
  assert.equal(typeof fail.historyId, 'string');
  const fe = (await call<HistoryEntry>('GET', `/api/history/${fail.historyId}`)).body;
  assert.equal(fe.ok, false);
  assert.equal(fe.status, null);
  assert.ok(['ENOTFOUND', 'EAI_AGAIN'].includes(fe.errorCode ?? ''));
  assert.equal(fe.bodySize, null);

  // without meta.history nothing is recorded
  const plain = await proxyRaw(t.port, { url: `${base}/status?code=200`, method: 'GET', headers: [] });
  assert.equal(plain.env.historyId, undefined);
  const page = (await call<HistoryPage>('GET', '/api/history')).body;
  assert.deepEqual(page.items.map((i) => i.id), [fail.historyId, ok.historyId]);
});

test('bodies over historyMaxBodyBytes are stored without body', async () => {
  await call('PUT', '/api/settings', { historyMaxBodyBytes: 100 });
  try {
    const big = await proxyWithHistory(`${base}/bytes?n=101`);
    assert.ok(big.ok);
    if (big.ok) assert.equal(Buffer.from(big.bodyBase64, 'base64').length, 101, 'live response keeps its body');
    const e = (await call<HistoryEntry>('GET', `/api/history/${big.historyId}`)).body;
    assert.equal(e.bodySize, 101);
    assert.ok(e.response?.ok);
    if (e.response?.ok) {
      assert.equal(e.response.bodyBase64, '');
      assert.equal(e.response.bodyOmitted, true);
      assert.equal(e.response.bodySize, 101);
    }
    const small = await proxyWithHistory(`${base}/bytes?n=100`);
    const s = (await call<HistoryEntry>('GET', `/api/history/${small.historyId}`)).body;
    assert.ok(s.response?.ok);
    if (s.response?.ok) {
      assert.equal(Buffer.from(s.response.bodyBase64, 'base64').length, 100);
      assert.equal(s.response.bodyOmitted, undefined);
    }
  } finally {
    await call('PUT', '/api/settings', { historyMaxBodyBytes: 1048576 });
  }
});

test('history is pruned to historyLimit (on insert and when the limit shrinks)', async () => {
  await call('DELETE', '/api/history');
  await call('PUT', '/api/settings', { historyLimit: 3 });
  try {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await proxyWithHistory(`${base}/status?code=200&i=${i}`)).historyId!);
    let page = (await call<HistoryPage>('GET', '/api/history')).body;
    assert.deepEqual(page.items.map((x) => x.id), ids.slice(2).reverse());
    assert.equal((await call('GET', `/api/history/${ids[0]}`)).status, 404);

    await call('PUT', '/api/settings', { historyLimit: 1 });
    page = (await call<HistoryPage>('GET', '/api/history')).body;
    assert.deepEqual(page.items.map((x) => x.id), [ids[4]]);
  } finally {
    await call('PUT', '/api/settings', { historyLimit: 500 });
  }
});

function directResult(i: number): ProxyResult {
  return {
    ok: true, status: 200, statusText: 'OK', httpVersion: '', headers: [['content-type', 'text/plain']],
    bodyBase64: Buffer.from(`body ${i}`).toString('base64'), bodySize: `body ${i}`.length, wireSize: 0, truncated: false,
    finalUrl: `https://api.example.com/items/${i}`, redirects: [], timings: { totalMs: 12.5 },
  };
}

test('POST /api/history (direct mode), paging with cursor, search, delete', async () => {
  await call('DELETE', '/api/history');
  const created: HistorySummary[] = [];
  for (let i = 0; i < 7; i++) {
    const method = i % 2 ? 'POST' : 'GET';
    const url = i === 6 ? 'https://OTHER.example.org/Search_100%' : `https://api.example.com/items/${i}`;
    const r = await call<HistorySummary>('POST', '/api/history', { request: sampleRequest({ method, url }), method, url, response: directResult(i) });
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.body).sort(), ['bodySize', 'createdAt', 'errorCode', 'id', 'method', 'ok', 'status', 'totalMs', 'url']);
    assert.equal(r.body.status, 200);
    assert.equal(r.body.totalMs, 12.5);
    created.push(r.body);
  }
  const newestFirst = created.map((c) => c.id).reverse();

  // paging
  const p1 = (await call<HistoryPage>('GET', '/api/history?limit=3')).body;
  assert.deepEqual(p1.items.map((i) => i.id), newestFirst.slice(0, 3));
  assert.equal(typeof p1.nextCursor, 'string');
  const p2 = (await call<HistoryPage>('GET', `/api/history?limit=3&before=${encodeURIComponent(p1.nextCursor!)}`)).body;
  assert.deepEqual(p2.items.map((i) => i.id), newestFirst.slice(3, 6));
  const p3 = (await call<HistoryPage>('GET', `/api/history?limit=3&before=${encodeURIComponent(p2.nextCursor!)}`)).body;
  assert.deepEqual(p3.items.map((i) => i.id), newestFirst.slice(6));
  assert.equal(p3.nextCursor, null);
  const exact = (await call<HistoryPage>('GET', '/api/history?limit=7')).body;
  assert.equal(exact.items.length, 7);
  assert.equal(exact.nextCursor, null);

  // search: case-insensitive substring on url and method; LIKE wildcards are literal
  const byMethod = (await call<HistoryPage>('GET', '/api/history?q=post')).body;
  assert.deepEqual(byMethod.items.map((i) => i.method), ['POST', 'POST', 'POST']);
  assert.deepEqual((await call<HistoryPage>('GET', '/api/history?q=other.EXAMPLE')).body.items.map((i) => i.id), [created[6]!.id]);
  assert.deepEqual((await call<HistoryPage>('GET', '/api/history?q=100%25')).body.items.map((i) => i.id), [created[6]!.id]);
  assert.deepEqual((await call<HistoryPage>('GET', '/api/history?q=ms_1')).body.items, [], '_ is literal, not a wildcard');
  assert.deepEqual((await call<HistoryPage>('GET', '/api/history?q=items%2F1')).body.items.map((i) => i.id), [created[1]!.id]);
  const sp1 = (await call<HistoryPage>('GET', '/api/history?q=items&limit=4')).body;
  assert.equal(sp1.items.length, 4);
  const sp2 = (await call<HistoryPage>('GET', `/api/history?q=items&limit=4&before=${encodeURIComponent(sp1.nextCursor!)}`)).body;
  assert.equal(sp2.items.length, 2);
  assert.equal(sp2.nextCursor, null);

  // validation
  for (const qs of ['limit=0', 'limit=abc', 'limit=501', 'limit=1.5']) {
    const r = await call('GET', `/api/history?${qs}`);
    assert.equal(r.status, 400, qs);
  }
  assert.equal((await call('GET', '/api/history?before=garbage')).body.error.code, 'BAD_CURSOR');
  const bad = await call('POST', '/api/history', { request: sampleRequest(), method: 'GET', url: 'x', response: { ok: true } });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error.message, /^response\.\w+ must be/);
  const badFail = await call('POST', '/api/history', { request: sampleRequest(), method: 'GET', url: 'x', response: { ok: false, error: { code: 'X' }, timings: { totalMs: 1 } } });
  assert.match(badFail.body.error.message, /response\.error\.message must be a string/);
  const failure = await call<HistorySummary>('POST', '/api/history', {
    request: sampleRequest(), method: 'GET', url: 'https://x', response: { ok: false, error: { code: 'NETWORK', message: 'Failed to fetch' }, timings: { totalMs: 3 } },
  });
  assert.deepEqual([failure.body.ok, failure.body.status, failure.body.errorCode, failure.body.bodySize], [false, null, 'NETWORK', null]);

  // delete
  assert.deepEqual((await call('DELETE', `/api/history/${created[0]!.id}`)).body, { ok: true });
  assert.equal((await call('GET', `/api/history/${created[0]!.id}`)).status, 404);
  assert.equal((await call('DELETE', `/api/history/${created[0]!.id}`)).status, 404);
  assert.deepEqual((await call('DELETE', '/api/history')).body, { ok: true });
  assert.deepEqual((await call<HistoryPage>('GET', '/api/history')).body, { items: [], nextCursor: null });
});

test('bootstrap includes the first history page', async () => {
  await call('DELETE', '/api/history');
  const r = await proxyWithHistory(`${base}/status?code=204`);
  const b = (await call('GET', '/api/bootstrap')).body;
  assert.deepEqual(b.history.items.map((i: HistorySummary) => i.id), [r.historyId]);
  assert.equal(b.history.nextCursor, null);
});
