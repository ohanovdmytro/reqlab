import { describe, expect, it } from 'vitest';
import { cookieExpiry, parseSetCookie } from './setCookie.ts';

describe('parseSetCookie', () => {
  it('parses all attributes', () => {
    const c = parseSetCookie('sid=abc=def; Domain=example.com; Path=/; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Max-Age=3600; Secure; HttpOnly; SameSite=Lax; Partitioned');
    expect(c).toEqual({
      name: 'sid', value: 'abc=def', domain: 'example.com', path: '/', expires: 'Wed, 21 Oct 2026 07:28:00 GMT', maxAge: '3600',
      secure: true, httpOnly: true, sameSite: 'Lax', partitioned: true,
    });
    expect(cookieExpiry(c)).toBe('Max-Age 3600');
  });
  it('handles minimal and nameless cookies', () => {
    const c = parseSetCookie('token');
    expect(c.name).toBe('');
    expect(c.value).toBe('token');
    expect(cookieExpiry(c)).toBe('Session');
    expect(cookieExpiry(parseSetCookie('a=1; expires=X'))).toBe('X');
  });
});
