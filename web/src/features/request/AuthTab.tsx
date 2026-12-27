import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import type { AuthConfig, AuthType, TabState } from '../../../../shared/types.ts';
import { selectSecretNames, selectVars } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { updateRequest } from '../../store/tabs.ts';
import { IconButton } from '../../ui/Button.tsx';
import inputStyles from '../../ui/Input.module.css';
import { cx } from '../../ui/cx.ts';
import { Segmented } from '../../ui/Segmented.tsx';
import { Select } from '../../ui/Select.tsx';
import { VarInput } from '../../ui/VarInput.tsx';
import { FormGrid, FormRow, Note } from './Form.tsx';
import s from './AuthTab.module.css';

const TYPES: { value: AuthType; label: string }[] = [
  { value: 'none', label: 'No auth' },
  { value: 'bearer', label: 'Bearer token' },
  { value: 'basic', label: 'Basic auth' },
  { value: 'apikey', label: 'API key' },
];

export function AuthTab({ tab }: { tab: TabState }) {
  const vars = useApp(selectVars);
  const secrets = useApp(selectSecretNames);
  const [showPw, setShowPw] = useState(false);
  const a = tab.request.auth;
  const set = (fn: (a: AuthConfig) => AuthConfig): void => updateRequest(tab.id, (r) => ({ ...r, auth: fn(r.auth) }));
  const field = (id: string, value: string, onChange: (v: string) => void, placeholder: string, type = 'text') => (
    <VarInput id={id} className={cx(inputStyles.input, inputStyles.mono)} type={type} value={value} vars={vars} secrets={secrets} placeholder={placeholder} onChange={(e) => onChange(e.currentTarget.value)} />
  );
  const pid = `auth-${tab.id}`;
  return (
    <>
      <FormGrid>
        <FormRow label="Type" htmlFor={`${pid}-type`}>
          <Select id={`${pid}-type`} label="Auth type" value={a.type} options={TYPES} onChange={(type) => set((x) => ({ ...x, type }))} />
        </FormRow>
        {a.type === 'bearer' && (
          <FormRow label="Token" htmlFor={`${pid}-token`}>
            {field(`${pid}-token`, a.bearer.token, (token) => set((x) => ({ ...x, bearer: { token } })), 'Token or {{variable}}')}
          </FormRow>
        )}
        {a.type === 'basic' && (
          <>
            <FormRow label="Username" htmlFor={`${pid}-user`}>
              {field(`${pid}-user`, a.basic.username, (username) => set((x) => ({ ...x, basic: { ...x.basic, username } })), 'Username')}
            </FormRow>
            <FormRow label="Password" htmlFor={`${pid}-pass`}>
              <div className={s.pw}>
                {field(`${pid}-pass`, a.basic.password, (password) => set((x) => ({ ...x, basic: { ...x.basic, password } })), 'Password', showPw ? 'text' : 'password')}
                <IconButton label={showPw ? 'Hide password' : 'Show password'} icon={showPw ? <EyeOff /> : <Eye />} onClick={() => setShowPw(!showPw)} />
              </div>
            </FormRow>
          </>
        )}
        {a.type === 'apikey' && (
          <>
            <FormRow label="Key name" htmlFor={`${pid}-key`}>
              {field(`${pid}-key`, a.apikey.key, (key) => set((x) => ({ ...x, apikey: { ...x.apikey, key } })), 'e.g. X-API-Key')}
            </FormRow>
            <FormRow label="Value" htmlFor={`${pid}-val`}>
              {field(`${pid}-val`, a.apikey.value, (value) => set((x) => ({ ...x, apikey: { ...x.apikey, value } })), 'Key value or {{variable}}')}
            </FormRow>
            <FormRow label="Add to">
              <Segmented
                label="Add API key to"
                value={a.apikey.in}
                options={[
                  { value: 'header', label: 'Header' },
                  { value: 'query', label: 'Query parameter' },
                ]}
                onChange={(v) => set((x) => ({ ...x, apikey: { ...x.apikey, in: v } }))}
              />
            </FormRow>
          </>
        )}
      </FormGrid>
      <Note>
        {a.type === 'none'
          ? 'No authorization is added. You can still set an Authorization header yourself.'
          : 'Applied when the request is sent, not written into the Headers table. A header you add with the same name takes precedence. See Headers → Auto-generated.'}
      </Note>
    </>
  );
}
