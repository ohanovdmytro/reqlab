import { fmtBytes } from '../../lib/format/units.ts';
import { isStandardMethod } from '../../lib/request/model.ts';
import type { ResponseState } from '../../store/types.ts';
import { SectionTitle } from '../request/Form.tsx';
import s from './Tables.module.css';

const MODE_LABEL: Record<string, string> = { none: 'No body', raw: 'Raw', urlencoded: 'x-www-form-urlencoded', formdata: 'multipart/form-data', binary: 'Binary file', graphql: 'GraphQL (JSON)' };

/** Exactly what was sent: request line, headers in order, body. */
export function SentRequestView({ response }: { response: ResponseState }) {
  const x = response.sent;
  if (!x) return <div className={s.scroll}><p className={s.note}>No request details recorded.</p></div>;
  return (
    <div className={s.scroll}>
      {x.reconstructed && <p className={s.note}>Rebuilt from history using the current environment; auto-generated values may differ from what was sent.</p>}
      <div className={s.section}>
        <SectionTitle>Request line</SectionTitle>
        <pre className={s.pre}>
          <span className={`${s.method} ${isStandardMethod(x.method) ? `m-${x.method}` : 'm-other'}`}>{x.method}</span> {x.url}
        </pre>
      </div>
      <div className={s.section}>
        <SectionTitle>{`Headers (${x.headers.length})`}</SectionTitle>
        <div className={s.wrap}>
          <table className={s.table}>
            <colgroup>
              <col style={{ width: '32%' }} />
              <col />
            </colgroup>
            <tbody>
              {x.headers.map(([n, v], i) => (
                <tr key={i}>
                  <td className={`${s.td} ${s.name}`} title={n}>{n}</td>
                  <td className={`${s.td} ${s.break}`}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={s.note}>
          {response.mode === 'direct'
            ? `Direct mode: the browser adds or replaces some headers (Host, Origin, Cookie, User-Agent, Accept-Encoding…) and drops forbidden ones${response.droppedHeaders?.length ? ` — affected here: ${response.droppedHeaders.join(', ')}` : ''}.`
            : 'The proxy also sets Host and Content-Length from the URL and body when you have not set them.'}
        </p>
      </div>
      <div className={s.section}>
        <SectionTitle>Body</SectionTitle>
        <p className={s.note}>
          {MODE_LABEL[x.bodyMode] ?? x.bodyMode}
          {x.bodySize != null ? ` · ${fmtBytes(x.bodySize)}` : ''}
          {x.contentType ? ` · ${x.contentType}` : ''}
        </p>
        {x.bodyText ? <pre className={s.pre}>{x.bodyText + (x.bodyTextTruncated ? '\n… (truncated in this view)' : '')}</pre> : null}
        {x.fields && (
          <div className={s.wrap}>
            <table className={s.table}>
              <tbody>
                {x.fields.map((f, i) => (
                  <tr key={i}>
                    <td className={`${s.td} ${s.name}`}>{f.key}</td>
                    <td className={`${s.td} ${s.break}`}>{f.file !== undefined ? `file: ${f.file || '(file)'}` : f.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {x.fileName && <pre className={s.pre}>{x.fileName}</pre>}
      </div>
    </div>
  );
}
