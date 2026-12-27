import { useEffect, useRef, useState } from 'react';
import { useDialogs } from '../../store/dialogs.ts';
import { useApp } from '../../store/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog, dialogStyles } from '../../ui/Dialog.tsx';
import { Input } from '../../ui/Input.tsx';
import s from './Forms.module.css';

/** Confirm / prompt dialogs. Opened from another dialog they render inside it, sharing its overlay. */
export function DialogHost() {
  const cur = useDialogs((d) => d.current);
  const nested = useApp((st) => st.modal.kind !== 'none');
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (cur?.kind === 'prompt') setText(cur.value);
  }, [cur]);
  if (!cur) return null;
  const cancel = (): void => (cur.kind === 'prompt' ? cur.resolve(null) : cur.resolve(false));
  if (cur.kind === 'prompt') {
    const ok = (): void => {
      const v = text.trim();
      if (v) cur.resolve(v);
    };
    return (
      <Dialog
        open
        onOpenChange={(o) => !o && cancel()}
        title={cur.title}
        inline={nested}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          input.current?.select();
        }}
        footer={
          <>
            <Button onClick={cancel}>Cancel</Button>
            <Button variant="primary" onClick={ok} disabled={!text.trim()}>
              {cur.okLabel}
            </Button>
          </>
        }
      >
        <label className={s.field}>
          <span className={s.label}>{cur.label}</span>
          <Input
            ref={input}
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                ok();
              }
            }}
          />
        </label>
      </Dialog>
    );
  }
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && cancel()}
      title={cur.title}
      inline={nested}
      onOpenAutoFocus={(e) => {
        // Destructive confirmations start on Cancel.
        if (!cur.danger) return;
        e.preventDefault();
        cancelRef.current?.focus();
      }}
      footer={
        <>
          <Button ref={cancelRef} onClick={cancel}>Cancel</Button>
          {cur.extra && <Button onClick={() => cur.resolve(cur.extra!.value)}>{cur.extra.label}</Button>}
          <Button variant={cur.danger ? 'dangerSolid' : 'primary'} onClick={() => cur.resolve(true)}>
            {cur.okLabel}
          </Button>
        </>
      }
    >
      <p className={dialogStyles.desc}>{cur.message}</p>
    </Dialog>
  );
}
