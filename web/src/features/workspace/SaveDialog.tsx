import { useRef, useState } from 'react';
import { tabTitle } from '../../lib/request/title.ts';
import { findSaved } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { createCollection, saveNewRequest } from '../../store/workspace.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Input } from '../../ui/Input.tsx';
import { Select } from '../../ui/Select.tsx';
import s from './Forms.module.css';

const NEW = '__new';

export function SaveDialog({ tabId, saveAs, onClose }: { tabId: string; saveAs: boolean; onClose: () => void }) {
  const tab = useApp((st) => st.tabs.find((t) => t.id === tabId));
  const cols = useApp((st) => st.collections);
  const current = findSaved(cols, tab?.savedRequestId);
  const [name, setName] = useState(() => (tab ? (tab.title ?? tabTitle(tab)).slice(0, 120) : ''));
  const [col, setCol] = useState<string>(current?.col.id ?? cols[0]?.id ?? NEW);
  const [newName, setNewName] = useState(cols.length ? '' : 'My collection');
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const save = async (): Promise<void> => {
    if (!tab || busy) return;
    setBusy(true);
    let colId: string | null = col;
    if (col === NEW) {
      if (!newName.trim()) {
        setBusy(false);
        return;
      }
      colId = await createCollection(newName.trim());
    }
    if (colId && (await saveNewRequest(tab.id, colId, name.trim() || 'Untitled request'))) onClose();
    setBusy(false);
  };
  const enter = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={saveAs ? 'Save as' : 'Save request'}
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        nameRef.current?.select();
      }}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy || (col === NEW && !newName.trim())}>
            Save
          </Button>
        </>
      }
    >
      <label className={s.field}>
        <span className={s.label}>Request name</span>
        <Input ref={nameRef} value={name} onChange={(e) => setName(e.currentTarget.value)} onKeyDown={enter} />
      </label>
      <div className={s.field}>
        <span className={s.label} id="save-col-label">Collection</span>
        <Select label="Collection" value={col} onChange={setCol} options={[...cols.map((c) => ({ value: c.id, label: c.name })), { value: NEW, label: '+ New collection…', sepBefore: cols.length > 0 }]} />
      </div>
      {col === NEW && (
        <label className={s.field}>
          <span className={s.label}>New collection name</span>
          <Input value={newName} placeholder="Collection name" onChange={(e) => setNewName(e.currentTarget.value)} onKeyDown={enter} />
        </label>
      )}
    </Dialog>
  );
}
