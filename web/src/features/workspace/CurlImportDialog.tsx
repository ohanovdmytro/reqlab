import { useState } from 'react';
import { parseCurl } from '../../lib/curl/parse.ts';
import { blankRequest } from '../../lib/request/model.ts';
import { selectActiveTab } from '../../store/selectors.ts';
import { getState } from '../../store/store.ts';
import { openRequest } from '../../store/tabs.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { TextArea } from '../../ui/Input.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { importCurlInto } from '../request/curlImport.ts';
import s from './Forms.module.css';

const PLACEHOLDER = "curl -X POST 'https://api.example.com/items' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"name\":\"value\"}'";

export function CurlImportDialog({ target, onClose }: { target: 'new' | 'current'; onClose: () => void }) {
  const [text, setText] = useState('');
  const [where, setWhere] = useState<'new' | 'current'>(target);
  const [err, setErr] = useState<string | null>(null);
  const go = (): void => {
    try {
      parseCurl(text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return;
    }
    const tabId = where === 'current' ? selectActiveTab(getState())?.id : openRequest(blankRequest()).id;
    if (tabId && importCurlInto(tabId, text)) onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Import cURL"
      size="wide"
      footerStart={
        <>
          <span className={s.note}>Import into</span>
          <Segmented label="Import into" value={where} onChange={setWhere} options={[{ value: 'new', label: 'New tab' }, { value: 'current', label: 'Current tab (replace)' }]} />
        </>
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={go} disabled={!text.trim()}>
            Import
          </Button>
        </>
      }
    >
      <TextArea
        mono
        className={s.code}
        aria-label="cURL command"
        placeholder={PLACEHOLDER}
        value={text}
        aria-invalid={!!err || undefined}
        onChange={(e) => {
          setText(e.currentTarget.value);
          setErr(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.stopPropagation();
            go();
          }
        }}
      />
      {err && <p className={s.err} role="alert">{err}</p>}
      <p className={s.note}>Understands -X, -H, -d/--data/--data-raw/--data-binary, --data-urlencode, --json, -F/--form, -u, -b, -A, -e, --url, -G, -I, -L, -k, -m, quoting and line continuations.</p>
    </Dialog>
  );
}
