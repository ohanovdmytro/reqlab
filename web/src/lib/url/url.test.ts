import { describe, expect, it } from 'vitest';
import type { KV } from '../../../../shared/types.ts';
import {
  appendQuery, displayParts, hostOf, isLoopbackUrl, mergeParams, normalizeUrl, parseQuery, setUrlQuery, splitUrl, urlQuery, validateUrl,
} from './url.ts';

const kv = (key: string, value: string, enabled = true, id = `${key}-id`): KV => ({ id, key, value, enabled });

describe('split / parse', () => {
  it('splits base, query, hash', () => {
    expect(splitUrl('http://a/b?c=1#h?x')).toEqual({ base: 'http://a/b', query: 'c=1', hash: '#h?x' });
    expect(splitUrl('http://a')).toEqual({ base: 'http://a', query: null, hash: '' });
  });
  it('parses segments keeping "=" presence and raw text', () => {
    expect(parseQuery('a=1&b&c=&d=x=y&e=%20')).toEqual([
      { key: 'a', value: '1', eq: true }, { key: 'b', value: '', eq: false }, { key: 'c', value: '', eq: true },
      { key: 'd', value: 'x=y', eq: true }, { key: 'e', value: '%20', eq: true },
    ]);
    expect(parseQuery('')).toEqual([]);
    expect(urlQuery('http://x/?q={{v}}')).toEqual([{ key: 'q', value: '{{v}}', eq: true }]);
  });
});

describe('setUrlQuery', () => {
  it('rebuilds the query keeping hash and skipping disabled rows', () => {
    expect(setUrlQuery('http://x/p?old=1#frag', [kv('a', '1'), kv('b', '2', false), kv('c', 'x y')])).toBe('http://x/p?a=1&c=x y#frag');
  });
  it('drops "?" when no enabled rows', () => {
    expect(setUrlQuery('http://x/p?a=1', [kv('a', '1', false)])).toBe('http://x/p');
  });
  it('keeps "?a=" vs "?a" from the previous URL', () => {
    expect(setUrlQuery('http://x?a=&b', [kv('a', ''), kv('b', '')])).toBe('http://x?a=&b');
    expect(setUrlQuery('http://x', [kv('a', '')])).toBe('http://x?a');
  });
  it('round-trips typed text exactly', () => {
    const url = 'http://x/p?a=1&b&c=&d=%26';
    const rows = mergeParams([], urlQuery(url));
    expect(setUrlQuery(url, rows)).toBe(url);
  });
});

describe('mergeParams', () => {
  it('keeps disabled rows, ids and descriptions; adds new rows', () => {
    const rows: KV[] = [{ ...kv('a', '1'), description: 'desc' }, kv('off', 'x', false), kv('b', '2')];
    const out = mergeParams(rows, parseQuery('a=9&b=2&c=3'));
    expect(out.map((r) => [r.key, r.value, r.enabled])).toEqual([['a', '9', true], ['off', 'x', false], ['b', '2', true], ['c', '3', true]]);
    expect(out[0]!.id).toBe('a-id');
    expect(out[0]!.description).toBe('desc');
    expect(out[2]).toBe(rows[2]);
    expect(out[3]!.id).toBeTruthy();
  });
  it('removes enabled rows that disappeared', () => {
    expect(mergeParams([kv('a', '1'), kv('b', '2')], parseQuery('a=1')).map((r) => r.key)).toEqual(['a']);
  });
});

describe('normalizeUrl / validate', () => {
  it('adds http for local hosts and https otherwise', () => {
    expect(normalizeUrl('localhost:3000/x')).toBe('http://localhost:3000/x');
    expect(normalizeUrl('127.0.0.1')).toBe('http://127.0.0.1');
    expect(normalizeUrl('app.localhost')).toBe('http://app.localhost');
    expect(normalizeUrl('printer.local/x')).toBe('http://printer.local/x');
    expect(normalizeUrl('[::1]:80')).toBe('http://[::1]:80');
    expect(normalizeUrl('user@localhost')).toBe('http://user@localhost');
    expect(normalizeUrl('example.com/a')).toBe('https://example.com/a');
    expect(normalizeUrl('//example.com')).toBe('https://example.com');
    expect(normalizeUrl('  ftp://x  ')).toBe('ftp://x');
    expect(normalizeUrl('HTTP://X')).toBe('HTTP://X');
    expect(normalizeUrl('')).toBe('');
  });
  it('validates', () => {
    expect(validateUrl(normalizeUrl('not a url'))).toBe('Not a valid URL');
    expect(validateUrl('')).toBe('Enter a URL');
    expect(validateUrl('ftp://x')).toMatch(/Only http/);
    expect(validateUrl('https://example.com/a b')).toBeNull();
    expect(validateUrl('https://{{base}}/x')).toBeNull();
  });
  it('host helpers', () => {
    expect(hostOf('https://u:p@Ex.com:8/a')).toBe('ex.com');
    expect(isLoopbackUrl('localhost:3000')).toBe(true);
    expect(isLoopbackUrl('http://[::1]/')).toBe(true);
    expect(isLoopbackUrl('https://example.com')).toBe(false);
    expect(displayParts('https://api.x.io/v1/a?b=1')).toEqual({ host: 'api.x.io', path: '/v1/a?b=1' });
    expect(displayParts('http://h')).toEqual({ host: 'h', path: '/' });
    expect(appendQuery('http://x/a#h', 'k=v')).toBe('http://x/a?k=v#h');
    expect(appendQuery('http://x/a?b=1', 'k=v')).toBe('http://x/a?b=1&k=v');
  });
});
