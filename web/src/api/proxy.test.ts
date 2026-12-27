import { describe, expect, it } from 'vitest';
import { parseProxyResult } from './proxy.ts';

describe('parseProxyResult', () => {
  it('rejects non-reqlab JSON', () => {
    const r = parseProxyResult({ hello: 1 }, 'http://x');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('PROXY_BAD_RESPONSE');
  });
  it('narrows a success and fills defaults', () => {
    const r = parseProxyResult({ ok: true, status: 404, headers: [['a', 'b'], ['bad']], bodyBase64: 'eA==', timings: { totalMs: 5 }, historyId: 'h1' }, 'http://x/');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.statusText).toBe('Not Found');
    expect(r.headers).toEqual([['a', 'b']]);
    expect(r.finalUrl).toBe('http://x/');
    expect(r.redirects).toEqual([]);
    expect(r.historyId).toBe('h1');
  });
  it('keeps failure code, message and history id', () => {
    const r = parseProxyResult({ ok: false, error: { code: 'ECONNREFUSED', message: 'nope' }, timings: { totalMs: 2 }, historyId: 'h2' }, 'u');
    expect(r).toEqual({ ok: false, error: { code: 'ECONNREFUSED', message: 'nope' }, timings: { totalMs: 2 }, historyId: 'h2' });
  });
});
