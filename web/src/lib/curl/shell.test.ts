import { describe, expect, it } from 'vitest';
import { shellSplit, shq } from './shell.ts';

describe('shellSplit', () => {
  it('splits on whitespace and handles quotes', () => {
    expect(shellSplit(`curl 'a b' "c \\"d\\" \\$e" f\\ g`)).toEqual(['curl', 'a b', 'c "d" $e', 'f g']);
  });
  it('handles $\'…\' ANSI-C quoting', () => {
    expect(shellSplit("x $'a\\nb\\t\\x41\\u00e9\\''")).toEqual(['x', "a\nb\tAé'"]);
  });
  it('handles line continuations (\\, ^, `)', () => {
    expect(shellSplit('curl \\\n  -k ^\r\n -L `\n x')).toEqual(['curl', '-k', '-L', 'x']);
  });
  it('keeps empty quoted args and adjacent pieces', () => {
    expect(shellSplit(`a '' b"c"'d'`)).toEqual(['a', '', 'bcd']);
  });
});

describe('shq', () => {
  it('quotes single quotes', () => {
    expect(shq("it's")).toBe(`'it'\\''s'`);
    expect(shellSplit(shq("it's \"x\" $y"))).toEqual([`it's "x" $y`]);
  });
});
