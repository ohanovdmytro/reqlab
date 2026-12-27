export const HEADER_NAMES = [
  'Accept', 'Accept-Charset', 'Accept-Encoding', 'Accept-Language', 'Authorization', 'Cache-Control', 'Connection', 'Content-Disposition',
  'Content-Encoding', 'Content-Language', 'Content-Length', 'Content-Type', 'Cookie', 'DNT', 'Date', 'Expect', 'Forwarded', 'From', 'Host',
  'If-Match', 'If-Modified-Since', 'If-None-Match', 'If-Range', 'If-Unmodified-Since', 'Max-Forwards', 'Origin', 'Pragma', 'Prefer',
  'Proxy-Authorization', 'Range', 'Referer', 'TE', 'Upgrade', 'User-Agent', 'Via', 'X-API-Key', 'X-Correlation-ID', 'X-Forwarded-For',
  'X-Forwarded-Host', 'X-Forwarded-Proto', 'X-Request-ID', 'X-Requested-With', 'X-CSRF-Token', 'Idempotency-Key',
  'Access-Control-Request-Method', 'Access-Control-Request-Headers',
];
export const MIMES = [
  'application/json', 'application/xml', 'application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain', 'text/html', 'text/csv',
  'application/octet-stream', 'application/graphql', 'application/javascript', 'application/ld+json', 'application/problem+json',
  'application/pdf', 'image/png', '*/*',
];
export const HEADER_LIST_ID = 'dl-header-names';
export const MIME_LIST_ID = 'dl-mimes';
export const valueListFor = (key: string): string | undefined => (/^(content-type|accept)$/i.test(key.trim()) ? MIME_LIST_ID : undefined);

/** Datalists backing header-name and mime autocompletion. */
export function HeaderDatalists() {
  return (
    <>
      <datalist id={HEADER_LIST_ID}>
        {HEADER_NAMES.map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>
      <datalist id={MIME_LIST_ID}>
        {MIMES.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
    </>
  );
}
