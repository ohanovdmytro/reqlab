import { describe, expect, it } from 'vitest';
import { b64DecodeUtf8 } from '../bytes/base64.ts';
import { blankRequest, kvRow } from '../request/model.ts';
import { MULTIPART_PLACEHOLDER, getHeader, resolveRequest, unresolvedVars } from './resolve.ts';
import { errorHint } from './errorHint.ts';
import { statusClass, statusText } from './status.ts';

const base = () => {
  const r = blankRequest();
  r.url = 'example.com/a';
  return r;
};

describe('resolveRequest', () => {
  it('normalises URL and adds default headers', () => {
    const res = resolveRequest(base(), {});
    expect(res.url).toBe('https://example.com/a');
    expect(res.method).toBe('GET');
    expect(res.headers).toEqual([['Accept', '*/*'], ['User-Agent', 'reqlab/1.0']]);
    expect(res.body).toEqual({ mode: 'none' });
  });
  it('user headers override auto headers by name (case-insensitive)', () => {
    const r = base();
    r.headers = [kvRow('accept', 'application/json'), kvRow('X-Off', '1', false), kvRow('  ', 'ignored')];
    const res = resolveRequest(r, {});
    expect(res.autoHeaders.find((h) => h.name === 'Accept')!.overridden).toBe(true);
    expect(res.headers).toEqual([['User-Agent', 'reqlab/1.0'], ['accept', 'application/json']]);
  });
  it('disabledAutoHeaders applies to Default headers only', () => {
    const r = base();
    r.body.mode = 'raw';
    r.settings.disabledAutoHeaders = ['user-agent', 'content-type'];
    const res = resolveRequest(r, {});
    expect(res.autoHeaders.find((h) => h.name === 'User-Agent')!.off).toBe(true);
    expect(res.autoHeaders.find((h) => h.name === 'Content-Type')!.off).toBe(false);
    expect(getHeader(res.headers, 'user-agent')).toBeNull();
    expect(getHeader(res.headers, 'content-type')).toBe('application/json');
  });
  it('auth: bearer, basic (UTF-8 base64), apikey header and query', () => {
    const r = base();
    r.auth.type = 'bearer';
    r.auth.bearer.token = ' {{tok}} ';
    expect(getHeader(resolveRequest(r, { tok: 'T' }).headers, 'authorization')).toBe('Bearer T');
    r.auth.type = 'basic';
    r.auth.basic = { username: 'ü', password: 'p:w' };
    const basic = getHeader(resolveRequest(r, {}).headers, 'authorization')!;
    expect(b64DecodeUtf8(basic.slice(6))).toBe('ü:p:w');
    r.auth.type = 'apikey';
    r.auth.apikey = { key: 'X-Key', value: 'v', in: 'header' };
    expect(getHeader(resolveRequest(r, {}).headers, 'x-key')).toBe('v');
    r.auth.apikey.in = 'query';
    r.url = 'http://h/p?a=1#f';
    expect(resolveRequest(r, {}).url).toBe('http://h/p?a=1&X-Key=v#f');
  });
  it('bodies: raw, urlencoded, formdata, binary, graphql', () => {
    const r = base();
    r.body.mode = 'raw';
    r.body.raw = { language: 'xml', text: '<a>{{v}}</a>' };
    let res = resolveRequest(r, { v: '1' });
    expect(res.body).toEqual({ mode: 'text', kind: 'raw', text: '<a>1</a>' });
    expect(getHeader(res.headers, 'content-type')).toBe('application/xml');

    r.body.mode = 'urlencoded';
    r.body.urlencoded = [kvRow('a b', 'c&d'), kvRow('x', 'y', false)];
    expect(resolveRequest(r, {}).body).toEqual({ mode: 'text', kind: 'urlencoded', text: 'a+b=c%26d' });

    r.body.mode = 'formdata';
    r.body.formdata = [
      { id: 'f1', key: 't', value: 'v', enabled: true, kind: 'text' },
      { id: 'f2', key: 'f', value: '', enabled: true, kind: 'file', file: { name: 'a.png' } },
      { id: 'f3', key: '', value: '', enabled: true, kind: 'text' },
    ];
    res = resolveRequest(r, {});
    expect(res.body).toEqual({ mode: 'formdata', fields: [{ key: 't', kind: 'text', value: 'v' }, { key: 'f', kind: 'file', fieldId: 'f2', fileName: 'a.png' }] });
    expect(getHeader(res.headers, 'content-type')).toBe(MULTIPART_PLACEHOLDER);

    r.body.mode = 'binary';
    r.body.binary = { name: 'x.bin', type: 'image/png' };
    expect(getHeader(resolveRequest(r, {}).headers, 'content-type')).toBe('image/png');

    r.body.mode = 'graphql';
    r.body.graphql = { query: 'query { a }', variables: '{"id": 12345678901234567890}' };
    res = resolveRequest(r, {});
    expect(res.body).toEqual({ mode: 'text', kind: 'graphql', text: '{"query":"query { a }","variables":{"id": 12345678901234567890}}' });
    expect(res.errors).toEqual([]);
    r.body.graphql.variables = '[1]';
    expect(resolveRequest(r, {}).errors[0]).toMatch(/GraphQL variables/);
    r.body.graphql.variables = '';
    expect(resolveRequest(r, {}).body).toMatchObject({ text: '{"query":"query { a }","variables":{}}' });
  });
  it('collects unresolved variables everywhere', () => {
    const r = base();
    r.url = '{{base}}/a';
    r.headers = [kvRow('X', '{{h}}')];
    r.auth.type = 'bearer';
    r.auth.bearer.token = '{{tok}}';
    expect(unresolvedVars(r, {}).sort()).toEqual(['base', 'h', 'tok']);
  });
});

describe('status & hints', () => {
  it('classes and texts', () => {
    expect(statusClass(204)).toBe('ok');
    expect(statusClass(302)).toBe('redirect');
    expect(statusClass(404)).toBe('client');
    expect(statusClass(503)).toBe('server');
    expect(statusClass(null)).toBe('error');
    expect(statusText(418)).toBe("I'm a teapot");
    expect(statusText(200, 'Fine')).toBe('Fine');
  });
  it('hints for common errors', () => {
    expect(errorHint('ECONNREFUSED')).toMatch(/Nothing is accepting/);
    expect(errorHint('ENOTFOUND')).toMatch(/resolved/);
    expect(errorHint('TIMEOUT')).toMatch(/timeout/);
    expect(errorHint('X', 'self signed certificate')).toMatch(/TLS/);
    expect(errorHint('DEPTH_ZERO_SELF_SIGNED_CERT')).toMatch(/TLS/);
    expect(errorHint('WHATEVER')).toBe('');
  });
});
