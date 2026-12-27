import { describe, expect, it } from 'vitest';
import { isJsonObjectText, posToLineCol, prettyJson, validateJsonBody, JsonSyntaxError } from './format.ts';

describe('prettyJson', () => {
  it('keeps big numbers and decimals exactly', () => {
    const src = '{"id":12345678901234567890,"price":1.50,"p":0.1000000000000000055511151231257827,"e":-1.5E+10}';
    expect(prettyJson(src)).toBe(
      '{\n  "id": 12345678901234567890,\n  "price": 1.50,\n  "p": 0.1000000000000000055511151231257827,\n  "e": -1.5E+10\n}',
    );
  });
  it('keeps escapes and unicode as written', () => {
    expect(prettyJson('{"n":"Widget \\"Pro\\" \\u00e9 — ünï"}')).toBe('{\n  "n": "Widget \\"Pro\\" \\u00e9 — ünï"\n}');
  });
  it('handles empty containers, nesting and arrays', () => {
    expect(prettyJson('{"a":{},"b":[],"c":[1,[2,{"d":null}]],"t":true}')).toBe(
      '{\n  "a": {},\n  "b": [],\n  "c": [\n    1,\n    [\n      2,\n      {\n        "d": null\n      }\n    ]\n  ],\n  "t": true\n}',
    );
  });
  it('formats scalars and tolerates BOM/whitespace', () => {
    expect(prettyJson('  42 ')).toBe('42');
    expect(prettyJson('\uFEFF"x"')).toBe('"x"');
  });
  it('reports errors with positions', () => {
    const bad = (s: string): JsonSyntaxError => {
      try {
        prettyJson(s);
      } catch (e) {
        return e as JsonSyntaxError;
      }
      throw new Error('expected throw');
    };
    const e = bad('{"a":1,}');
    expect(e).toBeInstanceOf(JsonSyntaxError);
    expect(e.message).toMatch(/trailing comma/);
    expect(e.pos).toBe(7);
    expect(bad('[1,2').message).toMatch(/end of input/);
    expect(bad('{a:1}').message).toMatch(/Unexpected character/);
    expect(bad('{1:1}').message).toMatch(/property name/);
    expect(bad('01').message).toMatch(/Invalid number/);
    expect(bad('{"a":1} 2').message).toMatch(/after the end/);
    expect(bad('"abc').message).toMatch(/Unterminated/);
    expect(bad('"\\x"').message).toMatch(/escape/);
  });
  it('accepts {{vars}} only with allowVars', () => {
    const src = '{"id":{{id}},{{k}}:"v"}';
    expect(() => prettyJson(src)).toThrow();
    expect(prettyJson(src, true)).toBe('{\n  "id": {{id}},\n  {{k}}: "v"\n}');
  });
});

describe('validateJsonBody / helpers', () => {
  it('returns null for valid or empty', () => {
    expect(validateJsonBody('')).toBeNull();
    expect(validateJsonBody('{"a":{{x}}}')).toBeNull();
  });
  it('gives line and column', () => {
    const p = validateJsonBody('{\n  "a": 1,\n}');
    expect(p).not.toBeNull();
    expect(p!.line).toBe(3);
    expect(p!.col).toBe(1);
  });
  it('posToLineCol', () => {
    expect(posToLineCol('ab\ncd', 4)).toEqual({ line: 2, col: 2 });
  });
  it('isJsonObjectText', () => {
    expect(isJsonObjectText('{"a":1}')).toBe(true);
    expect(isJsonObjectText('[1]')).toBe(false);
    expect(isJsonObjectText('{{vars}}')).toBe(true);
  });
});
