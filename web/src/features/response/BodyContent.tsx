import type { EditorView } from '@codemirror/view';
import { useMemo, useState } from 'react';
import type { ProxySuccess } from '../../../../shared/types.ts';
import { hexDump } from '../../lib/bytes/hex.ts';
import { fmtBytes } from '../../lib/format/units.ts';
import type { BodyView } from '../../store/types.ts';
import { Button } from '../../ui/Button.tsx';
import { CodeViewer } from '../../ui/code/CodeViewer.tsx';
import type { CodeLang } from '../../ui/code/languages.ts';
import { BodyPreview } from './BodyPreview.tsx';
import type { BodyData } from './responseData.ts';
import { PRETTY_GUARD, usePretty } from './usePretty.ts';
import st from './States.module.css';
import s from './ResponseBody.module.css';

interface Props {
  stateKey: string;
  data: BodyData;
  result: ProxySuccess;
  view: BodyView;
  wrap: boolean;
  onView: (v: EditorView | null) => void;
  onFind: () => void;
  onDownload: () => void;
}

/** Highlighting above this size is skipped (CodeMirror stays fast, the parser would not). */
const HIGHLIGHT_LIMIT = 4 * 1024 * 1024;

export function BodyContent({ stateKey, data, result, view, wrap, onView, onFind, onDownload }: Props) {
  const [force, setForce] = useState(false);
  const big = data.bytes.length > PRETTY_GUARD && view === 'pretty' && data.cls.textual && !force;
  const pretty = usePretty(data, view === 'pretty' && !big);
  const hex = useMemo(() => (data.cls.textual ? null : hexDump(data.bytes)), [data]);

  if (view === 'preview') return <BodyPreview data={data} result={result} stateKey={stateKey} />;
  if (big) {
    return (
      <div className={st.guard}>
        <p className={st.text}>This response is {fmtBytes(data.bytes.length)}. Pretty-printing it may take a few seconds and a lot of memory.</p>
        <div className={st.actions}>
          <Button onClick={() => setForce(true)}>Pretty-print anyway</Button>
          <Button variant="ghost" onClick={onDownload}>
            Download instead
          </Button>
        </div>
      </div>
    );
  }
  if (hex) {
    return (
      <>
        <p className={s.note}>
          Binary content ({data.cls.effMime || 'unknown type'}) — hex dump{hex.truncated ? ' of the first 1 MB' : ''}. Use Preview or Download.
        </p>
        <CodeViewer stateKey={`${stateKey}:hex`} text={hex.text} lang="text" wrap={false} label="Response body (hex)" onView={onView} onFind={onFind} />
      </>
    );
  }
  const isPretty = view === 'pretty';
  const text = isPretty ? pretty.text : (data.text ?? '');
  const lang: CodeLang = data.text && data.text.length > HIGHLIGHT_LIMIT ? 'text' : ((data.lang ?? 'text') as CodeLang);
  const docKey = `${stateKey}:${isPretty ? `pretty-${pretty.status}` : 'raw'}`;
  return (
    <>
      {isPretty && pretty.status === 'failed' && <p className={`${s.note} ${s.warn}`}>{pretty.note}</p>}
      <CodeViewer stateKey={docKey} text={text} lang={isPretty ? lang : 'text'} wrap={wrap} label="Response body" onView={onView} onFind={onFind} />
    </>
  );
}
