import { describe, expect, it } from 'vitest';
import { withBase } from './html.ts';

describe('withBase', () => {
  it('inserts after <head>', () => {
    expect(withBase('<html><head><title>x</title></head></html>', 'http://h/a')).toBe('<html><head><base href="http://h/a"><title>x</title></head></html>');
  });
  it('inserts after the doctype when there is no head', () => {
    expect(withBase('<!DOCTYPE html><p>x', 'http://h/')).toBe('<!DOCTYPE html><base href="http://h/"><p>x');
  });
  it('prepends otherwise and escapes the URL', () => {
    expect(withBase('<p>x</p>', 'http://h/?a="b"&c<d')).toBe('<base href="http://h/?a=&quot;b&quot;&amp;c&lt;d"><p>x</p>');
  });
});
