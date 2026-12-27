import type { KV } from '../../../../shared/types.ts';
import { uid } from '../ids.ts';

/** "Key: Value" lines; disabled rows are prefixed with "// ". */
export function rowsToBulk(rows: KV[]): string {
  return rows
    .filter((r) => r.key || r.value)
    .map((r) => `${r.enabled ? '' : '// '}${r.key}: ${r.value}`)
    .join('\n');
}

/** Parses bulk text, reusing ids/descriptions of rows with the same key. */
export function bulkToRows(text: string, old: KV[] = []): KV[] {
  const byKey = new Map<string, KV>();
  for (const r of old) if (r.key && !byKey.has(r.key)) byKey.set(r.key, r);
  const out: KV[] = [];
  for (let line of String(text).split(/\r?\n/)) {
    if (!line.trim()) continue;
    let enabled = true;
    const m = line.match(/^\s*\/\/\s?/);
    if (m) {
      enabled = false;
      line = line.slice(m[0].length);
    }
    const i = line.indexOf(':');
    const key = (i < 0 ? line : line.slice(0, i)).trim();
    const value = i < 0 ? '' : line.slice(i + 1).trim();
    const prev = byKey.get(key);
    const row: KV = { id: prev ? prev.id : uid(), key, value, enabled };
    if (prev?.description) row.description = prev.description;
    out.push(row);
    if (prev) byKey.delete(key);
  }
  return out;
}
