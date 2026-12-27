import type { Bootstrap } from '../../../shared/types.ts';
import { api, errorMessage } from '../api/client.ts';
import { uid } from '../lib/ids.ts';
import { blankRequest } from '../lib/request/model.ts';
import { DEFAULT_SETTINGS, newRuntime, setState } from './store.ts';
import type { TabRuntime } from './types.ts';

/** Applies a Bootstrap payload (startup and after a workspace import). */
export function applyBootstrap(b: Bootstrap): void {
  let tabs = b.tabs;
  if (!tabs.length) tabs = [{ id: uid(), request: blankRequest(), dirty: false, savedRequestId: null, lastHistoryId: null }];
  const settings = { ...DEFAULT_SETTINGS, ...b.settings };
  if (!tabs.some((t) => t.id === settings.activeTabId)) settings.activeTabId = tabs[0]!.id;
  if (!b.environments.some((e) => e.id === settings.activeEnvironmentId)) settings.activeEnvironmentId = null;
  setState((s) => {
    const runtime: Record<string, TabRuntime> = {};
    for (const t of tabs) runtime[t.id] = s.runtime[t.id] ?? newRuntime();
    return {
      status: 'ready',
      bootError: null,
      server: b.server,
      settings,
      tabs,
      runtime,
      collections: b.collections,
      environments: b.environments,
      history: { items: b.history.items, nextCursor: b.history.nextCursor, q: '', loading: false },
    };
  });
}

export async function boot(): Promise<void> {
  setState({ status: 'loading', bootError: null });
  try {
    applyBootstrap(await api.bootstrap());
  } catch (e) {
    setState({ status: 'error', bootError: errorMessage(e) });
  }
}
