import { describe, expect, it } from 'vitest';
import { resolveRequest } from '../http/resolve.ts';
import { toCurl } from './generate.ts';
import { filesToSelect, looksLikeCurl, needsFiles, parseCurl } from './parse.ts';

const hdrs = (r: ReturnType<typeof parseCurl>['request']): [string, string][] => r.headers.map((h) => [h.key, h.value]);

describe('parseCurl', () => {
  it('rejects non-curl input', () => {
    expect(() => parseCurl('wget http://x')).toThrow(/Not a cURL/);
    expect(looksLikeCurl('  curl http://x')).toBe(true);
    expect(looksLikeCurl('$ curl http://x')).toBe(true);
    expect(looksLikeCurl('http://curl')).toBe(false);
  });
  it('parses a simple GET with $ prefix and params', () => {
    const { request } = parseCurl('$ curl https://api.example.com/items?page=1&q');
    expect(request.method).toBe('GET');
    expect(request.url).toBe('https://api.example.com/items?page=1&q');
    expect(request.params.map((p) => [p.key, p.value])).toEqual([['page', '1'], ['q', '']]);
  });
  it('parses -X, -H and JSON body', () => {
    const { request, warnings } = parseCurl(`curl -X PUT 'https://x.io/a' -H 'Content-Type: application/json' -H "X-A:  b" --data-raw '{"a":12345678901234567890}'`);
    expect(warnings).toEqual([]);
    expect(request.method).toBe('PUT');
    expect(hdrs(request)).toEqual([['X-A', 'b']]);
    expect(request.body.mode).toBe('raw');
    expect(request.body.raw).toEqual({ language: 'json', text: '{"a":12345678901234567890}' });
  });
  it('defaults to POST with data and detects JSON without content-type', () => {
    const { request } = parseCurl(`curl https://x.io -d '{"a":1}'`);
    expect(request.method).toBe('POST');
    expect(request.body.raw.language).toBe('json');
    expect(hdrs(request)).toEqual([['Content-Type', 'application/x-www-form-urlencoded']]);
  });
  it('turns form-looking data into urlencoded rows', () => {
    const { request } = parseCurl(`curl https://x.io -d 'a=1&b=hello+world' --data-urlencode 'c=x y'`);
    expect(request.body.mode).toBe('urlencoded');
    expect(request.body.urlencoded.map((r) => [r.key, r.value])).toEqual([['a', '1'], ['b', 'hello world'], ['c', 'x y']]);
  });
  it('--json adds content-type and accept', () => {
    const { request } = parseCurl(`curl --json '{"x":true}' https://x.io`);
    expect(request.method).toBe('POST');
    expect(request.body.raw.language).toBe('json');
    expect(hdrs(request)).toEqual([['Accept', 'application/json']]);
  });
  it('--data-binary @file imports a binary body to re-select', () => {
    for (const cmd of ['curl https://x.io --data-binary @blob.bin', "curl https://x.io --data-binary '@dir/blob.bin'", 'curl https://x.io --data-binary=@blob.bin']) {
      const { warnings, request } = parseCurl(cmd);
      expect(request.method).toBe('POST');
      expect(request.body.mode).toBe('binary');
      expect(request.body.binary).toEqual({ name: 'blob.bin' });
      expect(warnings).toEqual([]);
      expect(filesToSelect(request)).toEqual(['blob.bin']);
    }
    expect(parseCurl('curl -X PUT https://x.io --data-binary @b.bin').request.method).toBe('PUT');
  });
  it('--data-binary literal text stays raw; -d @file keeps the reference as text', () => {
    expect(parseCurl(`curl https://x.io --data-binary 'hello'`).request.body.raw.text).toBe('hello');
    const d = parseCurl('curl https://x.io -d @body.json');
    expect(d.request.body.mode).toBe('raw');
    expect(d.request.body.raw.text).toBe('@body.json');
    expect(d.warnings[0]).toMatch(/body\.json/);
  });
  it('--upload-file and -T select a binary PUT; extra data wins over a body file', () => {
    const t = parseCurl('curl --upload-file ./f.bin https://x.io').request;
    expect(t.method).toBe('PUT');
    expect(t.body).toMatchObject({ mode: 'binary', binary: { name: 'f.bin' } });
    const both = parseCurl('curl https://x.io --data-binary @a.bin -d x=1');
    expect(both.request.body.mode).toBe('urlencoded');
    expect(both.warnings[0]).toMatch(/a\.bin/);
  });
  it('parses -F text/file and --form-string', () => {
    const { request } = parseCurl(`curl https://x.io -F 'name=Bob;type=text/plain' -F 'doc=@/tmp/a b.pdf;type=application/pdf' --form-string 'lit=@raw'`);
    expect(request.body.mode).toBe('formdata');
    const f = request.body.formdata;
    expect(f[0]).toMatchObject({ key: 'name', value: 'Bob', kind: 'text' });
    expect(f[1]).toMatchObject({ key: 'doc', kind: 'file', file: { name: 'a b.pdf' } });
    expect(f[2]).toMatchObject({ key: 'lit', value: '@raw', kind: 'text' });
    expect(needsFiles(request)).toBe(true);
  });
  it('parses auth, cookies, flags and timeout', () => {
    const { request } = parseCurl(`curl -u 'user:p:w' -b 'a=1' -b 'b=2' -L -k -m 2.5 https://x.io`);
    expect(request.auth.type).toBe('basic');
    expect(request.auth.basic).toEqual({ username: 'user', password: 'p:w' });
    expect(hdrs(request)).toEqual([['Cookie', 'a=1; b=2']]);
    expect(request.settings.followRedirects).toBe(true);
    expect(request.settings.insecureTLS).toBe(true);
    expect(request.settings.timeoutMs).toBe(2500);
    const b = parseCurl('curl --oauth2-bearer tok https://x.io').request;
    expect(b.auth).toMatchObject({ type: 'bearer', bearer: { token: 'tok' } });
  });
  it('combined short flags and attached values', () => {
    const { request } = parseCurl('curl -sSLk -XDELETE -HAccept:x https://x.io');
    expect(request.method).toBe('DELETE');
    expect(request.settings.followRedirects).toBe(true);
    expect(request.settings.insecureTLS).toBe(true);
    expect(hdrs(request)).toEqual([['Accept', 'x']]);
  });
  it('-G moves data to the query; -I is HEAD', () => {
    const g = parseCurl(`curl -G https://x.io/s -d q=1 --data-urlencode 'n=a b'`).request;
    expect(g.method).toBe('GET');
    expect(g.url).toBe('https://x.io/s?q=1&n=a%20b');
    expect(g.body.mode).toBe('none');
    expect(parseCurl('curl -I https://x.io').request.method).toBe('HEAD');
  });
  it('-T selects binary PUT; --url, -A, -e', () => {
    const t = parseCurl('curl -T ./dir/f.bin --url https://x.io -A ua -e https://ref').request;
    expect(t.method).toBe('PUT');
    expect(t.body.binary).toEqual({ name: 'f.bin' });
    expect(t.url).toBe('https://x.io');
    expect(hdrs(t)).toEqual([['User-Agent', 'ua'], ['Referer', 'https://ref']]);
  });
  it('warns about unknown options and extra args; silent flags ignored', () => {
    const { warnings } = parseCurl('curl --compressed --frobnicate https://x.io extra');
    expect(warnings).toEqual(['Ignored option --frobnicate', 'Ignored extra argument extra']);
  });
  it('handles multi-line Chrome-style commands', () => {
    const cmd = "curl 'https://x.io/a' \\\n  -H 'accept: */*' \\\n  --data-raw $'{\"a\":\"it\\'s\"}' \\\n  --compressed";
    const { request } = parseCurl(cmd);
    expect(request.body.raw.text).toBe(`{"a":"it's"}`);
  });
});

describe('round trip parse → toCurl → parse', () => {
  const cases = [
    `curl https://x.io/a?b=1`,
    `curl -X PUT https://x.io -H 'Content-Type: application/json' --data-raw '{"n":1.50}'`,
    `curl https://x.io -H 'X-Y: z' -d 'a=1&b=2'`,
    `curl -X PATCH https://x.io -H 'Content-Type: text/plain' --data-raw "it's"`,
    `curl https://x.io -F 'a=1' -F 'f=@x.png' --form-string 'l=@lit'`,
    `curl -u me:secret -L -k -m 5 https://x.io`,
    `curl -I https://x.io`,
    `curl -X DELETE https://x.io`,
    `curl https://x.io --data-binary @blob.bin`,
  ];
  for (const c of cases) {
    it(c, () => {
      const a = parseCurl(c).request;
      const out = toCurl(resolveRequest(a, {}), a.settings, a.auth);
      const b = parseCurl(out).request;
      expect(b.method).toBe(a.method);
      expect(b.url).toBe(a.url);
      expect(hdrs(b)).toEqual(hdrs(a));
      expect(b.body.mode).toBe(a.body.mode);
      expect(b.body.raw).toEqual(a.body.raw);
      expect(b.body.binary).toEqual(a.body.binary);
      expect(b.body.urlencoded.map((r) => [r.key, r.value])).toEqual(a.body.urlencoded.map((r) => [r.key, r.value]));
      expect(b.body.formdata.map((f) => [f.key, f.kind, f.value, f.file?.name ?? null])).toEqual(
        a.body.formdata.map((f) => [f.key, f.kind, f.value, f.file?.name ?? null]),
      );
      expect(b.auth).toEqual(a.auth);
      expect(b.settings).toEqual(a.settings);
    });
  }
});
