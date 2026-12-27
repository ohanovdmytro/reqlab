import { errorHint, errorTitle } from '../../lib/http/errorHint.ts';
import { send } from '../../store/send.ts';
import { openModal } from '../../store/store.ts';
import type { ResponseState } from '../../store/types.ts';
import { Button } from '../../ui/Button.tsx';
import s from './States.module.css';

/** Error page: code, raw message, plain-language hint. */
export function ErrorView({ tabId, response }: { tabId: string; response: ResponseState }) {
  const r = response.result;
  if (r.ok) return null;
  const { code, message } = r.error;
  if (response.cancelled) {
    return (
      <div className={s.state}>
        <p className={s.text}>No response — {message.replace(/^The request was/, 'the request was')}</p>
        <div className={s.actions}>
          <Button onClick={() => void send(tabId)}>Send again</Button>
        </div>
      </div>
    );
  }
  const hint = errorHint(code, message);
  return (
    <div className={s.state} role="alert">
      <h2 className={s.errTitle}>{errorTitle(code)}</h2>
      <span className={s.code}>{code}</span>
      <p className={s.msg}>{message}</p>
      {hint && <p className={s.hint}>{hint}</p>}
      <div className={s.actions}>
        <Button onClick={() => void send(tabId)}>Retry</Button>
        {(/^PROXY_/.test(code) || code === 'FETCH_FAILED') && (
          <Button variant="ghost" onClick={() => openModal({ kind: 'settings' })}>
            Settings…
          </Button>
        )}
      </div>
    </div>
  );
}
