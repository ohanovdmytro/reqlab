import { MOD, Kbd } from '../../ui/Kbd.tsx';
import s from './States.module.css';

/** No response yet (or the stored one is gone). */
export function EmptyState({ lostResponse }: { lostResponse?: boolean }) {
  return (
    <div className={s.state}>
      <svg viewBox="0 0 48 48" className={s.illus} aria-hidden>
        <rect x="7" y="9" width="34" height="30" rx="4" />
        <path d="M13 18h14M13 24h22M13 30h9" />
      </svg>
      <h2 className={s.title}>{lostResponse ? 'The last response is no longer stored' : 'No response yet'}</h2>
      <p className={s.text}>{lostResponse ? 'It was pruned from history. Send the request again.' : 'Enter a URL and press Send.'}</p>
      <div className={s.keys}>
        <Kbd>{`${MOD} Enter`}</Kbd>
        <span>Send request</span>
        <Kbd>{`${MOD} S`}</Kbd>
        <span>Save to a collection</span>
        <Kbd>Alt N</Kbd>
        <span>New tab</span>
        <Kbd>{`${MOD} B`}</Kbd>
        <span>Toggle sidebar</span>
        <Kbd>Paste</Kbd>
        <span>a cURL command into the URL bar to import it</span>
      </div>
    </div>
  );
}
