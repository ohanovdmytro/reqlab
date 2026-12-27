import type { Settings, TabState } from '../../../shared/types.ts';
import { api, errorMessage } from '../api/client.ts';
import { getState, useApp } from './store.ts';
import { toastError } from './toasts.ts';

/** Debounced write-behind of tabs (400 ms) and settings (300 ms) to the server. */

function debounced(ms: number, run: () => Promise<void>): { schedule: () => void; flush: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void run();
      }, ms);
    },
    flush() {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      void run();
    },
  };
}

let failedOnce = { tabs: false, settings: false };

const tabsSaver = debounced(400, async () => {
  try {
    await api.putTabs(getState().tabs);
    failedOnce.tabs = false;
  } catch (e) {
    if (!failedOnce.tabs) toastError(`Could not save tabs: ${errorMessage(e)}`);
    failedOnce.tabs = true;
  }
});

let pendingSettings: Partial<Settings> = {};
const settingsSaver = debounced(300, async () => {
  const patch = pendingSettings;
  pendingSettings = {};
  try {
    await api.putSettings(patch);
    failedOnce.settings = false;
  } catch (e) {
    pendingSettings = { ...patch, ...pendingSettings };
    if (!failedOnce.settings) toastError(`Could not save settings: ${errorMessage(e)}`);
    failedOnce.settings = true;
  }
});

export const flushPersistence = (): void => {
  tabsSaver.flush();
  settingsSaver.flush();
};

/** Starts observing the store. Call once after bootstrap. */
export function startPersistence(): () => void {
  let prevTabs: TabState[] = getState().tabs;
  let prevSettings: Settings = getState().settings;
  const unsub = useApp.subscribe((s) => {
    if (s.status !== 'ready') return;
    if (s.tabs !== prevTabs) {
      prevTabs = s.tabs;
      tabsSaver.schedule();
    }
    if (s.settings !== prevSettings) {
      const changed: Partial<Settings> = {};
      for (const k of Object.keys(s.settings) as (keyof Settings)[]) {
        if (s.settings[k] !== prevSettings[k]) (changed as Record<string, unknown>)[k] = s.settings[k];
      }
      prevSettings = s.settings;
      if (Object.keys(changed).length) {
        pendingSettings = { ...pendingSettings, ...changed };
        settingsSaver.schedule();
      }
    }
  });
  const onHide = (): void => flushPersistence();
  addEventListener('pagehide', onHide);
  return () => {
    unsub();
    removeEventListener('pagehide', onHide);
    failedOnce = { tabs: false, settings: false };
  };
}
