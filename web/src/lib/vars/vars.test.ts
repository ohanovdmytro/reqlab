import { describe, expect, it } from 'vitest';
import type { Environment } from '../../../../shared/types.ts';
import { describeVars, dynamicVar, envToVars, findVars, substitute, varState } from './vars.ts';

describe('variables', () => {
  it('substitutes, trims names, nests', () => {
    const vars = { base: '{{proto}}://{{host}}', proto: 'https', host: 'x.io', a: '{{a}}' };
    expect(substitute('{{ base }}/p?{{proto}}', vars)).toBe('https://x.io/p?https');
    expect(substitute('{{a}}', vars)).toBe('{{a}}'); // self-reference stops at depth
    expect(substitute(null, vars)).toBe('');
    expect(substitute('no vars', vars)).toBe('no vars');
  });
  it('collects unresolved names and leaves them as written', () => {
    const un = new Set<string>();
    expect(substitute('{{x}}-{{ y }}-{{ok}}', { ok: '1' }, un)).toBe('{{x}}-{{ y }}-1');
    expect([...un]).toEqual(['x', 'y']);
  });
  it('empty value resolves', () => {
    const un = new Set<string>();
    expect(substitute('[{{e}}]', { e: '' }, un)).toBe('[]');
    expect(un.size).toBe(0);
  });
  it('built-ins', () => {
    expect(substitute('{{$timestamp}}', {})).toMatch(/^\d{10}$/);
    expect(new Date(substitute('{{$isoTimestamp}}', {})).toISOString()).toBeTruthy();
    expect(substitute('{{$guid}}', {})).toMatch(/^[0-9a-f-]{36}$/);
    const n = Number(substitute('{{$randomInt}}', {}));
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThanOrEqual(1000);
    expect(dynamicVar('nope')).toBeUndefined();
    expect(substitute('{{$timestamp}}', { $timestamp: 'fixed' })).toBe('fixed');
  });
  it('findVars / varState / describeVars', () => {
    expect(findVars('a{{x}}b{{ $guid }}')).toEqual([{ from: 1, to: 6, name: 'x' }, { from: 7, to: 18, name: '$guid' }]);
    expect(findVars('{{}} {{ }}')).toEqual([]);
    expect(varState('x', { x: '1' })).toBe('ok');
    expect(varState('$guid', {})).toBe('dynamic');
    expect(varState('y', {})).toBe('missing');
    expect(describeVars('{{t}} {{m}}', { t: 's' }, new Set(['t']))).toBe('{{t}} = ••••••\n{{m}} = unresolved');
  });
  it('envToVars uses enabled rows with keys', () => {
    const env: Environment = {
      id: 'e', name: 'E', sortOrder: 0, createdAt: 0, updatedAt: 0,
      variables: [
        { id: '1', key: ' a ', value: '1', enabled: true },
        { id: '2', key: 'b', value: '2', enabled: false },
        { id: '3', key: '', value: '3', enabled: true },
      ],
    };
    expect({ ...envToVars(env) }).toEqual({ a: '1' });
    expect({ ...envToVars(null) }).toEqual({});
  });
});
