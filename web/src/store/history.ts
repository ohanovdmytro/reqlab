import type { HistorySummary } from '../../../shared/types.ts';
import { api, errorMessage } from '../api/client.ts';
import { getState, setState } from './store.ts';
import { toastError } from './toasts.ts';

const PAGE = 50;
let searchCtl: AbortController | null = null;

const setHistory = (patch: Partial<ReturnType<typeof getState>['history']>): void =>
  setState((s) => ({ history: { ...s.history, ...patch } }));

/** Server-side search (the API's `q`); resets paging. */
export async function searchHistory(q: string): Promise<void> {
  searchCtl?.abort();
  const ctl = new AbortController();
  searchCtl = ctl;
  setHistory({ q, loading: true });
  try {
    const page = await api.listHistory({ limit: PAGE, q: q.trim() || undefined }, ctl.signal);
    if (ctl.signal.aborted) return;
    setHistory({ items: page.items, nextCursor: page.nextCursor, loading: false });
  } catch (e) {
    if (ctl.signal.aborted) return;
    setHistory({ loading: false });
    toastError(`Could not load history: ${errorMessage(e)}`);
  }
}

/** Loads the next (older) page for infinite scroll. */
export async function loadMoreHistory(): Promise<void> {
  const h = getState().history;
  if (h.loading || !h.nextCursor) return;
  setHistory({ loading: true });
  try {
    const page = await api.listHistory({ limit: PAGE, before: h.nextCursor, q: h.q.trim() || undefined });
    const seen = new Set(getState().history.items.map((i) => i.id));
    setHistory({ items: [...getState().history.items, ...page.items.filter((i) => !seen.has(i.id))], nextCursor: page.nextCursor, loading: false });
  } catch (e) {
    setHistory({ loading: false });
    toastError(`Could not load history: ${errorMessage(e)}`);
  }
}

/** Adds a freshly recorded entry at the top (when it matches the active search). */
export function prependHistory(item: HistorySummary): void {
  const { q, items } = getState().history;
  const needle = q.trim().toLowerCase();
  if (needle && !`${item.method} ${item.url}`.toLowerCase().includes(needle)) return;
  setHistory({ items: [item, ...items.filter((i) => i.id !== item.id)] });
}

export async function deleteHistoryItem(id: string): Promise<void> {
  const before = getState().history.items;
  setHistory({ items: before.filter((i) => i.id !== id) });
  try {
    await api.deleteHistory(id);
  } catch (e) {
    setHistory({ items: before });
    toastError(`Could not delete history entry: ${errorMessage(e)}`);
  }
}

export async function clearHistory(): Promise<void> {
  const before = getState().history;
  setHistory({ items: [], nextCursor: null });
  try {
    await api.clearHistory();
  } catch (e) {
    setHistory({ items: before.items, nextCursor: before.nextCursor });
    toastError(`Could not clear history: ${errorMessage(e)}`);
  }
}
