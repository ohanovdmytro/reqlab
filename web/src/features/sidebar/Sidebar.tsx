import { FolderPlus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { clearHistory, searchHistory } from '../../store/history.ts';
import { confirmDialog, promptDialog } from '../../store/dialogs.ts';
import { getState, setState, useApp } from '../../store/store.ts';
import { createCollection } from '../../store/workspace.ts';
import { IconButton } from '../../ui/Button.tsx';
import { Tabs } from '../../ui/Tabs.tsx';
import { CollectionsList } from './CollectionsList.tsx';
import { HistoryList } from './HistoryList.tsx';
import s from './Sidebar.module.css';

export function Sidebar() {
  const tab = useApp((st) => st.sidebarTab);
  const [filter, setFilter] = useState('');
  const [colFilter, setColFilter] = useState('');
  const value = tab === 'history' ? filter : colFilter;

  useEffect(() => {
    if (tab !== 'history') return;
    if (filter === getState().history.q) return;
    const t = setTimeout(() => void searchHistory(filter), 250);
    return () => clearTimeout(t);
  }, [filter, tab]);

  const onAction = async (): Promise<void> => {
    if (tab === 'collections') {
      const name = await promptDialog({ title: 'New collection', label: 'Name', value: '', okLabel: 'Create' });
      if (name) await createCollection(name);
      return;
    }
    if (!getState().history.items.length) return;
    const ok = await confirmDialog({ title: 'Clear history?', message: 'Remove every history entry? Responses stored with them are deleted too.', okLabel: 'Clear history', danger: true });
    if (ok === true) await clearHistory();
  };

  return (
    <aside className={s.sidebar} aria-label="History and collections">
      <Tabs
        idPrefix="sb"
        label="Sidebar"
        className={s.tabs}
        items={[
          { id: 'history', label: 'History' },
          { id: 'collections', label: 'Collections' },
        ]}
        value={tab}
        onChange={(v) => setState({ sidebarTab: v })}
      />
      <div className={s.tools}>
        <div className={s.filter}>
          <Search aria-hidden className={s.filterIcon} />
          <input
            className={s.filterInput}
            value={value}
            placeholder={tab === 'history' ? 'Search history' : 'Filter collections'}
            aria-label={tab === 'history' ? 'Search history' : 'Filter collections'}
            spellCheck={false}
            onChange={(e) => (tab === 'history' ? setFilter : setColFilter)(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && value) {
                e.stopPropagation();
                (tab === 'history' ? setFilter : setColFilter)('');
              }
            }}
          />
        </div>
        {tab === 'history' ? (
          <IconButton label="Clear history" icon={<Trash2 />} onClick={() => void onAction()} />
        ) : (
          <IconButton label="New collection" icon={<FolderPlus />} onClick={() => void onAction()} />
        )}
      </div>
      <div id="sb-panel" role="tabpanel" aria-labelledby={`sb-tab-${tab}`} className={s.panel}>
        {tab === 'history' ? <HistoryList filtered={!!filter.trim()} /> : <CollectionsList filter={colFilter} />}
      </div>
    </aside>
  );
}
