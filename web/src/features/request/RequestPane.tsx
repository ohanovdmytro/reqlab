import { useMemo } from 'react';
import type { TabState } from '../../../../shared/types.ts';
import { unresolvedVars } from '../../lib/http/resolve.ts';
import { selectRuntime, selectVars } from '../../store/selectors.ts';
import { patchUi, useApp } from '../../store/store.ts';
import type { ReqTab } from '../../store/types.ts';
import { Tabs } from '../../ui/Tabs.tsx';
import { AuthTab } from './AuthTab.tsx';
import { BodyTab } from './BodyTab.tsx';
import { HeadersTab } from './HeadersTab.tsx';
import { ParamsTab } from './ParamsTab.tsx';
import { SettingsTab } from './SettingsTab.tsx';
import { UnresolvedChip } from './UnresolvedChip.tsx';
import { UrlBar } from './UrlBar.tsx';
import s from './RequestPane.module.css';

export function RequestPane({ tab }: { tab: TabState }) {
  const ui = useApp((st) => selectRuntime(st, tab.id).ui);
  const vars = useApp(selectVars);
  const req = tab.request;
  const missing = useMemo(() => unresolvedVars(req, vars), [req, vars]);
  const items: { id: ReqTab; label: string; count?: number; marker?: boolean; markerLabel?: string }[] = [
    { id: 'params', label: 'Params', count: req.params.filter((r) => r.enabled && (r.key || r.value)).length },
    { id: 'auth', label: 'Auth', marker: req.auth.type !== 'none', markerLabel: 'auth configured' },
    { id: 'headers', label: 'Headers', count: req.headers.filter((r) => r.enabled && r.key).length },
    { id: 'body', label: 'Body', marker: req.body.mode !== 'none', markerLabel: 'has a body' },
    { id: 'settings', label: 'Settings' },
  ];
  return (
    <div className={s.pane}>
      <UrlBar tab={tab} />
      <Tabs
        idPrefix={`req-${tab.id}`}
        label="Request sections"
        items={items}
        value={ui.reqTab}
        onChange={(v) => patchUi(tab.id, { reqTab: v })}
        end={<UnresolvedChip names={missing} />}
      />
      <div id={`req-${tab.id}-panel`} role="tabpanel" aria-labelledby={`req-${tab.id}-tab-${ui.reqTab}`} className={s.panel}>
        {ui.reqTab === 'params' && <ParamsTab tab={tab} />}
        {ui.reqTab === 'auth' && <AuthTab tab={tab} />}
        {ui.reqTab === 'headers' && <HeadersTab tab={tab} bulk={ui.headersBulk} />}
        {ui.reqTab === 'body' && <BodyTab tab={tab} />}
        {ui.reqTab === 'settings' && <SettingsTab tab={tab} />}
      </div>
    </div>
  );
}
