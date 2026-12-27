import type { CollectionWithRequests, Environment, KV, RequestDoc } from '../../../shared/types.ts';
import { api, errorMessage } from '../api/client.ts';
import { uid } from '../lib/ids.ts';
import { cloneRequest } from '../lib/request/model.ts';
import { findSaved } from './selectors.ts';
import { getState, setState } from './store.ts';
import { recomputeAllDirty } from './tabs.ts';
import { toast, toastError } from './toasts.ts';

/**
 * Collections, saved requests and environments. Every mutation is applied optimistically,
 * sent to the server, and rolled back with an error toast when the server refuses.
 */
async function optimistic<T>(label: string, apply: () => void, rollback: () => void, call: () => Promise<T>): Promise<T | null> {
  apply();
  try {
    return await call();
  } catch (e) {
    rollback();
    toastError(`${label}: ${errorMessage(e)}`);
    return null;
  }
}

function snapshotCollections(): CollectionWithRequests[] {
  return getState().collections;
}

const setCols = (fn: (c: CollectionWithRequests[]) => CollectionWithRequests[]): void => setState((s) => ({ collections: fn(s.collections) }));

/* ── collections ── */

export async function createCollection(name: string): Promise<string | null> {
  const now = Date.now();
  const id = uid();
  const before = snapshotCollections();
  const col: CollectionWithRequests = { id, name, sortOrder: before.length, createdAt: now, updatedAt: now, requests: [] };
  const res = await optimistic('Could not create collection', () => setCols((c) => [...c, col]), () => setCols(() => before), () => api.createCollection({ id, name }));
  if (!res) return null;
  setCols((c) => c.map((x) => (x.id === id ? { ...x, ...res } : x)));
  setState((s) => {
    const closed = { ...s.closedCollections };
    delete closed[id];
    return { sidebarTab: 'collections', closedCollections: closed };
  });
  return id;
}

export async function renameCollection(id: string, name: string): Promise<void> {
  const before = snapshotCollections();
  await optimistic('Could not rename collection', () => setCols((c) => c.map((x) => (x.id === id ? { ...x, name } : x))), () => setCols(() => before), () => api.patchCollection(id, { name }));
}

export async function deleteCollection(id: string): Promise<void> {
  const before = snapshotCollections();
  const tabsBefore = getState().tabs;
  const ids = new Set(before.find((c) => c.id === id)?.requests.map((r) => r.id) ?? []);
  const ok = await optimistic(
    'Could not delete collection',
    () => {
      setCols((c) => c.filter((x) => x.id !== id));
      setState((s) => ({ tabs: s.tabs.map((t) => (t.savedRequestId && ids.has(t.savedRequestId) ? { ...t, savedRequestId: null } : t)) }));
    },
    () => {
      setCols(() => before);
      setState({ tabs: tabsBefore });
    },
    () => api.deleteCollection(id),
  );
  if (ok) recomputeAllDirty();
}

/* ── saved requests ── */

/** Saves a tab's request as a new saved request; returns its id. */
export async function saveNewRequest(tabId: string, collectionId: string, name: string): Promise<string | null> {
  const tab = getState().tabs.find((t) => t.id === tabId);
  if (!tab) return null;
  const id = uid();
  const now = Date.now();
  const request = cloneRequest(tab.request);
  const before = snapshotCollections();
  const tabsBefore = getState().tabs;
  const res = await optimistic(
    'Could not save request',
    () => {
      setCols((c) => c.map((x) => (x.id === collectionId ? { ...x, requests: [...x.requests, { id, collectionId, name, request, sortOrder: x.requests.length, createdAt: now, updatedAt: now }] } : x)));
      setState((s) => ({ tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, savedRequestId: id, title: name, dirty: false } : t)) }));
    },
    () => {
      setCols(() => before);
      setState({ tabs: tabsBefore });
    },
    () => api.createRequest({ id, collectionId, name, request }),
  );
  if (res) toast(`Saved to "${before.find((c) => c.id === collectionId)?.name ?? 'collection'}"`);
  return res ? id : null;
}

/** Writes the tab's request over its saved request. */
export async function updateSavedRequest(tabId: string): Promise<void> {
  const s = getState();
  const tab = s.tabs.find((t) => t.id === tabId);
  const found = findSaved(s.collections, tab?.savedRequestId);
  if (!tab || !found) return;
  const request = cloneRequest(tab.request);
  const before = s.collections;
  const res = await optimistic(
    'Could not save request',
    () => {
      setCols((c) => c.map((col) => ({ ...col, requests: col.requests.map((r) => (r.id === found.req.id ? { ...r, request, updatedAt: Date.now() } : r)) })));
      recomputeAllDirty();
    },
    () => {
      setCols(() => before);
      recomputeAllDirty();
    },
    () => api.patchRequest(found.req.id, { request }),
  );
  if (res) toast(`Saved "${found.req.name}"`);
}

export async function renameSavedRequest(id: string, name: string): Promise<void> {
  const before = snapshotCollections();
  const tabsBefore = getState().tabs;
  await optimistic(
    'Could not rename request',
    () => {
      setCols((c) => c.map((col) => ({ ...col, requests: col.requests.map((r) => (r.id === id ? { ...r, name } : r)) })));
      setState((s) => ({ tabs: s.tabs.map((t) => (t.savedRequestId === id ? { ...t, title: name } : t)) }));
    },
    () => {
      setCols(() => before);
      setState({ tabs: tabsBefore });
    },
    () => api.patchRequest(id, { name }),
  );
}

export async function deleteSavedRequest(id: string): Promise<void> {
  const before = snapshotCollections();
  const tabsBefore = getState().tabs;
  const ok = await optimistic(
    'Could not delete request',
    () => {
      setCols((c) => c.map((col) => ({ ...col, requests: col.requests.filter((r) => r.id !== id) })));
      setState((s) => ({ tabs: s.tabs.map((t) => (t.savedRequestId === id ? { ...t, savedRequestId: null } : t)) }));
    },
    () => {
      setCols(() => before);
      setState({ tabs: tabsBefore });
    },
    () => api.deleteRequest(id),
  );
  if (ok) recomputeAllDirty();
}

export async function moveSavedRequest(id: string, collectionId: string): Promise<void> {
  const before = snapshotCollections();
  const found = findSaved(before, id);
  if (!found || found.col.id === collectionId) return;
  const moved = { ...found.req, collectionId };
  await optimistic(
    'Could not move request',
    () => setCols((c) => c.map((col) => {
      if (col.id === found.col.id) return { ...col, requests: col.requests.filter((r) => r.id !== id) };
      if (col.id === collectionId) return { ...col, requests: [...col.requests, { ...moved, sortOrder: col.requests.length }] };
      return col;
    })),
    () => setCols(() => before),
    () => api.patchRequest(id, { collectionId }),
  );
}

/* ── environments ── */

const setEnvs = (fn: (e: Environment[]) => Environment[]): void => setState((s) => ({ environments: fn(s.environments) }));

export async function createEnvironment(name: string, variables: KV[] = []): Promise<string | null> {
  const id = uid();
  const now = Date.now();
  const before = getState().environments;
  const env: Environment = { id, name, variables, sortOrder: before.length, createdAt: now, updatedAt: now };
  const res = await optimistic('Could not create environment', () => setEnvs((e) => [...e, env]), () => setEnvs(() => before), () => api.createEnvironment({ id, name, variables }));
  return res ? id : null;
}

const envTimers = new Map<string, ReturnType<typeof setTimeout>>();
const envPending = new Map<string, { name?: string; variables?: KV[] }>();

/** Local edit applied immediately, saved after 400 ms of quiet. */
export function editEnvironment(id: string, patch: { name?: string; variables?: KV[] }): void {
  setEnvs((e) => e.map((x) => (x.id === id ? { ...x, ...patch, name: patch.name !== undefined ? patch.name : x.name } : x)));
  envPending.set(id, { ...envPending.get(id), ...patch });
  clearTimeout(envTimers.get(id));
  envTimers.set(id, setTimeout(() => void flushEnvironment(id), 400));
}

export async function flushEnvironment(id: string): Promise<void> {
  clearTimeout(envTimers.get(id));
  envTimers.delete(id);
  const patch = envPending.get(id);
  envPending.delete(id);
  if (!patch) return;
  const body = { ...patch };
  if (body.name !== undefined && !body.name.trim()) delete body.name;
  if (body.variables) body.variables = body.variables.filter((v) => v.key.trim() || v.value);
  try {
    await api.patchEnvironment(id, body);
  } catch (e) {
    toastError(`Could not save environment: ${errorMessage(e)}`);
  }
}

export const flushAllEnvironments = (): Promise<void[]> => Promise.all([...envPending.keys()].map(flushEnvironment));

export async function deleteEnvironment(id: string): Promise<void> {
  const before = getState().environments;
  const activeBefore = getState().settings.activeEnvironmentId;
  clearTimeout(envTimers.get(id));
  envPending.delete(id);
  await optimistic(
    'Could not delete environment',
    () => {
      setEnvs((e) => e.filter((x) => x.id !== id));
      // The server clears activeEnvironmentId itself; mirror it locally.
      if (activeBefore === id) setState((s) => ({ settings: { ...s.settings, activeEnvironmentId: null } }));
    },
    () => {
      setEnvs(() => before);
      setState((s) => ({ settings: { ...s.settings, activeEnvironmentId: activeBefore } }));
    },
    () => api.deleteEnvironment(id),
  );
}

export function setActiveEnvironment(id: string | null): void {
  setState((s) => ({ settings: { ...s.settings, activeEnvironmentId: id } }));
}

/** A request suitable for saving elsewhere (fresh ids). */
export const requestCopy = (r: RequestDoc): RequestDoc => cloneRequest(r, true);
