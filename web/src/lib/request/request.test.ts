import { describe, expect, it } from 'vitest';
import { bulkToRows, rowsToBulk } from './bulk.ts';
import { blankRequest, cloneRequest, isBlankRequest, kvRow, requestsEqual, sanitizeMethod } from './model.ts';
import { tabTitle, tabTooltip } from './title.ts';

describe('bulk edit', () => {
  it('round-trips and keeps ids/descriptions', () => {
    const rows = [{ ...kvRow('Accept', 'application/json'), description: 'd' }, kvRow('X-Off', 'a: b', false), kvRow('', '')];
    const text = rowsToBulk(rows);
    expect(text).toBe('Accept: application/json\n// X-Off: a: b');
    const back = bulkToRows(text, rows);
    expect(back.map((r) => [r.key, r.value, r.enabled])).toEqual([['Accept', 'application/json', true], ['X-Off', 'a: b', false]]);
    expect(back[0]!.id).toBe(rows[0]!.id);
    expect(back[0]!.description).toBe('d');
    expect(back[1]!.id).toBe(rows[1]!.id);
  });
  it('parses lines without colon and blank lines', () => {
    expect(bulkToRows('\nKey-Only\n  //Dis: 1\r\n').map((r) => [r.key, r.value, r.enabled])).toEqual([['Key-Only', '', true], ['Dis', '1', false]]);
  });
});

describe('model', () => {
  it('blank and equality ignore ids', () => {
    const a = blankRequest();
    expect(isBlankRequest(a)).toBe(true);
    a.params = [kvRow('a', '1')];
    const b = cloneRequest(a, true);
    expect(b.params[0]!.id).not.toBe(a.params[0]!.id);
    expect(requestsEqual(a, b)).toBe(true);
    b.params[0]!.value = '2';
    expect(requestsEqual(a, b)).toBe(false);
    expect(isBlankRequest(a)).toBe(false);
  });
  it('sanitizeMethod', () => {
    expect(sanitizeMethod('get ')).toBe('GET');
    expect(sanitizeMethod('pro/pfind')).toBe('PROPFIND');
  });
  it('tabTitle is path-first with a query hint', () => {
    const r = blankRequest();
    const title = (url: string, custom?: string): string => tabTitle({ title: custom, request: { ...r, url } });
    expect(title('')).toBe('Untitled request');
    expect(title('https://api.x.io/v1/users?page=1')).toBe('users?page');
    expect(title('https://api.x.io/v1/users?page=1&limit=5')).toBe('users?page&…');
    expect(title('https://api.x.io/v1/users', 'Mine')).toBe('Mine');
    expect(title('http://127.0.0.1:5092/slow?ms=300')).toBe('slow?ms');
    expect(title('http://127.0.0.1:5092/json')).toBe('json');
    expect(title('https://api.x.io/users/42')).toBe('users/42');
    expect(title('https://api.x.io/users/0b5c2a0e-1234-4c3e-9d6b-0123456789ab/')).toBe('users/0b5c2a0e-1234-4c3e-9d6b-012345678…');
    expect(title('{{base}}/orders/{{id}}')).toBe('orders/{{id}}');
    expect(title('https://api.x.io/files/a%20b.txt')).toBe('a b.txt');
    expect(title('http://127.0.0.1:5092/')).toBe('127.0.0.1:5092');
    expect(title('api.x.io')).toBe('api.x.io');
    expect(title('https://api.x.io/?q=1')).toBe('/?q');
    expect(title(`https://x.io/${'a'.repeat(60)}`)).toHaveLength(40);
    expect(title(`https://x.io/${'a'.repeat(60)}`).endsWith('…')).toBe(true);
  });
  it('tabTooltip carries the host', () => {
    const r = { ...blankRequest(), url: 'http://127.0.0.1:5092/json' };
    expect(tabTooltip({ request: r })).toBe('json\nGET http://127.0.0.1:5092/json');
    expect(tabTooltip({ request: blankRequest() })).toBe('Untitled request');
  });
});
