import { SlidersHorizontal } from 'lucide-react';
import { setState, useApp } from '../../store/store.ts';
import { setActiveEnvironment } from '../../store/workspace.ts';
import { IconButton } from '../../ui/Button.tsx';
import { Select } from '../../ui/Select.tsx';
import s from './EnvPicker.module.css';

const NONE = '__none';

/** Active environment selector + "manage" button for the top bar. */
export function EnvPicker() {
  const envs = useApp((st) => st.environments);
  const active = useApp((st) => st.settings.activeEnvironmentId);
  return (
    <div className={s.wrap}>
      <Select
        label="Active environment"
        size="sm"
        className={s.select}
        value={active && envs.some((e) => e.id === active) ? active : NONE}
        onChange={(v) => setActiveEnvironment(v === NONE ? null : v)}
        options={[{ value: NONE, label: 'No environment' }, ...envs.map((e, i) => ({ value: e.id, label: e.name, sepBefore: i === 0 }))]}
      />
      <IconButton size="sm" label="Manage environments" icon={<SlidersHorizontal />} onClick={() => setState({ modal: { kind: 'environments', selectId: active } })} />
    </div>
  );
}
