import { describe, expect, it } from 'vitest';
import { plural, quoteList } from './plural.ts';

describe('plural', () => {
  it('uses the singular only for exactly one', () => {
    expect(plural(0, 'variable')).toBe('0 variables');
    expect(plural(1, 'variable')).toBe('1 variable');
    expect(plural(3, 'variable')).toBe('3 variables');
    expect(plural(1, 'entry', 'entries')).toBe('1 entry');
    expect(plural(2, 'entry', 'entries')).toBe('2 entries');
  });
  it('quoteList', () => {
    expect(quoteList([])).toBe('');
    expect(quoteList(['a'])).toBe('"a"');
    expect(quoteList(['a', 'b'])).toBe('"a" and "b"');
    expect(quoteList(['a', 'b', 'c'])).toBe('"a", "b" and "c"');
  });
});
