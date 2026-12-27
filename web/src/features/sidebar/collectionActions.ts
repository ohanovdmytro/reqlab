import { plural } from '../../lib/format/plural.ts';
import type { CollectionWithRequests, SavedRequest } from '../../../../shared/types.ts';
import { cloneRequest } from '../../lib/request/model.ts';
import { confirmDialog, promptDialog } from '../../store/dialogs.ts';
import { getState } from '../../store/store.ts';
import { activateTab, openRequest } from '../../store/tabs.ts';
import { deleteCollection, deleteSavedRequest, renameCollection, renameSavedRequest } from '../../store/workspace.ts';

export function openSaved(r: SavedRequest): void {
  const existing = getState().tabs.find((t) => t.savedRequestId === r.id);
  if (existing) activateTab(existing.id);
  else openRequest(cloneRequest(r.request), { title: r.name, savedRequestId: r.id });
}

export async function promptRenameCollection(c: CollectionWithRequests): Promise<void> {
  const n = await promptDialog({ title: 'Rename collection', label: 'Name', value: c.name, okLabel: 'Rename' });
  if (n && n !== c.name) await renameCollection(c.id, n);
}

export async function confirmDeleteCollection(c: CollectionWithRequests): Promise<void> {
  const ok = await confirmDialog({ title: 'Delete collection?', message: c.requests.length ? `Delete "${c.name}" and its ${plural(c.requests.length, 'request')}? This cannot be undone.` : `Delete the empty collection "${c.name}"?`, okLabel: 'Delete', danger: true });
  if (ok === true) await deleteCollection(c.id);
}

export async function promptRenameRequest(r: SavedRequest): Promise<void> {
  const n = await promptDialog({ title: 'Rename request', label: 'Name', value: r.name, okLabel: 'Rename' });
  if (n && n !== r.name) await renameSavedRequest(r.id, n);
}

export async function confirmDeleteRequest(r: SavedRequest, colName: string): Promise<void> {
  const ok = await confirmDialog({ title: 'Delete request?', message: `Delete "${r.name}" from "${colName}"?`, okLabel: 'Delete', danger: true });
  if (ok === true) await deleteSavedRequest(r.id);
}
