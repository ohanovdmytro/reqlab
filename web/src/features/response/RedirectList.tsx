import type { ProxySuccess } from '../../../../shared/types.ts';
import { cx } from '../../ui/cx.ts';
import { pillClass } from './StatusLine.tsx';
import s from './RedirectList.module.css';

/** Redirect chain; expands with grid-template-rows 0fr → 1fr (160 ms). */
export function RedirectList({ result, open }: { result: ProxySuccess; open: boolean }) {
  return (
    <div className={cx(s.outer, open && s.open)} aria-hidden={!open}>
      <div className={s.inner}>
        <ol className={s.list} aria-label="Redirect chain">
          {result.redirects.map((h, i) => (
            <li key={i} className={s.hop}>
              <span className={pillClass(h.status || 300)}>{h.status || '3xx'}</span>
              <span className={s.url} title={h.url}>{h.url}</span>
              <span className={s.arrow}>→</span>
              <span className={s.url} title={h.location}>{h.location}</span>
            </li>
          ))}
          <li className={s.hop}>
            <span className={pillClass(result.status)}>{result.status}</span>
            <span className={s.url} title={result.finalUrl}>{result.finalUrl}</span>
            <span className={s.arrow}>final</span>
          </li>
        </ol>
      </div>
    </div>
  );
}
