import type { TabState } from '../../../../shared/types.ts';
import type { AutoHeader } from '../../lib/http/resolve.ts';
import { updateRequest } from '../../store/tabs.ts';
import { Checkbox } from '../../ui/Checkbox.tsx';
import { cx } from '../../ui/cx.ts';
import s from './AutoHeaders.module.css';

/** Headers reqlab adds (auth, content type, defaults), with overrides and per-request switches. */
export function AutoHeaders({ tab, headers }: { tab: TabState; headers: AutoHeader[] }) {
  const toggle = (name: string, on: boolean): void =>
    updateRequest(tab.id, (r) => {
      const k = name.toLowerCase();
      const rest = r.settings.disabledAutoHeaders.filter((x) => x !== k);
      return { ...r, settings: { ...r.settings, disabledAutoHeaders: on ? rest : [...rest, k] } };
    });
  return (
    <div className={s.box} role="list" aria-label="Auto-generated headers">
      {headers.map((h) => (
        <div key={`${h.source}:${h.name}`} role="listitem" className={cx(s.row, (h.overridden || h.off) && s.struck)}>
          <span className={s.chk}>
            {h.source === 'Default' ? <Checkbox checked={!h.off} onChange={(v) => toggle(h.name, v)} ariaLabel={`Send ${h.name}`} title="Send this default header" /> : null}
          </span>
          <span className={s.key}>{h.name}:</span>
          <span className={s.value} title={h.value}>
            {h.value}
          </span>
          <span className={s.src}>{h.source}</span>
          <span className={s.why}>{h.overridden ? 'overridden by your header' : h.off ? 'off for this request' : ''}</span>
        </div>
      ))}
      {!headers.length && <div className={s.row}>None</div>}
    </div>
  );
}
