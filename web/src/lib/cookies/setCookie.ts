export interface SetCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: string;
  maxAge: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: string;
  partitioned: boolean;
}

export function parseSetCookie(header: string): SetCookie {
  const parts = String(header).split(';');
  const first = parts.shift() ?? '';
  const i = first.indexOf('=');
  const c: SetCookie = {
    name: i < 0 ? '' : first.slice(0, i).trim(),
    value: i < 0 ? first.trim() : first.slice(i + 1).trim(),
    domain: '', path: '', expires: '', maxAge: '', secure: false, httpOnly: false, sameSite: '', partitioned: false,
  };
  for (const p of parts) {
    const j = p.indexOf('=');
    const k = (j < 0 ? p : p.slice(0, j)).trim().toLowerCase();
    const v = j < 0 ? '' : p.slice(j + 1).trim();
    if (k === 'domain') c.domain = v;
    else if (k === 'path') c.path = v;
    else if (k === 'expires') c.expires = v;
    else if (k === 'max-age') c.maxAge = v;
    else if (k === 'secure') c.secure = true;
    else if (k === 'httponly') c.httpOnly = true;
    else if (k === 'samesite') c.sameSite = v;
    else if (k === 'partitioned') c.partitioned = true;
  }
  return c;
}

/** Human "expires" column: Max-Age, Expires date, or Session. */
export const cookieExpiry = (c: SetCookie): string => (c.maxAge ? `Max-Age ${c.maxAge}` : c.expires || 'Session');
