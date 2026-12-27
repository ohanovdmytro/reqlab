import { selectActiveTab, findSaved } from '../../store/selectors.ts';
import { getState, setState } from '../../store/store.ts';
import { updateSavedRequest } from '../../store/workspace.ts';

/** ⌘S: update the saved request, or ask where to save it. */
export function saveTab(tabId: string, saveAs: boolean): void {
  const s = getState();
  const tab = s.tabs.find((t) => t.id === tabId);
  if (!tab) return;
  if (!saveAs && findSaved(s.collections, tab.savedRequestId)) {
    void updateSavedRequest(tabId);
    return;
  }
  setState({ modal: { kind: 'save', tabId, saveAs } });
}

export function saveActiveTab(saveAs: boolean): void {
  const t = selectActiveTab(getState());
  if (t) saveTab(t.id, saveAs);
}
