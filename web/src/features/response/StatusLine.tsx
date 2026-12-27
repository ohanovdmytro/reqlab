import { ChevronDown, Info } from 'lucide-react';
import { fmtBytes, fmtMs } from '../../lib/format/units.ts';
import { statusClass, statusText } from '../../lib/http/status.ts';
import type { Inflight, ResponseState } from '../../store/types.ts';
import { cx } from '../../ui/cx.ts';
import { Popover } from '../../ui/Popover.tsx';
import s from './StatusLine.module.css';

interface Props {
  response: ResponseState | null;
  /** The last send was cancelled; `response` is the earlier one still shown. */
  cancelled: { totalMs: number } | null;
  inflight: Inflight | null;
  elapsed: number;
  redirectsOpen: boolean;
  onToggleRedirects: () => void;
  onCancel: () => void;
}

const PILL: Record<string, string> = { info: s.sInfo!, ok: s.s2xx!, redirect: s.s3xx!, client: s.s4xx!, server: s.s5xx!, error: s.s5xx!, cancelled: s.sCancel! };

/** status pill · time · size, details in a popover (finding 18); loading timer in place. */
export function StatusLine({ response, cancelled: cancelledSend, inflight, elapsed, redirectsOpen, onToggleRedirects, onCancel }: Props) {
  const loading = !!inflight && elapsed >= 150;
  if (loading) {
    return (
      <div className={s.line} role="status">
        <span className={cx(s.pill, s.sInfo)}>Sending</span>
        <span className={s.time}>{(elapsed / 1000).toFixed(1)} s</span>
        {elapsed >= 1000 && (
          <>
            <span className={s.muted}>Waiting for response…</span>
            <button type="button" className={s.link} onClick={onCancel}>
              Cancel
            </button>
          </>
        )}
      </div>
    );
  }
  if (!response) return <div className={s.line} />;
  const r = response.result;
  if (cancelledSend) {
    return (
      <div className={s.line} role="status">
        <span className={cx(s.pill, s.sCancel)}>Cancelled</span>
        <span className={s.time}>{fmtMs(cancelledSend.totalMs)}</span>
        <span className={s.dot} aria-hidden>·</span>
        <span className={s.muted}>Showing the previous response</span>
        {r.ok ? <span className={cx(s.pill, PILL[statusClass(r.status)])}>{r.status} {statusText(r.status, r.statusText)}</span> : <span className={cx(s.pill, s.s5xx)}>{r.error.code}</span>}
      </div>
    );
  }
  if (!r.ok) {
    const cancelled = !!response.cancelled;
    return (
      <div className={s.line}>
        <span className={cx(s.pill, cancelled ? s.sCancel : s.s5xx)}>{cancelled ? 'Cancelled' : r.error.code}</span>
        <span className={s.time}>{fmtMs(r.timings.totalMs)}</span>
      </div>
    );
  }
  const sentUrl = response.sent?.url;
  const showFinal = !!r.finalUrl && !!sentUrl && r.finalUrl !== sentUrl;
  return (
    <div className={s.line}>
      <span className={cx(s.pill, PILL[statusClass(r.status)])}>
        {r.status} {statusText(r.status, r.statusText)}
      </span>
      <span className={s.time}>{fmtMs(r.timings.totalMs)}</span>
      <span className={s.dot} aria-hidden>·</span>
      <span className={s.size}>{fmtBytes(r.bodySize)}</span>
      {r.truncated && <span className={s.chipWarn}>truncated</span>}
      {response.mode === 'direct' && <span className={s.chipWarn} title="Sent with browser fetch: some headers are hidden and sizes are approximate">direct</span>}
      <Popover
        trigger={
          <button type="button" className={s.info} aria-label="Response details">
            <Info aria-hidden />
          </button>
        }
      >
        <dl className={s.details}>
          <dt>Total time</dt>
          <dd>{fmtMs(r.timings.totalMs)}</dd>
          {r.timings.ttfbMs != null && (
            <>
              <dt>Time to first byte</dt>
              <dd>{fmtMs(r.timings.ttfbMs)}</dd>
            </>
          )}
          <dt>Body size</dt>
          <dd>{fmtBytes(r.bodySize)}</dd>
          {response.mode === 'proxy' && r.wireSize !== r.bodySize && (
            <>
              <dt>On the wire</dt>
              <dd>{fmtBytes(r.wireSize)}</dd>
            </>
          )}
          {r.httpVersion && (
            <>
              <dt>Protocol</dt>
              <dd>HTTP/{r.httpVersion}</dd>
            </>
          )}
          <dt>Final URL</dt>
          <dd className={s.url}>{r.finalUrl}</dd>
          {r.dialedUrl && (
            <>
              <dt>Dialled</dt>
              <dd className={s.url}>{r.dialedUrl}</dd>
            </>
          )}
          <dt>Sent</dt>
          <dd>{response.mode === 'proxy' ? 'via local proxy' : 'browser fetch'} · {new Date(response.at).toLocaleTimeString([], { hour12: false })}</dd>
        </dl>
      </Popover>
      {r.redirects.length > 0 && (
        <button type="button" className={s.redirBtn} aria-expanded={redirectsOpen} onClick={onToggleRedirects}>
          {r.redirects.length} redirect{r.redirects.length === 1 ? '' : 's'}
          <ChevronDown aria-hidden className={cx(s.chev, redirectsOpen && s.chevOpen)} />
        </button>
      )}
      {showFinal && (
        <span className={s.final} title={`Final URL: ${r.finalUrl}`}>
          → {r.finalUrl}
        </span>
      )}
    </div>
  );
}

export const pillClass = (status: number): string => cx(s.pill, PILL[statusClass(status)]);
