import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { HistorySummary } from '../../../../shared/types.ts';
import { dayLabel, fmtClock, fmtMs } from '../../lib/format/units.ts';
import { isStandardMethod } from '../../lib/request/model.ts';
import { displayParts } from '../../lib/url/url.ts';
import { deleteHistoryItem, loadMoreHistory } from '../../store/history.ts';
import { openHistoryItem } from '../../store/send.ts';
import { useApp } from '../../store/store.ts';
import { IconButton } from '../../ui/Button.tsx';
import { cx } from '../../ui/cx.ts';
import { ensureOneTabStop, useRovingList } from './useRovingList.ts';
import s from './List.module.css';

const statusCls = (h: HistorySummary): string => (h.status == null ? s.st5! : h.status < 300 ? s.st2! : h.status < 400 ? s.st3! : h.status < 500 ? s.st4! : s.st5!);

function Row({ h }: { h: HistorySummary }) {
  const { host, path } = displayParts(h.url);
  const open = (): void => void openHistoryItem(h.id);
  return (
    <div
      data-row
      role="listitem"
      tabIndex={-1}
      className={s.row}
      title={`${h.method} ${h.url}\n${new Date(h.createdAt).toLocaleString()}${h.status != null ? ` · ${h.status}` : h.errorCode ? ` · ${h.errorCode}` : ''} · ${fmtMs(h.totalMs)}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter') open();
        else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          void deleteHistoryItem(h.id);
        }
      }}
    >
      <span className={cx(s.method, isStandardMethod(h.method) ? `m-${h.method}` : 'm-other')}>{h.method.slice(0, 7)}</span>
      <span className={s.main}>
        <span className={s.path}>{path}</span>
        <span className={s.host}>{host}</span>
      </span>
      <span className={s.meta}>
        <span className={statusCls(h)}>{h.status ?? 'ERR'}</span>
        <span>{fmtClock(h.createdAt)}</span>
      </span>
      <span className={cx(s.actions, s.histActions)}>
        <IconButton
          size="sm"
          tabIndex={-1}
          label="Remove from history"
          icon={<X />}
          onClick={(e) => {
            e.stopPropagation();
            void deleteHistoryItem(h.id);
          }}
        />
      </span>
    </div>
  );
}

/** History grouped by day; path-first rows (finding 4); infinite scroll by cursor. */
export function HistoryList({ filtered }: { filtered: boolean }) {
  const { items, nextCursor, loading } = useApp((st) => st.history);
  const ref = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const roving = useRovingList(ref);
  useLayoutEffect(() => ensureOneTabStop(ref.current), [items]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !nextCursor) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && void loadMoreHistory(), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [nextCursor, items.length]);

  if (!items.length) {
    return <div className={s.empty}>{loading ? 'Loading…' : filtered ? 'No history matches the search.' : 'Requests you send appear here, grouped by day.'}</div>;
  }
  const out: React.ReactNode[] = [];
  let last = '';
  const now = Date.now();
  for (const h of items) {
    const d = dayLabel(h.createdAt, now);
    if (d !== last) {
      out.push(
        <div key={`g-${h.id}`} className={cx(s.group, 'caps')} role="presentation">
          {d}
        </div>,
      );
      last = d;
    }
    out.push(<Row key={h.id} h={h} />);
  }
  return (
    <div ref={ref} role="list" aria-label="History" className={s.list} onKeyDown={roving.onKeyDown} onFocus={roving.onFocus}>
      {out}
      <div ref={sentinel} className={s.more}>
        {nextCursor ? (loading ? 'Loading…' : '') : ''}
      </div>
    </div>
  );
}
