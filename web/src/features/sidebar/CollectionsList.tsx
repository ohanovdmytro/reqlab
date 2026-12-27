import { ChevronDown, Folder, FolderInput, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { CollectionWithRequests, SavedRequest } from '../../../../shared/types.ts';
import { isStandardMethod } from '../../lib/request/model.ts';
import { selectActiveTab } from '../../store/selectors.ts';
import { setState, useApp } from '../../store/store.ts';
import { moveSavedRequest } from '../../store/workspace.ts';
import { IconButton } from '../../ui/Button.tsx';
import { cx } from '../../ui/cx.ts';
import { Kbd, MOD } from '../../ui/Kbd.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { confirmDeleteCollection, confirmDeleteRequest, openSaved, promptRenameCollection, promptRenameRequest } from './collectionActions.ts';
import { ensureOneTabStop, useRovingList } from './useRovingList.ts';
import s from './List.module.css';

function toggle(id: string): void {
  setState((st) => {
    const closed = { ...st.closedCollections };
    if (closed[id]) delete closed[id];
    else closed[id] = true;
    return { closedCollections: closed };
  });
}

function RequestRow({ r, col, cols, active }: { r: SavedRequest; col: CollectionWithRequests; cols: CollectionWithRequests[]; active: boolean }) {
  const m = r.request.method;
  return (
    <div
      data-row
      role="treeitem"
      aria-selected={active}
      tabIndex={-1}
      className={cx(s.row, s.nested, active && s.active)}
      title={`${m} ${r.request.url}`}
      onClick={() => openSaved(r)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') openSaved(r);
        else if (e.key === 'F2') void promptRenameRequest(r);
        else if (e.key === 'Delete') void confirmDeleteRequest(r, col.name);
      }}
    >
      <span className={cx(s.method, isStandardMethod(m) ? `m-${m}` : 'm-other')}>{m.slice(0, 7)}</span>
      <span className={s.name}>{r.name}</span>
      <span className={s.actions} onClick={(e) => e.stopPropagation()}>
        <Menu
          align="end"
          trigger={<IconButton size="sm" tabIndex={-1} label="Request actions" icon={<MoreHorizontal />} />}
          items={[
            { label: 'Rename…', icon: <Pencil />, hint: 'F2', onSelect: () => void promptRenameRequest(r) },
            {
              type: 'sub',
              label: 'Move to',
              icon: <FolderInput />,
              items: cols.filter((c) => c.id !== col.id).length
                ? cols.filter((c) => c.id !== col.id).map((c) => ({ label: c.name, onSelect: () => void moveSavedRequest(r.id, c.id) }))
                : [{ type: 'note', text: 'No other collections' }],
            },
            { type: 'sep' },
            { label: 'Delete', icon: <Trash2 />, danger: true, hint: 'Del', onSelect: () => void confirmDeleteRequest(r, col.name) },
          ]}
        />
      </span>
    </div>
  );
}

export function CollectionsList({ filter }: { filter: string }) {
  const cols = useApp((st) => st.collections);
  const closed = useApp((st) => st.closedCollections);
  const activeSaved = useApp((st) => selectActiveTab(st)?.savedRequestId ?? null);
  const ref = useRef<HTMLDivElement>(null);
  const roving = useRovingList(ref);
  useLayoutEffect(() => ensureOneTabStop(ref.current), [cols, closed, filter]);
  const q = filter.trim().toLowerCase();
  const match = (...xs: string[]): boolean => !q || xs.some((x) => x.toLowerCase().includes(q));

  if (!cols.length) {
    return (
      <div className={s.empty}>
        No collections yet.
        <br />
        Save a request with <Kbd>{`${MOD} S`}</Kbd> or create one with the folder button.
      </div>
    );
  }
  const shown = cols
    .map((c) => ({ c, reqs: c.requests.filter((r) => match(c.name, r.name, r.request.url, r.request.method)) }))
    .filter(({ c, reqs }) => !q || reqs.length || match(c.name));
  if (!shown.length) return <div className={s.empty}>Nothing matches the filter.</div>;
  return (
    <div ref={ref} role="tree" aria-label="Collections" className={s.list} onKeyDown={roving.onKeyDown} onFocus={roving.onFocus}>
      {shown.map(({ c, reqs }) => {
        const open = !!q || !closed[c.id];
        return (
          <div key={c.id} role="group">
            <div
              data-row
              role="treeitem"
              aria-expanded={open}
              tabIndex={-1}
              className={cx(s.row, s.colHead)}
              onClick={() => toggle(c.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ' || (e.key === 'ArrowRight' && !open) || (e.key === 'ArrowLeft' && open)) {
                  e.preventDefault();
                  toggle(c.id);
                } else if (e.key === 'F2') void promptRenameCollection(c);
                else if (e.key === 'Delete') void confirmDeleteCollection(c);
              }}
            >
              <ChevronDown className={cx(s.chev, !open && s.chevClosed)} aria-hidden />
              <Folder className={s.folder} aria-hidden />
              <span className={s.name}>{c.name}</span>
              <span className={s.count}>{c.requests.length}</span>
              <span className={s.actions} onClick={(e) => e.stopPropagation()}>
                <IconButton size="sm" tabIndex={-1} label="Rename collection" icon={<Pencil />} onClick={() => void promptRenameCollection(c)} />
                <IconButton size="sm" tabIndex={-1} label="Delete collection" icon={<Trash2 />} onClick={() => void confirmDeleteCollection(c)} />
              </span>
            </div>
            {open && (
              <div role="group">
                {reqs.length ? reqs.map((r) => <RequestRow key={r.id} r={r} col={c} cols={cols} active={r.id === activeSaved} />) : <div className={s.emptyRow}>Empty</div>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
