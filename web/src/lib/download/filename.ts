const EXT: Record<string, string> = {
  'application/json': 'json', 'text/html': 'html', 'application/xhtml+xml': 'xhtml', 'application/xml': 'xml', 'text/xml': 'xml',
  'text/plain': 'txt', 'application/javascript': 'js', 'text/javascript': 'js', 'text/css': 'css', 'text/csv': 'csv',
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico', 'image/bmp': 'bmp', 'application/pdf': 'pdf', 'application/zip': 'zip', 'application/gzip': 'gz',
  'application/octet-stream': 'bin', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'video/mp4': 'mp4', 'video/webm': 'webm',
  'application/yaml': 'yaml', 'text/markdown': 'md',
};

export function extFor(mime: string, lang?: string | null): string {
  const known = EXT[mime];
  if (known) return known;
  if (/\+json$/.test(mime) || lang === 'json') return 'json';
  if (/\+xml$/.test(mime) || lang === 'xml') return 'xml';
  if (lang === 'html') return 'html';
  if (lang === 'js') return 'js';
  if (lang === 'css') return 'css';
  if (lang === 'text') return 'txt';
  return 'bin';
}

/** File name for a downloaded body: Content-Disposition, else last URL segment, plus an extension. */
export function downloadName(finalUrl: string | null | undefined, disposition: string | null | undefined, mime: string, lang?: string | null): string {
  let name = '';
  const d = String(disposition ?? '');
  let m = d.match(/filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i);
  if (m?.[2]) {
    try {
      name = decodeURIComponent(m[2].trim());
    } catch {
      name = m[2];
    }
  }
  if (!name) {
    m = d.match(/filename\s*=\s*"([^"]*)"/i) ?? d.match(/filename\s*=\s*([^;]+)/i);
    if (m?.[1]) name = m[1].trim();
  }
  if (!name && finalUrl) {
    try {
      const seg = new URL(finalUrl).pathname.split('/').filter(Boolean).pop() ?? '';
      name = decodeURIComponent(seg);
    } catch {
      name = '';
    }
  }
  // eslint-disable-next-line no-control-regex
  name = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim().slice(0, 120);
  if (!name) name = 'response';
  if (!/\.[A-Za-z0-9]{1,8}$/.test(name)) name += `.${extFor(mime, lang)}`;
  return name;
}
