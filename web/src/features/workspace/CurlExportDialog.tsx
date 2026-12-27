import { useMemo, useState } from 'react';
import { toCurl } from '../../lib/curl/generate.ts';
import { resolveRequest } from '../../lib/http/resolve.ts';
import { selectVars } from '../../store/selectors.ts';
import { useApp } from '../../store/store.ts';
import { toast, toastError } from '../../store/toasts.ts';
import { Button } from '../../ui/Button.tsx';
import { Checkbox } from '../../ui/Checkbox.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { TextArea } from '../../ui/Input.tsx';
import s from './Forms.module.css';

export function CurlExportDialog({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const tab = useApp((st) => st.tabs.find((t) => t.id === tabId));
  const vars = useApp(selectVars);
  const [substitute, setSubstitute] = useState(true);
  const text = useMemo(() => {
    if (!tab) return '';
    const res = resolveRequest(tab.request, substitute ? vars : {});
    let out = toCurl(res, tab.request.settings, tab.request.auth);
    if (res.body.mode === 'formdata' || res.body.mode === 'binary') out += '\n\n# File paths are file names only — adjust them to where the files live on your machine.';
    return out;
  }, [tab, vars, substitute]);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      toast('cURL command copied');
      onClose();
    } catch {
      toastError('Copy failed — select the text and copy it manually.');
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Copy as cURL"
      size="wide"
      footerStart={<Checkbox checked={substitute} onChange={setSubstitute} label="Substitute environment variables" />}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" onClick={() => void copy()}>
            Copy
          </Button>
        </>
      }
    >
      <TextArea mono readOnly className={s.code} aria-label="cURL command" value={text} />
    </Dialog>
  );
}
