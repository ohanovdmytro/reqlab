import { getState, setState } from './store.ts';
import type { Toast } from './types.ts';

let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export function dismissToast(id: number): void {
  clearTimeout(timers.get(id));
  timers.delete(id);
  setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

/** Bottom-right toasts: max 3, an identical message replaces the older one. */
export function toast(message: string, kind: Toast['kind'] = 'info'): void {
  const dup = getState().toasts.find((t) => t.message === message && t.kind === kind);
  if (dup) dismissToast(dup.id);
  const id = nextId++;
  setState((s) => ({ toasts: [...s.toasts, { id, message, kind }].slice(-3) }));
  timers.set(id, setTimeout(() => dismissToast(id), kind === 'error' ? 6000 : 3000));
}

export const toastError = (message: string): void => toast(message, 'error');
