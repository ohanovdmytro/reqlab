import { Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { uid } from '../../lib/ids.ts';
import { plural } from '../../lib/format/plural.ts';
import { kvRow } from '../../lib/request/model.ts';
import { confirmDialog } from '../../store/dialogs.ts';
import { useApp } from '../../store/store.ts';
import { createEnvironment, deleteEnvironment, editEnvironment, flushAllEnvironments, setActiveEnvironment } from '../../store/workspace.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { cx } from '../../ui/cx.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Input } from '../../ui/Input.tsx';
import { KVTable } from '../../ui/KVTable.tsx';
import s from './EnvironmentsDialog.module.css';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  selectId: string | null;
}

export function EnvironmentsDialog({ open, onOpenChange, selectId }: Props) {
  const envs = useApp((st) => st.environments);
  const activeId = useApp((st) => st.settings.activeEnvironmentId);
  const [sel, setSel] = useState<string | null>(null);
  /** After creating an environment, its name field takes focus (so Enter can't create another). */
  const [focusName, setFocusName] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focusName || focusName !== sel || !nameRef.current) return;
    nameRef.current.focus();
    nameRef.current.select();
    setFocusName(null);
  }, [focusName, sel, envs]);
  useEffect(() => {
    if (open) setSel(selectId ?? activeId ?? envs[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const env = envs.find((e) => e.id === sel) ?? null;
  const close = (o: boolean): void => {
    if (!o) void flushAllEnvironments();
    onOpenChange(o);
  };
  const add = async (): Promise<void> => {
    const id = await createEnvironment(`Environment ${envs.length + 1}`);
    if (id) {
      setSel(id);
      setFocusName(id);
      if (!activeId) setActiveEnvironment(id);
    }
  };
  const duplicate = async (): Promise<void> => {
    if (!env) return;
    const id = await createEnvironment(`${env.name} copy`, env.variables.map((v) => ({ ...v, id: uid() })));
    if (id) {
      setSel(id);
      setFocusName(id);
    }
  };
  const remove = async (): Promise<void> => {
    if (!env) return;
    const used = env.variables.filter((v) => v.key.trim() || v.value);
    if (used.length) {
      const ok = await confirmDialog({ title: 'Delete environment?', message: `Delete "${env.name}" and its ${plural(used.length, 'variable')}?`, okLabel: 'Delete', danger: true });
      if (ok !== true) return;
    }
    const next = envs.find((e) => e.id !== env.id)?.id ?? null;
    await deleteEnvironment(env.id);
    setSel(next);
  };
  return (
    <Dialog open={open} onOpenChange={close} title="Environments" size="wide" footer={<Button variant="primary" onClick={() => close(false)}>Done</Button>}>
      <div className={s.layout}>
        <nav className={s.list} aria-label="Environments">
          <Button size="sm" onClick={() => void add()} className={s.add}>
            <Plus aria-hidden /> New environment
          </Button>
          {envs.map((e) => (
            <button key={e.id} type="button" className={cx(s.item, e.id === sel && s.selected)} aria-current={e.id === sel || undefined} onClick={() => setSel(e.id)}>
              <span className={s.itemName}>{e.name}</span>
              {e.id === activeId && <span className={s.badge}>active</span>}
            </button>
          ))}
          {!envs.length && <p className={s.empty}>No environments yet.</p>}
        </nav>
        <div className={s.editor}>
          {env ? (
            <>
              <div className={s.head}>
                <Input ref={nameRef} aria-label="Environment name" value={env.name} onChange={(e) => editEnvironment(env.id, { name: e.currentTarget.value })} className={s.name} />
                <Button size="md" variant={env.id === activeId ? 'secondary' : 'primary'} onClick={() => setActiveEnvironment(env.id === activeId ? null : env.id)}>
                  {env.id === activeId ? 'Deactivate' : 'Set active'}
                </Button>
                <IconButton label="Duplicate environment" icon={<Copy />} onClick={() => void duplicate()} />
                <IconButton label="Delete environment" icon={<Trash2 />} onClick={() => void remove()} />
              </div>
              <KVTable
                label={`Variables of ${env.name}`}
                rows={env.variables}
                makeRow={(p) => ({ ...kvRow(), ...p })}
                onChange={(variables) => editEnvironment(env.id, { variables })}
                keyPlaceholder="Variable"
                secretColumn
              />
              <p className={s.note}>
                Use as {'{{name}}'}. Values may reference other variables. Built-ins: {'{{$timestamp}}'}, {'{{$isoTimestamp}}'}, {'{{$guid}}'}, {'{{$randomInt}}'}. Mark a value secret to hide it on screen; it is still stored on the server.
              </p>
            </>
          ) : (
            <p className={s.note}>Environments hold variables such as {'{{baseUrl}}'} or {'{{token}}'}, substituted into the URL, params, headers, auth and body when sending. Create one to get started.</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
