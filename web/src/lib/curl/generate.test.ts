import { describe, expect, it } from 'vitest';
import { resolveRequest } from '../http/resolve.ts';
import { blankRequest, kvRow } from '../request/model.ts';
import { toCurl } from './generate.ts';

describe('toCurl', () => {
  it('plain GET omits -X and default headers', () => {
    const r = blankRequest();
    r.url = 'https://x.io';
    expect(toCurl(resolveRequest(r, {}), r.settings, r.auth)).toBe("curl \\\n  'https://x.io' \\\n  -L");
  });
  it('substitutes variables and emits body, -u, timeout', () => {
    const r = blankRequest();
    r.method = 'PUT';
    r.url = '{{base}}/a';
    r.headers = [kvRow('X-T', '{{tok}}')];
    r.auth.type = 'basic';
    r.auth.basic = { username: 'u', password: 'p' };
    r.body.mode = 'raw';
    r.body.raw = { language: 'json', text: '{"a":1}' };
    r.settings.followRedirects = false;
    r.settings.timeoutMs = 1500;
    const s = toCurl(resolveRequest(r, { base: 'http://h', tok: 'T' }), r.settings, r.auth);
    expect(s.split(' \\\n  ')).toEqual([
      'curl', '-X PUT', "'http://h/a'", "-H 'Content-Type: application/json'", "-H 'X-T: T'", "-u 'u:p'", `--data-raw '{"a":1}'`, '--max-time 1.5',
    ]);
  });
  it('binary body and empty POST', () => {
    const r = blankRequest();
    r.url = 'https://x.io';
    r.method = 'POST';
    r.body.mode = 'binary';
    r.body.binary = { name: 'f.bin' };
    expect(toCurl(resolveRequest(r, {}), r.settings, r.auth)).toContain("--data-binary '@f.bin'");
    r.body.mode = 'raw';
    r.method = 'PATCH';
    expect(toCurl(resolveRequest(r, {}), r.settings, r.auth)).toContain("--data-raw ''");
  });
});
