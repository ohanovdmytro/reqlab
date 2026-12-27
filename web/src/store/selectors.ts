import type { CollectionWithRequests, Environment, RequestDoc, SavedRequest, TabState } from '../../../shared/types.ts';
import { isBlankRequest, requestsEqual } from '../lib/request/model.ts';
import { envToVars, type VarMap } from '../lib/vars/vars.ts';
import { newRuntime } from './store.ts';
import type { AppState, TabRuntime } from './types.ts';

export const selectActiveTab = (s: AppState): TabState | undefined =>
  s.tabs.find((t) => t.id === s.settings.activeTabId) ?? s.tabs[0];

export const selectRuntime = (s: AppState, tabId: string): TabRuntime => s.runtime[tabId] ?? FALLBACK_RUNTIME;
const FALLBACK_RUNTIME = newRuntime();

export const selectActiveEnv = (s: AppState): Environment | null =>
  s.environments.find((e) => e.id === s.settings.activeEnvironmentId) ?? null;

/** Memoised variable map of the active environment. */
let lastEnv: Environment | null | undefined;
let lastVars: VarMap = {};
export function selectVars(s: AppState): VarMap {
  const env = selectActiveEnv(s);
  if (env !== lastEnv) {
    lastEnv = env;
    lastVars = envToVars(env);
  }
  return lastVars;
}

let lastSecretEnv: Environment | null | undefined;
let lastSecrets = new Set<string>();
export function selectSecretNames(s: AppState): Set<string> {
  const env = selectActiveEnv(s);
  if (env !== lastSecretEnv) {
    lastSecretEnv = env;
    lastSecrets = new Set(env?.variables.filter((v) => v.secret).map((v) => v.key.trim()) ?? []);
  }
  return lastSecrets;
}

export function findSaved(collections: CollectionWithRequests[], id: string | null | undefined): { col: CollectionWithRequests; req: SavedRequest } | null {
  if (!id) return null;
  for (const col of collections) {
    const req = col.requests.find((r) => r.id === id);
    if (req) return { col, req };
  }
  return null;
}

/** Dirty = differs from the saved request; never-saved tabs are dirty when non-empty. */
export function computeDirty(request: RequestDoc, savedRequestId: string | null | undefined, collections: CollectionWithRequests[]): boolean {
  const saved = findSaved(collections, savedRequestId);
  if (saved) return !requestsEqual(request, saved.req.request);
  return !isBlankRequest(request);
}

/** The unsaved-changes dot is shown only for saved requests (finding 29). */
export const showsDirtyDot = (t: TabState): boolean => !!t.savedRequestId && t.dirty;
