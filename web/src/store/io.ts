import { plural } from '../lib/format/plural.ts';
import { api, errorMessage } from '../api/client.ts';
import { flushPersistence } from './persist.ts';
import { applyBootstrap } from './boot.ts';
import { recomputeAllDirty } from './tabs.ts';
import { toast, toastError } from './toasts.ts';
import { confirmDialog } from './dialogs.ts';

function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export { saveBlob };

export async function exportWorkspace(withHistory: boolean): Promise<void> {
  try {
    const data = await api.exportWorkspace(withHistory);
    saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `reqlab-workspace-${new Date().toISOString().slice(0, 10)}.json`);
    toast(`Exported ${plural(data.collections.length, 'collection')}, ${plural(data.environments.length, 'environment')}${withHistory ? `, ${plural(data.history?.length ?? 0, 'history entry', 'history entries')}` : ''}.`);
  } catch (e) {
    toastError(`Export failed: ${errorMessage(e)}`);
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): number => (Array.isArray(v) ? v.length : 0);

/** Asks for merge/replace, then imports via the server and reloads state from its answer. */
export async function importWorkspaceFile(file: File): Promise<void> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch (e) {
    toastError(`Not a valid JSON file: ${errorMessage(e)}`);
    return;
  }
  if (!isRecord(data) || data.format !== 'reqlab-workspace') {
    toastError('This file is not a reqlab workspace export.');
    return;
  }
  const choice = await confirmDialog({
    title: 'Import workspace',
    message: `The file has ${plural(count(data.collections), 'collection')}, ${plural(count(data.environments), 'environment')} and ${plural(count(data.history), 'history entry', 'history entries')}. Merge them into your workspace, or replace your collections, environments and history?`,
    okLabel: 'Replace',
    danger: true,
    extra: { label: 'Merge', value: 'merge' },
  });
  if (choice !== true && choice !== 'merge') return;
  flushPersistence();
  try {
    const b = await api.importWorkspace(data, choice === 'merge' ? 'merge' : 'replace');
    applyBootstrap(b);
    recomputeAllDirty();
    toast('Workspace imported');
  } catch (e) {
    toastError(`Import failed: ${errorMessage(e)}`);
  }
}

export function pickFile(accept: string, onFile: (f: File) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.hidden = true;
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    input.remove();
    if (f) onFile(f);
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.append(input);
  input.click();
}

/** Replaces collections, environments and history with nothing (after confirmation). */
export async function resetWorkspace(): Promise<void> {
  const ok = await confirmDialog({ title: 'Reset workspace?', message: 'This deletes all collections, environments and history on this reqlab server. Export first if you want a backup.', okLabel: 'Reset everything', danger: true });
  if (ok !== true) return;
  try {
    const b = await api.importWorkspace({ format: 'reqlab-workspace', version: 1, exportedAt: Date.now(), collections: [], environments: [], history: [] }, 'replace');
    applyBootstrap(b);
    toast('Workspace reset');
  } catch (e) {
    toastError(`Reset failed: ${errorMessage(e)}`);
  }
}
