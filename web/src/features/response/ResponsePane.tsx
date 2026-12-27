import { useEffect, useState } from 'react';
import type { TabState } from '../../../../shared/types.ts';
import { selectRuntime } from '../../store/selectors.ts';
import { cancel, loadLastResponse } from '../../store/send.ts';
import { patchUi, useApp } from '../../store/store.ts';
import type { RespTab } from '../../store/types.ts';
import { cx } from '../../ui/cx.ts';
import { ProgressBar, Skeleton } from '../../ui/Progress.tsx';
import { Tabs } from '../../ui/Tabs.tsx';
import { CookiesView } from './CookiesView.tsx';
import { EmptyState } from './EmptyState.tsx';
import { ErrorView } from './ErrorView.tsx';
import { HeadersView } from './HeadersView.tsx';
import { RedirectList } from './RedirectList.tsx';
import { ResponseBody } from './ResponseBody.tsx';
import { SentRequestView } from './SentRequestView.tsx';
import { StatusLine } from './StatusLine.tsx';
import { useElapsed } from './useElapsed.ts';
import s from './ResponsePane.module.css';

export function ResponsePane({ tab }: { tab: TabState }) {
  const rt = useApp((st) => selectRuntime(st, tab.id));
  const [redirOpen, setRedirOpen] = useState(false);
  const elapsed = useElapsed(rt.inflight?.startedAt ?? null);
  const loading = !!rt.inflight && elapsed >= 150;
  const response = rt.response;

  useEffect(() => {
    if (tab.lastHistoryId && !rt.response && !rt.inflight && rt.responseLoad === 'idle') void loadLastResponse(tab.id);
  }, [tab.id, tab.lastHistoryId, rt.response, rt.inflight, rt.responseLoad]);
  useEffect(() => setRedirOpen(false), [response]);

  const status = <StatusLine response={response} cancelled={rt.cancelled} inflight={rt.inflight} elapsed={elapsed} redirectsOpen={redirOpen} onToggleRedirects={() => setRedirOpen(!redirOpen)} onCancel={() => cancel(tab.id)} />;

  if (!response) {
    if (rt.inflight || rt.responseLoad === 'loading') {
      return (
        <div className={s.pane}>
          {status}
          <div className={s.barSlot}>{loading && <ProgressBar label="Waiting for response" />}</div>
          {(loading || rt.responseLoad === 'loading') && <Skeleton />}
        </div>
      );
    }
    return (
      <div className={s.pane}>
        <EmptyState lostResponse={rt.responseLoad === 'error'} />
      </div>
    );
  }

  const r = response.result;
  const items: { id: RespTab; label: string; count?: number }[] = r.ok
    ? [
        { id: 'body', label: 'Body' },
        { id: 'headers', label: 'Headers', count: r.headers.length },
        { id: 'cookies', label: 'Cookies', count: r.headers.filter((h) => h[0].toLowerCase() === 'set-cookie').length },
        { id: 'request', label: 'Request' },
      ]
    : [
        { id: 'body', label: response.cancelled ? 'Response' : 'Error' },
        { id: 'request', label: 'Request' },
      ];
  const active = items.some((i) => i.id === rt.ui.respTab) ? rt.ui.respTab : 'body';
  return (
    <div className={s.pane}>
      {status}
      <div className={s.barSlot}>{loading && <ProgressBar label="Waiting for response" />}</div>
      <div className={cx(s.content, loading && s.dimmed)} aria-busy={loading || undefined}>
        {r.ok && r.redirects.length > 0 && <RedirectList result={r} open={redirOpen} />}
        <Tabs idPrefix={`resp-${tab.id}`} label="Response sections" items={items} value={active} onChange={(v) => patchUi(tab.id, { respTab: v })} />
        <div id={`resp-${tab.id}-panel`} role="tabpanel" aria-labelledby={`resp-${tab.id}-tab-${active}`} className={s.panel}>
          {active === 'request' ? (
            <SentRequestView response={response} />
          ) : !r.ok ? (
            <ErrorView tabId={tab.id} response={response} />
          ) : active === 'headers' ? (
            <HeadersView result={r} mode={response.mode} />
          ) : active === 'cookies' ? (
            <CookiesView result={r} mode={response.mode} />
          ) : (
            <ResponseBody tab={tab} response={response} result={r} />
          )}
        </div>
      </div>
    </div>
  );
}
