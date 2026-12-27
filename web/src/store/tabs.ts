import { plural } from '../lib/format/plural.ts';
import type { RequestDoc, TabState } from '../../../shared/types.ts';
import { binaryKey, fileStore } from '../api/files.ts';
import { uid } from '../lib/ids.ts';
import { blankRequest, cloneRequest, isBlankRequest } from '../lib/request/model.ts';
import { tabTitle } from '../lib/request/title.ts';
import { confirmDialog } from './dialogs.ts';
import { computeDirty, selectActiveTab } from './selectors.ts';
import { getState, newRuntime, patchRuntime, setState } from './store.ts';
import type { TabRuntime } from './types.ts';

export interface NewTabOptions {
  title?: string;
  savedRequestId?: string | null;
  lastHistoryId?: string | null;
  activate?: boolean;
  runtime?: Partial<TabRuntime>;
}

function makeTab(request: RequestDoc, o: NewTabOptions): TabState {
  const t: TabState = { id: uid(), request, dirty: false, savedRequestId: o.savedRequestId ?? null, lastHistoryId: o.lastHistoryId ?? null };
  if (o.title) t.title = o.title;
  t.dirty = computeDirty(request, t.savedRequestId, getState().collections);
  return t;
}

/** Opens a new tab after the active one. */
export function addTab(request: RequestDoc = blankRequest(), o: NewTabOptions = {}): TabState {
  const t = makeTab(request, o);
  setState((s) => {
    const active = selectActiveTab(s);
    const i = active ? s.tabs.indexOf(active) : s.tabs.length - 1;
    const tabs = [...s.tabs.slice(0, i + 1), t, ...s.tabs.slice(i + 1)];
    return {
      tabs,
      runtime: { ...s.runtime, [t.id]: { ...newRuntime(), ...o.runtime } },
      settings: o.activate === false ? s.settings : { ...s.settings, activeTabId: t.id },
    };
  });
  return t;
}

export function newBlankTab(): void {
  const t = addTab();
  patchRuntime(t.id, { focusUrl: Date.now() });
}

const isPristine = (t: TabState, r: TabRuntime | undefined): boolean =>
  isBlankRequest(t.request) && !t.savedRequestId && !t.lastHistoryId && !r?.response && !r?.inflight;

/** Opens a request, reusing the active tab when it is empty. */
export function openRequest(request: RequestDoc, o: NewTabOptions = {}): TabState {
  const s = getState();
  const cur = selectActiveTab(s);
  if (cur && isPristine(cur, s.runtime[cur.id])) {
    const t = makeTab(request, o);
    setState((st) => ({
      tabs: st.tabs.map((x) => (x.id === cur.id ? t : x)),
      runtime: { ...withoutKey(st.runtime, cur.id), [t.id]: { ...newRuntime(), ...o.runtime } },
      settings: { ...st.settings, activeTabId: t.id },
    }));
    return t;
  }
  return addTab(request, o);
}

function withoutKey<T>(o: Record<string, T>, key: string): Record<string, T> {
  const c = { ...o };
  delete c[key];
  return c;
}

export function activateTab(id: string): void {
  if (getState().settings.activeTabId === id) return;
  setState((s) => ({ settings: { ...s.settings, activeTabId: id } }));
}

function dropTabResources(t: TabState): void {
  getState().runtime[t.id]?.inflight?.controller.abort();
  fileStore.delete(binaryKey(t.id));
  for (const f of t.request.body.formdata) fileStore.delete(f.id);
}

export async function closeTab(id: string, force = false): Promise<void> {
  const s = getState();
  const t = s.tabs.find((x) => x.id === id);
  if (!t) return;
  if (!force && t.savedRequestId && t.dirty) {
    const ok = await confirmDialog({ title: 'Close tab?', message: `"${tabTitle(t)}" has unsaved changes. Close it anyway?`, okLabel: 'Close without saving', danger: true });
    if (ok !== true) return;
  }
  dropTabResources(t);
  setState((st) => {
    const i = st.tabs.findIndex((x) => x.id === id);
    if (i < 0) return {};
    let tabs = st.tabs.filter((x) => x.id !== id);
    let runtime = withoutKey(st.runtime, id);
    if (!tabs.length) {
      const blank = makeTab(blankRequest(), {});
      tabs = [blank];
      runtime = { ...runtime, [blank.id]: newRuntime() };
    }
    const activeTabId = st.settings.activeTabId === id ? (tabs[i] ?? tabs[i - 1] ?? tabs[0])!.id : st.settings.activeTabId;
    return { tabs, runtime, settings: { ...st.settings, activeTabId } };
  });
}

export async function closeOtherTabs(id: string): Promise<void> {
  const others = getState().tabs.filter((x) => x.id !== id);
  const dirty = others.filter((x) => x.savedRequestId && x.dirty).length;
  if (dirty) {
    const ok = await confirmDialog({ title: 'Close other tabs?', message: `${plural(dirty, 'tab')} ${dirty === 1 ? 'has' : 'have'} unsaved changes.`, okLabel: 'Close them', danger: true });
    if (ok !== true) return;
  }
  others.forEach(dropTabResources);
  setState((s) => ({
    tabs: s.tabs.filter((x) => x.id === id),
    runtime: { [id]: s.runtime[id] ?? newRuntime() },
    settings: { ...s.settings, activeTabId: id },
  }));
}

export function duplicateTab(id: string): void {
  const t = getState().tabs.find((x) => x.id === id);
  if (!t) return;
  addTab(cloneRequest(t.request, true), t.title ? { title: `${t.title} copy` } : {});
}

export function renameTab(id: string, title: string): void {
  const v = title.trim();
  setState((s) => ({
    tabs: s.tabs.map((t) => {
      if (t.id !== id) return t;
      const n: TabState = { ...t };
      if (v) n.title = v;
      else delete n.title;
      return n;
    }),
  }));
}

export function startRename(id: string): void {
  patchRuntime(id, { rename: Date.now() });
}

/** Applies an edit to a tab's request and recomputes its dirty flag. */
export function updateRequest(id: string, fn: (r: RequestDoc) => RequestDoc): void {
  setState((s) => ({
    tabs: s.tabs.map((t) => {
      if (t.id !== id) return t;
      const request = fn(t.request);
      if (request === t.request) return t;
      return { ...t, request, dirty: computeDirty(request, t.savedRequestId, s.collections) };
    }),
  }));
}

/** Replaces a tab's whole request (cURL import). */
export function replaceRequest(id: string, request: RequestDoc): void {
  updateRequest(id, () => request);
  patchRuntime(id, { urlError: null });
}

export function recomputeAllDirty(): void {
  setState((s) => ({
    tabs: s.tabs.map((t) => {
      const dirty = computeDirty(t.request, t.savedRequestId, s.collections);
      return dirty === t.dirty ? t : { ...t, dirty };
    }),
  }));
}

export function moveActiveTab(delta: number): void {
  const s = getState();
  const a = selectActiveTab(s);
  if (!a) return;
  const i = s.tabs.indexOf(a);
  const n = s.tabs[(i + delta + s.tabs.length) % s.tabs.length];
  if (n) activateTab(n.id);
}
