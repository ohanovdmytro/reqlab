import { create } from 'zustand';
import type { Settings } from '../../../shared/types.ts';
import type { AppState, TabRuntime, TabUi } from './types.ts';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  layout: 'stacked',
  sendMode: 'proxy',
  sidebarWidth: 280,
  sidebarCollapsed: false,
  splitRatio: 0.45,
  activeEnvironmentId: null,
  activeTabId: null,
  historyLimit: 1000,
  historyMaxBodyBytes: 1024 * 1024,
};

export const defaultUi = (): TabUi => ({ reqTab: 'params', respTab: 'body', view: 'pretty', wrap: false, headersBulk: false });

export const newRuntime = (): TabRuntime => ({
  ui: defaultUi(),
  inflight: null,
  response: null,
  cancelled: null,
  responseLoad: 'idle',
  urlError: null,
  focusUrl: 0,
  rename: 0,
});

export const useApp = create<AppState>()(() => ({
  status: 'loading',
  bootError: null,
  server: null,
  settings: DEFAULT_SETTINGS,
  tabs: [],
  runtime: {},
  collections: [],
  environments: [],
  history: { items: [], nextCursor: null, q: '', loading: false },
  sidebarTab: 'history',
  closedCollections: {},
  modal: { kind: 'none' },
  toasts: [],
}));

export const getState = useApp.getState;
export const setState = useApp.setState;

/** Updates one tab's runtime entry (creating it when missing). */
export function patchRuntime(tabId: string, patch: Partial<TabRuntime> | ((r: TabRuntime) => Partial<TabRuntime>)): void {
  setState((s) => {
    const cur = s.runtime[tabId] ?? newRuntime();
    const p = typeof patch === 'function' ? patch(cur) : patch;
    return { runtime: { ...s.runtime, [tabId]: { ...cur, ...p } } };
  });
}

export function patchUi(tabId: string, patch: Partial<TabUi>): void {
  patchRuntime(tabId, (r) => ({ ui: { ...r.ui, ...patch } }));
}

export function openModal(modal: import('./types.ts').ModalState): void {
  setState({ modal });
}
export const closeModal = (): void => setState({ modal: { kind: 'none' } });
