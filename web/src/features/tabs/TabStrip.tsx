import { ChevronDown, MoreHorizontal, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { isStandardMethod } from '../../lib/request/model.ts';
import { tabTitle } from '../../lib/request/title.ts';
import { selectActiveTab } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { activateTab, closeOtherTabs, closeTab, duplicateTab, newBlankTab, startRename } from '../../store/tabs.ts';
import { IconButton } from '../../ui/Button.tsx';
import { cx } from '../../ui/cx.ts';
import { Menu } from '../../ui/Menu.tsx';
import { TabItem } from './TabItem.tsx';
import s from './TabStrip.module.css';

/** Request tabs: shrink to 100 px, then scroll with edge fades and an overflow list (finding 5). */
export function TabStrip() {
  const tabs = useApp((st) => st.tabs);
  const active = useApp(selectActiveTab);
  const list = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = (): void => {
    const el = list.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdges((p) => (p.left === left && p.right === right ? p : { left, right }));
  };
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>(`[data-tab-id="${active?.id ?? ''}"]`);
    const box = list.current;
    if (el && box) {
      const l = el.offsetLeft;
      const r = l + el.offsetWidth;
      if (l < box.scrollLeft + 24) box.scrollLeft = Math.max(0, l - 24);
      else if (r > box.scrollLeft + box.clientWidth - 24) box.scrollLeft = r - box.clientWidth + 24;
    }
    measure();
  }, [active?.id, tabs.length]);

  const onArrow = (e: KeyboardEvent<HTMLDivElement>): void => {
    const focusedId = (e.currentTarget as HTMLElement).dataset.tabId;
    const i = tabs.findIndex((t) => t.id === focusedId);
    let n = -1;
    if (e.key === 'ArrowRight') n = Math.min(tabs.length - 1, i + 1);
    else if (e.key === 'ArrowLeft') n = Math.max(0, i - 1);
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    if (n < 0) return;
    e.preventDefault();
    const t = tabs[n]!;
    activateTab(t.id);
    requestAnimationFrame(() => document.getElementById(`tab-${t.id}`)?.focus());
  };

  const overflow = edges.left || edges.right;
  const a = active;
  return (
    <div className={s.strip}>
      <div className={cx(s.scroller, edges.left && s.fadeL, edges.right && s.fadeR)}>
        <div ref={list} className={s.list} role="tablist" aria-label="Request tabs" onScroll={measure}>
          {tabs.map((t) => (
            <TabItem key={t.id} tab={t} active={t.id === a?.id} onArrow={onArrow} />
          ))}
        </div>
      </div>
      <div className={s.actions}>
        {overflow && (
          <Menu
            align="end"
            trigger={<IconButton size="sm" label="All tabs" icon={<ChevronDown />} />}
            items={tabs.map((t) => ({
              label: (
                <span className={s.menuRow}>
                  <span className={cx(s.method, isStandardMethod(t.request.method) ? `m-${t.request.method}` : 'm-other')}>{t.request.method.slice(0, 6)}</span>
                  <span className={s.menuName}>{tabTitle(t)}</span>
                </span>
              ),
              hint: t.id === a?.id ? '●' : undefined,
              onSelect: () => activateTab(t.id),
            }))}
          />
        )}
        <IconButton size="sm" label="New tab" shortcut="Alt N" icon={<Plus />} onClick={newBlankTab} />
        {a && (
          <Menu
            align="end"
            trigger={<IconButton size="sm" label="Tab actions" icon={<MoreHorizontal />} />}
            items={[
              { label: 'New tab', hint: 'Alt N', onSelect: newBlankTab },
              { label: 'Rename tab', hint: 'F2', onSelect: () => startRename(a.id) },
              { label: 'Duplicate tab', onSelect: () => duplicateTab(a.id) },
              { type: 'sep' },
              { label: 'Close tab', hint: 'Alt W', onSelect: () => void closeTab(a.id) },
              { label: 'Close other tabs', disabled: tabs.length < 2, onSelect: () => void closeOtherTabs(a.id) },
            ]}
          />
        )}
      </div>
    </div>
  );
}
