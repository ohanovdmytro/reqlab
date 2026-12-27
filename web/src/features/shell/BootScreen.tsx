import { RefreshCw, ServerCrash } from 'lucide-react';
import { boot } from '../../store/boot.ts';
import { useApp } from '../../store/store.ts';
import { Button } from '../../ui/Button.tsx';
import { Spinner } from '../../ui/Progress.tsx';
import s from './BootScreen.module.css';

/** Full-page loading / "server unreachable" state shown before the workspace loads. */
export function BootScreen() {
  const status = useApp((st) => st.status);
  const err = useApp((st) => st.bootError);
  if (status !== 'error') {
    return (
      <div className={s.page} aria-busy="true">
        <Spinner size={18} label="Loading workspace" />
      </div>
    );
  }
  return (
    <div className={s.page}>
      <div className={s.card} role="alert">
        <ServerCrash className={s.icon} aria-hidden />
        <h1 className={s.title}>Can't reach the reqlab server</h1>
        <p className={s.text}>The workspace is stored by the local reqlab server, and it did not answer. Check that it is running, then retry.</p>
        {err && <code className={s.code}>{err}</code>}
        <Button variant="primary" onClick={() => void boot()}>
          <RefreshCw aria-hidden /> Retry
        </Button>
      </div>
    </div>
  );
}
