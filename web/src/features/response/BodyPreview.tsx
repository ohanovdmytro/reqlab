import { useEffect, useMemo, useState } from 'react';
import type { ProxySuccess } from '../../../../shared/types.ts';
import { hexDump } from '../../lib/bytes/hex.ts';
import { withBase } from '../../lib/format/html.ts';
import { CodeViewer } from '../../ui/code/CodeViewer.tsx';
import type { CodeLang } from '../../ui/code/languages.ts';
import { LANG_LABEL, previewKind, type BodyData } from './responseData.ts';
import { usePretty } from './usePretty.ts';
import s from './BodyPreview.module.css';
import rb from './ResponseBody.module.css';


/** Object URL for the body; created in an effect so it is revoked exactly once per creation. */
function useBlobUrl(data: BodyData): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([data.bytes as Uint8Array<ArrayBuffer>], { type: data.cls.effMime || 'application/octet-stream' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [data]);
  return url;
}

function ImagePreview({ data }: { data: BodyData }) {
  const url = useBlobUrl(data);
  const [info, setInfo] = useState(data.cls.effMime || 'image');
  return (
    <>
      <p className={rb.note}>{info}</p>
      <div className={s.checker}>
        {url && <img
          src={url}
          alt="Response image"
          className={s.img}
          onLoad={(e) => setInfo(`${data.cls.effMime || 'image'} · ${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} px`)}
          onError={() => setInfo('The browser could not decode this image.')}
        />}
      </div>
    </>
  );
}

function MediaPreview({ data, kind }: { data: BodyData; kind: 'pdf' | 'audio' | 'video' }) {
  const url = useBlobUrl(data);
  if (!url) return null;
  if (kind === 'pdf') return <embed className={s.frame} type="application/pdf" src={url} />;
  return <div className={s.media}>{kind === 'audio' ? <audio controls src={url} /> : <video controls src={url} className={s.video} />}</div>;
}

function TextFallback({ data, stateKey }: { data: BodyData; stateKey: string }) {
  const pretty = usePretty(data, true);
  const hex = useMemo(() => (data.cls.textual ? null : hexDump(data.bytes)), [data]);
  return (
    <>
      <p className={rb.note}>{data.cls.textual ? `No visual preview for ${data.lang ? LANG_LABEL[data.lang] : 'this type'} — showing the formatted text.` : `No preview for ${data.cls.effMime || 'this binary type'} — hex dump.`}</p>
      <CodeViewer stateKey={`${stateKey}:preview-${pretty.status}`} text={hex ? hex.text : pretty.text} lang={hex ? 'text' : ((data.lang ?? 'text') as CodeLang)} wrap={false} label="Response preview" />
    </>
  );
}

/**
 * Response preview. HTML runs in a fully sandboxed iframe (sandbox="" — no scripts,
 * no same-origin); response bodies are never injected into the app's own DOM.
 */
export function BodyPreview({ data, result, stateKey }: { data: BodyData; result: ProxySuccess; stateKey: string }) {
  const kind = previewKind(data);
  if (kind === 'html') {
    return (
      <>
        <p className={rb.note}>Rendered in a sandbox: scripts, forms and same-origin access are disabled. Relative URLs resolve against the final URL.</p>
        <div className={s.frameWrap}>
          <iframe className={s.frame} sandbox="" title="HTML preview" referrerPolicy="no-referrer" srcDoc={withBase(data.text ?? '', result.finalUrl)} />
        </div>
      </>
    );
  }
  if (kind === 'image') return <ImagePreview data={data} />;
  if (kind === 'pdf' || kind === 'audio' || kind === 'video') return <MediaPreview data={data} kind={kind} />;
  return <TextFallback data={data} stateKey={stateKey} />;
}
