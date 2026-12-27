import { X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { TabState } from '../../../../shared/types.ts';
import { isStandardMethod } from '../../lib/request/model.ts';
import { tabTitle, tabTooltip } from '../../lib/request/title.ts';
import { showsDirtyDot } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { activateTab, closeTab, renameTab, startRename } from '../../store/tabs.ts';
import { cx } from '../../ui/cx.ts';
import { Spinner } from '../../ui/Progress.tsx';
import s from './TabStrip.module.css';

interface Props {
  tab: TabState;
  active: boolean;
  onArrow: (e: KeyboardEvent<HTMLDivElement>) => void;
}

export function TabItem({ tab, active, onArrow }: Props) {
  const inflight = useApp((st) => !!st.runtime[tab.id]?.inflight);
  const renameReq = useApp((st) => st.runtime[tab.id]?.rename ?? 0);
  const [renaming, setRenaming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const seen = useRef(renameReq);
  useEffect(() => {
    if (renameReq !== seen.current) {
      seen.current = renameReq;
      setRenaming(true);
    }
  }, [renameReq]);
  useEffect(() => {
    if (renaming) input.current?.select();
  }, [renaming]);

  const m = tab.request.method || 'GET';
  const title = tabTitle(tab);
  const dirty = showsDirtyDot(tab);
  const commit = (save: boolean): void => {
    if (save && input.current) renameTab(tab.id, input.current.value);
    setRenaming(false);
  };

  return (
    <div
      role="tab"
      id={`tab-${tab.id}`}
      data-tab-id={tab.id}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      className={cx(s.tab, active && s.active, (dirty || inflight) && s.dirtyTab)}
      title={tabTooltip(tab)}
      onClick={() => activateTab(tab.id)}
      onAuxClick={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          void closeTab(tab.id);
        }
      }}
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onDoubleClick={() => startRename(tab.id)}
      onKeyDown={(e) => {
        if (renaming) return;
        if (e.key === 'F2') {
          e.preventDefault();
          startRename(tab.id);
        } else if (e.key === 'Delete') {
          e.preventDefault();
          void closeTab(tab.id);
        } else onArrow(e);
      }}
    >
      <span className={cx(s.method, isStandardMethod(m) ? `m-${m}` : 'm-other')}>{m.length > 6 ? m.slice(0, 6) : m}</span>
      {renaming ? (
        <input
          ref={input}
          className={s.rename}
          defaultValue={tab.title ?? title}
          aria-label="Tab name"
          spellCheck={false}
          onClick={(e) => e.stopPropagation()}
          onBlur={() => commit(true)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commit(true);
            else if (e.key === 'Escape') commit(false);
          }}
        />
      ) : (
        <span className={s.name}>{title}</span>
      )}
      <span className={s.end}>
        <span className={s.slot} aria-hidden={!inflight && !dirty}>
          {inflight ? <Spinner label="Request in flight" /> : dirty ? <span className={s.dot} role="img" aria-label="Unsaved changes" /> : null}
        </span>
        <button
          type="button"
          className={s.close}
          tabIndex={-1}
          aria-label={`Close ${title}`}
          onClick={(e) => {
            e.stopPropagation();
            void closeTab(tab.id);
          }}
        >
          <X aria-hidden />
        </button>
      </span>
    </div>
  );
}
