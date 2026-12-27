import type { Settings } from '../../../shared/types.ts';
import { setState } from './store.ts';

export function updateSettings(patch: Partial<Settings>): void {
  setState((s) => ({ settings: { ...s.settings, ...patch } }));
}
