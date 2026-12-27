import type { ProxySuccess } from '../../../../shared/types.ts';
import { cookieExpiry, parseSetCookie } from '../../lib/cookies/setCookie.ts';
import s from './Tables.module.css';

/** Set-Cookie headers. Only Name/Value break; other columns ellipsise with a tooltip (finding 11). */
export function CookiesView({ result, mode }: { result: ProxySuccess; mode: 'proxy' | 'direct' }) {
  const cookies = result.headers.filter((h) => h[0].toLowerCase() === 'set-cookie').map((h) => parseSetCookie(h[1]));
  if (!cookies.length) {
    return (
      <div className={s.scroll}>
        <p className={s.note}>{mode === 'direct' ? 'No cookies visible. In Direct mode the browser never exposes Set-Cookie headers to the page — use Proxy mode.' : 'The response did not set any cookies.'}</p>
      </div>
    );
  }
  const cell = (v: string) => (
    <td className={`${s.td} ${s.nowrap}`} title={v}>
      {v}
    </td>
  );
  return (
    <div className={s.scroll}>
      <div className={s.wrap}>
        <table className={s.table}>
          <colgroup>
            <col style={{ width: '14%' }} />
            <col style={{ width: '24%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 64 }} />
            <col style={{ width: 80 }} />
          </colgroup>
          <thead>
            <tr>
              {['Name', 'Value', 'Domain', 'Path', 'Expires', 'HttpOnly', 'Secure', 'SameSite'].map((h) => (
                <th key={h} className={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cookies.map((c, i) => (
              <tr key={i}>
                <td className={`${s.td} ${s.break}`}>{c.name}</td>
                <td className={`${s.td} ${s.break}`}>{c.value}</td>
                {cell(c.domain)}
                {cell(c.path)}
                {cell(cookieExpiry(c))}
                <td className={`${s.td} ${s.flag}`} aria-label={c.httpOnly ? 'yes' : 'no'}>{c.httpOnly ? '✓' : ''}</td>
                <td className={`${s.td} ${s.flag}`} aria-label={c.secure ? 'yes' : 'no'}>{c.secure ? '✓' : ''}</td>
                {cell(c.sameSite)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
