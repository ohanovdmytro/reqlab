import { CircleAlert, MoreHorizontal, Save } from 'lucide-react';
import type { TabState } from '../../../../shared/types.ts';
import { looksLikeCurl } from '../../lib/curl/parse.ts';
import { isLoopbackUrl, mergeParams, urlQuery } from '../../lib/url/url.ts';
import { substitute } from '../../lib/vars/vars.ts';
import { selectRuntime, selectVars } from '../../store/selectors.ts';
import { cancel, send } from '../../store/send.ts';
import { getState, patchRuntime, setState, useApp } from '../../store/store.ts';
import { duplicateTab, startRename, updateRequest } from '../../store/tabs.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { cx } from '../../ui/cx.ts';
import { MOD } from '../../ui/Kbd.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { Tooltip } from '../../ui/Tooltip.tsx';
import { saveTab } from '../workspace/saveFlow.ts';
import { importCurlInto } from './curlImport.ts';
import { MethodPicker } from './MethodPicker.tsx';
import { UrlField } from './UrlField.tsx';
import s from './UrlBar.module.css';

export function UrlBar({ tab }: { tab: TabState }) {
  const rt = useApp((st) => selectRuntime(st, tab.id));
  const vars = useApp(selectVars);
  const alias = useApp((st) => st.server?.localhostAlias ?? null);
  const proxy = useApp((st) => st.settings.sendMode === 'proxy');
  const id = tab.id;
  const inflight = !!rt.inflight;
  const errId = `url-err-${id}`;
  const focusUrl = (): void => patchRuntime(id, { focusUrl: Date.now() });
  const showAlias = !!alias && proxy && !!tab.request.url && isLoopbackUrl(substitute(tab.request.url, vars));

  return (
    <div className={s.bar}>
      <div className={cx(s.line, rt.urlError && s.invalid)}>
        <MethodPicker value={tab.request.method} onChange={(m) => updateRequest(id, (r) => ({ ...r, method: m || 'GET' }))} onDone={focusUrl} />
        <UrlField
          value={tab.request.url}
          vars={vars}
          invalid={!!rt.urlError}
          describedBy={rt.urlError ? errId : undefined}
          focusSignal={rt.focusUrl}
          onChange={(v) => {
            updateRequest(id, (r) => ({ ...r, url: v, params: mergeParams(r.params, urlQuery(v)) }));
            if (getState().runtime[id]?.urlError) patchRuntime(id, { urlError: null });
          }}
          onEnter={() => void send(id)}
          onPasteCurl={(text) => looksLikeCurl(text) && importCurlInto(id, text)}
        />
        {showAlias && (
          <Tooltip label={`The server runs in Docker, so localhost is dialled via ${alias}.`}>
            <span className={s.alias} tabIndex={0}>
              via {alias}
            </span>
          </Tooltip>
        )}
        {rt.urlError && (
          <div id={errId} className={s.error} role="alert" title={rt.urlError}>
            <CircleAlert aria-hidden />
            <span className={s.errorText}>{rt.urlError}</span>
          </div>
        )}
      </div>
      <Tooltip label={inflight ? 'Cancel the request in flight' : 'Send'} shortcut={inflight ? undefined : `${MOD} Enter`}>
        <Button variant="primary" size="lg" className={cx(s.send, inflight && s.cancel)} onClick={() => (inflight ? cancel(id) : void send(id))}>
          {inflight ? 'Cancel' : 'Send'}
        </Button>
      </Tooltip>
      <Tooltip label="Save to a collection" shortcut={`${MOD} S`}>
        <Button size="lg" onClick={() => saveTab(id, false)} className={s.save}>
          <Save aria-hidden />
          <span className={s.saveLabel}>Save</span>
        </Button>
      </Tooltip>
      <Menu
        align="end"
        trigger={<IconButton size="lg" bordered label="More actions" icon={<MoreHorizontal />} />}
        items={[
          { label: 'Copy as cURL…', onSelect: () => setState({ modal: { kind: 'curlExport', tabId: id } }) },
          { label: 'Import cURL into this tab…', onSelect: () => setState({ modal: { kind: 'curlImport', target: 'current' } }) },
          { type: 'sep' },
          { label: 'Save as…', hint: `${MOD} ⇧ S`, onSelect: () => saveTab(id, true) },
          { label: 'Duplicate tab', onSelect: () => duplicateTab(id) },
          { label: 'Rename tab', hint: 'F2', onSelect: () => startRename(id) },
          { type: 'sep' },
          { label: 'Clear response', disabled: !rt.response, onSelect: () => patchRuntime(id, { response: null, cancelled: null }) },
        ]}
      />
    </div>
  );
}
