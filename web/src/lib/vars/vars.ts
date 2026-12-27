import type { Environment } from '../../../../shared/types.ts';
import { uid } from '../ids.ts';

export type VarMap = Record<string, string>;

/** Matches {{ name }}; group 1 is the trimmed name. */
export const VAR_RE_SRC = String.raw`\{\{\s*([^{}\s][^{}]*?)\s*\}\}`;
const varRe = (): RegExp => new RegExp(VAR_RE_SRC, 'g');

export const BUILTIN_VARS = ['$timestamp', '$isoTimestamp', '$guid', '$randomInt'] as const;

/** Value of a built-in dynamic variable, or undefined. */
export function dynamicVar(name: string): string | undefined {
  switch (name) {
    case '$timestamp':
      return String(Math.floor(Date.now() / 1000));
    case '$isoTimestamp':
      return new Date().toISOString();
    case '$guid':
    case '$uuid':
    case '$randomUUID':
      return uid();
    case '$randomInt':
      return String(Math.floor(Math.random() * 1001));
  }
  return undefined;
}

export const isDynamicVar = (name: string): boolean => dynamicVar(name) !== undefined;

const has = (vars: VarMap, n: string): boolean => Object.prototype.hasOwnProperty.call(vars, n);

export type VarState = 'ok' | 'dynamic' | 'missing';
export function varState(name: string, vars: VarMap): VarState {
  if (has(vars, name)) return 'ok';
  return isDynamicVar(name) ? 'dynamic' : 'missing';
}

export interface VarMatch {
  from: number;
  to: number;
  name: string;
}

export function findVars(str: string | null | undefined): VarMatch[] {
  const out: VarMatch[] = [];
  if (!str || str.indexOf('{{') < 0) return out;
  const re = varRe();
  let m: RegExpExecArray | null;
  while ((m = re.exec(str))) out.push({ from: m.index, to: m.index + m[0].length, name: m[1] ?? '' });
  return out;
}

/**
 * Replaces {{name}} with values (nested up to 5 levels). Unknown names stay as written
 * and are added to `unresolved` when given.
 */
export function substitute(str: string | null | undefined, vars: VarMap, unresolved?: Set<string>): string {
  if (str == null) return '';
  const s = String(str);
  if (s.indexOf('{{') < 0) return s;
  const run = (text: string, depth: number): string =>
    text.replace(varRe(), (m, name: string) => {
      const v = has(vars, name) ? vars[name] : dynamicVar(name);
      if (v === undefined) {
        unresolved?.add(name);
        return m;
      }
      return depth < 5 && v.indexOf('{{') >= 0 ? run(v, depth + 1) : v;
    });
  return run(s, 0);
}

export function envToVars(env: Environment | null | undefined): VarMap {
  const o: VarMap = Object.create(null) as VarMap;
  if (env) for (const r of env.variables) if (r.enabled && r.key.trim()) o[r.key.trim()] = r.value ?? '';
  return o;
}

/** Tooltip text describing every variable in a string. */
export function describeVars(str: string, vars: VarMap, mask?: Set<string>): string {
  return findVars(str)
    .map(({ name }) => {
      const st = varState(name, vars);
      const val = st === 'ok' ? (mask?.has(name) ? '••••••' : vars[name]) : st === 'dynamic' ? '(dynamic)' : 'unresolved';
      return `{{${name}}} = ${val}`;
    })
    .join('\n');
}
