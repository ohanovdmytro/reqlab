const escAttr = (v: string): string => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Injects <base href> so relative URLs in a previewed page resolve against the final URL. */
export function withBase(html: string, baseUrl: string): string {
  const base = `<base href="${escAttr(baseUrl)}">`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => m + base);
  if (/^\s*<!doctype[^>]*>/i.test(html)) return html.replace(/^\s*<!doctype[^>]*>/i, (m) => m + base);
  return base + html;
}
