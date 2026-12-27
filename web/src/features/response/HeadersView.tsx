import type { ProxySuccess } from '../../../../shared/types.ts';
import s from './Tables.module.css';

/** Response headers in order; repeated names are marked. */
export function HeadersView({ result, mode }: { result: ProxySuccess; mode: 'proxy' | 'direct' }) {
  const seen = new Map<string, number>();
  for (const [n] of result.headers) seen.set(n.toLowerCase(), (seen.get(n.toLowerCase()) ?? 0) + 1);
  return (
    <div className={s.scroll}>
      {result.headers.length ? (
        <div className={s.wrap}>
          <table className={s.table}>
            <colgroup>
              <col style={{ width: '32%' }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th className={s.th}>Name</th>
                <th className={s.th}>Value</th>
              </tr>
            </thead>
            <tbody>
              {result.headers.map(([n, v], i) => (
                <tr key={i}>
                  <td className={`${s.td} ${s.name}`} title={n}>
                    {n}
                    {(seen.get(n.toLowerCase()) ?? 0) > 1 && <span className={s.dup}>×{seen.get(n.toLowerCase())}</span>}
                  </td>
                  <td className={`${s.td} ${s.break}`}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={s.note}>No headers.</p>
      )}
      {mode === 'direct' && <p className={s.note}>Direct mode: the browser only exposes CORS-safelisted headers and those listed in Access-Control-Expose-Headers; names are lower-cased and duplicates merged.</p>}
    </div>
  );
}
