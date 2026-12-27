import type { Settings } from '../../../../shared/types.ts';
import { type DB, get, run, parseJson } from '../sqlite.ts';

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  theme: 'system',
  layout: 'stacked',
  sendMode: 'proxy',
  sidebarWidth: 280,
  sidebarCollapsed: false,
  splitRatio: 0.45,
  activeEnvironmentId: null,
  activeTabId: null,
  historyLimit: 500,
  historyMaxBodyBytes: 1048576,
});

const KEY = 'settings';

/** Stored settings merged over defaults (so new fields get their default). */
export function getSettings(db: DB): Settings {
  const row = get(db, 'SELECT value FROM settings WHERE key = :key', { key: KEY });
  const stored = row ? parseJson<Partial<Settings>>(row.value) : {};
  return { ...DEFAULT_SETTINGS, ...stored };
}

/** Merges an already-validated patch into the stored settings. */
export function updateSettings(db: DB, patch: Partial<Settings>): Settings {
  const next: Settings = { ...getSettings(db), ...patch };
  run(db, 'INSERT INTO settings (key, value) VALUES (:key, :value) ON CONFLICT(key) DO UPDATE SET value = excluded.value', {
    key: KEY,
    value: JSON.stringify(next),
  });
  return next;
}
