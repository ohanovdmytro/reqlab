import { useEffect, useState } from 'react';
import type { RequestSettings, TabState } from '../../../../shared/types.ts';
import { useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { Checkbox } from '../../ui/Checkbox.tsx';
import { Input } from '../../ui/Input.tsx';
import checkStyles from '../../ui/Checkbox.module.css';
import { FormGrid, FormRow, Note } from './Form.tsx';
import s from './SettingsTab.module.css';

export function SettingsTab({ tab }: { tab: TabState }) {
  const direct = useApp((st) => st.settings.sendMode === 'direct');
  const st = tab.request.settings;
  const [timeout, setTimeoutText] = useState(String(st.timeoutMs));
  useEffect(() => setTimeoutText(String(st.timeoutMs)), [st.timeoutMs, tab.id]);
  const set = (p: Partial<RequestSettings>): void => updateRequest(tab.id, (r) => ({ ...r, settings: { ...r.settings, ...p } }));
  const id = `rs-${tab.id}`;
  return (
    <>
      <FormGrid>
        <FormRow label="Redirects">
          <Checkbox
            checked={st.followRedirects}
            onChange={(v) => set({ followRedirects: v })}
            label={
              <>
                Follow redirects
                <span className={checkStyles.desc}>Follow 3xx responses automatically; the chain is shown in the response.</span>
              </>
            }
          />
        </FormRow>
        <FormRow label="Timeout" htmlFor={`${id}-timeout`}>
          <div className={s.timeout}>
            <Input
              id={`${id}-timeout`}
              mono
              type="number"
              min={1}
              step={1000}
              value={timeout}
              className={s.num}
              onChange={(e) => {
                setTimeoutText(e.currentTarget.value);
                const n = Math.round(Number(e.currentTarget.value));
                if (n > 0) set({ timeoutMs: n });
              }}
              onBlur={() => setTimeoutText(String(st.timeoutMs))}
            />
            <span className={s.unit}>ms</span>
          </div>
        </FormRow>
        <FormRow label="TLS">
          <Checkbox
            checked={st.insecureTLS}
            onChange={(v) => set({ insecureTLS: v })}
            label={
              <>
                Ignore TLS errors
                <span className={checkStyles.desc}>Accept self-signed or otherwise invalid certificates.</span>
              </>
            }
          />
        </FormRow>
      </FormGrid>
      {direct && (
        <Note tone="warn">
          Direct mode: the browser decides how redirects are followed (with follow off, redirects cannot be inspected) and always validates TLS certificates, so “Ignore TLS errors” has no effect. Switch to Proxy mode for full control.
        </Note>
      )}
    </>
  );
}
