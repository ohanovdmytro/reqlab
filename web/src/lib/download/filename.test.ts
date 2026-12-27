import { describe, expect, it } from 'vitest';
import { downloadName, extFor } from './filename.ts';

describe('downloadName', () => {
  it('prefers filename* (RFC 5987)', () => {
    expect(downloadName('http://x/a', `attachment; filename="plain.txt"; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf`, 'application/pdf')).toBe('résumé.pdf');
  });
  it('uses quoted and bare filename', () => {
    expect(downloadName('', 'attachment; filename="report 1.csv"', 'text/csv')).toBe('report 1.csv');
    expect(downloadName('', 'attachment; filename=data.bin', '')).toBe('data.bin');
  });
  it('falls back to the URL segment and adds an extension', () => {
    expect(downloadName('https://x.io/api/users?x=1', null, 'application/json')).toBe('users.json');
    expect(downloadName('https://x.io/img/logo.png', null, 'image/png')).toBe('logo.png');
    expect(downloadName('https://x.io/', null, 'text/html')).toBe('response.html');
    expect(downloadName('https://x.io/a%20b', null, 'application/vnd.x+json')).toBe('a b.json');
    expect(downloadName(null, null, 'application/x-unknown')).toBe('response.bin');
    expect(downloadName('https://x.io/feed', null, 'application/x-foo', 'text')).toBe('feed.txt');
  });
  it('sanitises', () => {
    expect(downloadName('', 'attachment; filename="../../etc/pa:ss?.txt"', 'text/plain')).toBe('_.._etc_pa_ss_.txt');
    expect(downloadName('', 'attachment; filename="...hidden"', 'text/plain')).toBe('hidden.txt');
  });
  it('extFor', () => {
    expect(extFor('application/ld+json')).toBe('json');
    expect(extFor('application/rss+xml')).toBe('xml');
    expect(extFor('x/y', 'js')).toBe('js');
  });
});
