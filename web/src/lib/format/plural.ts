/** "1 variable", "3 variables", "0 entries" — pass the plural when it isn't singular + "s". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** `"a"`, `"a" and "b"`, `"a", "b" and "c"` (quoted names, for messages). */
export function quoteList(names: string[]): string {
  const q = names.map((n) => `"${n}"`);
  if (q.length <= 1) return q[0] ?? '';
  return `${q.slice(0, -1).join(', ')} and ${q[q.length - 1]}`;
}
