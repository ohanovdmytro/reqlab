import { AlertTriangle } from 'lucide-react';
import { selectActiveEnv } from '../../store/selectors.ts';
import { setState, useApp } from '../../store/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Popover } from '../../ui/Popover.tsx';
import s from './UnresolvedChip.module.css';

/** Inline warning for {{variables}} with no value (replaces the old banner; finding 14). */
export function UnresolvedChip({ names }: { names: string[] }) {
  const env = useApp(selectActiveEnv);
  if (!names.length) return null;
  return (
    <Popover
      align="end"
      trigger={
        <button type="button" className={s.chip}>
          <AlertTriangle aria-hidden />
          {names.length} unresolved
        </button>
      }
    >
      <div className={s.pop}>
        <div className={s.head}>{env ? `Not defined in "${env.name}":` : 'No environment is active:'}</div>
        <div className={s.names}>
          {names.slice(0, 20).map((n) => (
            <code key={n} className={s.name}>{`{{${n}}}`}</code>
          ))}
          {names.length > 20 && <span>+{names.length - 20} more</span>}
        </div>
        <Button size="sm" onClick={() => setState({ modal: { kind: 'environments', selectId: env?.id ?? null } })}>
          Manage environments
        </Button>
      </div>
    </Popover>
  );
}
