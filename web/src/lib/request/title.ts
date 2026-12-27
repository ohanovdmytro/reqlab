import type { TabState } from '../../../../shared/types.ts';
import { displayParts, parseQuery, splitUrl } from '../url/url.ts';

const MAX = 40;

const decode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Segments that say little on their own (ids, versions, variables): shown with their parent. */
const isOpaque = (seg: string): boolean =>
  /^\d+$/.test(seg) || /^v\d+$/i.test(seg) || /^[0-9a-f-]{8,}$/i.test(seg) || /^\{\{[^}]*\}\}$/.test(seg) || seg.length <= 2;

/**
 * Tab label: custom title, else the last meaningful path segment(s) plus a query hint
 * ("users/42?page"), else the host for a bare origin. The host lives in the tooltip.
 */
export function tabTitle(t: Pick<TabState, 'title' | 'request'>): string {
  if (t.title) return t.title;
  const u = t.request.url.trim();
  if (!u) return 'Untitled request';
  const { host, path } = displayParts(u);
  const { base, query } = splitUrl(path);
  const segs = base.split('/').filter(Boolean).map(decode);
  let name = segs[segs.length - 1] ?? '';
  if (name && segs.length > 1 && isOpaque(name)) name = `${segs[segs.length - 2]}/${name}`;
  const keys = parseQuery(query)
    .map((q) => decode(q.key))
    .filter(Boolean);
  const hint = keys.length ? `?${keys[0]}${keys.length > 1 ? '&…' : ''}` : '';
  const label = name ? `${name}${hint}` : hint ? `/${hint}` : host || u;
  return label.length > MAX ? `${label.slice(0, MAX - 1)}…` : label;
}

/** Tooltip for a tab: title plus the full request line (host included). */
export function tabTooltip(t: Pick<TabState, 'title' | 'request'>): string {
  const title = tabTitle(t);
  const u = t.request.url.trim();
  return u ? `${title}\n${t.request.method || 'GET'} ${u}` : title;
}
