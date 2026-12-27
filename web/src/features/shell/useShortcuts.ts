import { useEffect } from 'react';
import { selectActiveTab } from '../../store/selectors.ts';
import { send } from '../../store/send.ts';
import { getState, setState } from '../../store/store.ts';
import { activateTab, closeTab, newBlankTab } from '../../store/tabs.ts';
import { patchRuntime } from '../../store/store.ts';
import { updateSettings } from '../../store/settings.ts';
import { isMac } from '../../ui/Kbd.tsx';
import { saveActiveTab } from '../workspace/saveFlow.ts';

/** Global keyboard shortcuts (inactive while a dialog is open). */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const s = getState();
      if (s.modal.kind !== 'none' || document.querySelector('[role="dialog"][data-state="open"]')) return;
      const mod = isMac ? e.metaKey : e.ctrlKey;
      const tab = selectActiveTab(s);
      if (!tab) return;
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        void send(tab.id);
      } else if (mod && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveActiveTab(e.shiftKey);
      } else if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        updateSettings({ sidebarCollapsed: !s.settings.sidebarCollapsed });
      } else if (e.altKey && !mod && !e.shiftKey) {
        if (e.code === 'KeyN') {
          e.preventDefault();
          newBlankTab();
        } else if (e.code === 'KeyW') {
          e.preventDefault();
          void closeTab(tab.id);
        } else if (e.code === 'KeyL') {
          e.preventDefault();
          patchRuntime(tab.id, { focusUrl: Date.now() });
        } else {
          const d = e.code.match(/^Digit([1-9])$/);
          const target = d ? s.tabs[Number(d[1]) - 1] : undefined;
          if (target) {
            e.preventDefault();
            activateTab(target.id);
          }
        }
      } else if (e.key === '?' && e.shiftKey && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement) && !(e.target as HTMLElement).isContentEditable) {
        setState({ modal: { kind: 'shortcuts' } });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
