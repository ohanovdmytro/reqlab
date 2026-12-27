import { foldAll, unfoldAll, unfoldCode } from '@codemirror/language';
import type { EditorView } from '@codemirror/view';
import { ChevronsDownUp, ChevronsUpDown, Copy, Download, WrapText } from 'lucide-react';
import { useRef, useState } from 'react';
import { useElementSize } from '../../hooks/useElementSize.ts';
import type { ProxySuccess, TabState } from '../../../../shared/types.ts';
import { fmtBytes } from '../../lib/format/units.ts';
import { downloadName } from '../../lib/download/filename.ts';
import { getHeader } from '../../lib/http/resolve.ts';
import { saveBlob } from '../../store/io.ts';
import { send } from '../../store/send.ts';
import { patchUi, useApp } from '../../store/store.ts';
import { selectRuntime } from '../../store/selectors.ts';
import { toast } from '../../store/toasts.ts';
import type { BodyView, ResponseState } from '../../store/types.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { BodyContent } from './BodyContent.tsx';
import { FindBox, type FindHandle } from './FindBox.tsx';
import { bodyData, LANG_LABEL, previewKind } from './responseData.ts';
import st from './States.module.css';
import s from './ResponseBody.module.css';

/** Below this toolbar width the find box would squeeze under ~140 px: it collapses to an icon. */
const FIND_COMPACT_BELOW = 680;

const VIEWS: { value: BodyView; label: string }[] = [
  { value: 'pretty', label: 'Pretty' },
  { value: 'raw', label: 'Raw' },
  { value: 'preview', label: 'Preview' },
];

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ResponseBody({ tab, response, result }: { tab: TabState; response: ResponseState; result: ProxySuccess & { bodyOmitted?: boolean } }) {
  const ui = useApp((x) => selectRuntime(x, tab.id).ui);
  const [view, setView] = useState<EditorView | null>(null);
  const find = useRef<FindHandle>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { width: barWidth } = useElementSize(bar);

  if (result.bodyOmitted) {
    return (
      <div className={st.state}>
        <h2 className={st.title}>Body not stored</h2>
        <p className={st.text}>This {fmtBytes(result.bodySize)} response body was larger than the history limit, so only its headers were kept. Send the request again to see it.</p>
        <div className={st.actions}>
          <Button onClick={() => void send(tab.id)}>Send again</Button>
        </div>
      </div>
    );
  }
  if (!result.bodyBase64) {
    return (
      <div className={st.state}>
        <h2 className={st.title}>Empty body</h2>
        <p className={st.text}>{response.sent?.method === 'HEAD' ? 'HEAD responses have no body.' : `The response has no body (${result.status}).`}</p>
      </div>
    );
  }
  const d = bodyData(result);
  const chip = d.cls.textual ? `${d.lang ? LANG_LABEL[d.lang] : 'Text'}${d.cls.charset && d.cls.charset !== 'utf-8' ? ` · ${d.cls.charset}` : ''}` : `Binary · ${d.cls.effMime || 'unknown'}`;
  // Preview chosen for an earlier response falls back to Pretty where this body has no preview.
  const bodyView: BodyView = ui.view === 'preview' && previewKind(d) === 'none' && ui.viewAt !== response.at ? 'pretty' : ui.view;
  const codeShown = bodyView !== 'preview' && !!view;
  const foldable = codeShown && bodyView === 'pretty' && (d.lang === 'json' || d.lang === 'xml' || d.lang === 'html');

  const copy = async (): Promise<void> => {
    if (!d.cls.textual) {
      toast('Binary body — use Download instead');
      return;
    }
    const text = bodyView === 'pretty' && view ? view.state.doc.toString() : (d.text ?? '');
    toast((await copyText(text)) ? `Copied ${bodyView === 'pretty' ? 'formatted' : 'raw'} body (${fmtBytes(text.length)})` : 'Copy failed', 'info');
  };
  const download = (): void => {
    const mime = d.cls.effMime || d.cls.mime || 'application/octet-stream';
    saveBlob(new Blob([d.bytes as Uint8Array<ArrayBuffer>], { type: mime }), downloadName(result.finalUrl, getHeader(result.headers, 'content-disposition'), mime, d.lang));
  };

  return (
    <>
      <div ref={bar} className={s.toolbar}>
        <Segmented label="Body view" value={bodyView} options={VIEWS} onChange={(v) => patchUi(tab.id, { view: v, viewAt: response.at })} />
        <span className={s.chip} title={`Content-Type: ${d.contentType || '(none)'}`}>
          {chip}
        </span>
        {codeShown && d.cls.textual && <span className={s.sep} aria-hidden />}
        {foldable && view && (
          <>
            <IconButton
              size="sm"
              label="Collapse all"
              icon={<ChevronsDownUp />}
              onClick={() => {
                foldAll(view);
                view.dispatch({ selection: { anchor: 0 } });
                unfoldCode(view);
              }}
            />
            <IconButton size="sm" label="Expand all" icon={<ChevronsUpDown />} onClick={() => unfoldAll(view)} />
          </>
        )}
        {codeShown && d.cls.textual && (
          <IconButton size="sm" label={ui.wrap ? 'Wrap long lines: on' : 'Wrap long lines: off'} on={ui.wrap} icon={<WrapText />} onClick={() => patchUi(tab.id, { wrap: !ui.wrap })} />
        )}
        <span className={s.grow} />
        {codeShown && <FindBox ref={find} view={view} compact={barWidth > 0 && barWidth < FIND_COMPACT_BELOW} key={`${tab.id}:${response.at}:${bodyView}`} />}
        <IconButton size="sm" label="Copy body" icon={<Copy />} onClick={() => void copy()} />
        <IconButton size="sm" label="Download body" icon={<Download />} onClick={download} />
      </div>
      <div className={s.content}>
        <BodyContent
          stateKey={`${tab.id}:${response.at}`}
          data={d}
          result={result}
          view={bodyView}
          wrap={ui.wrap}
          onView={setView}
          onFind={() => find.current?.focus()}
          onDownload={download}
        />
      </div>
    </>
  );
}
