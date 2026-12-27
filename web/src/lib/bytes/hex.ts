/** One hex-dump line (16 bytes): offset, hex columns, ASCII. */
export function hexLine(bytes: Uint8Array, lineIdx: number): string {
  const off = lineIdx * 16;
  const end = Math.min(bytes.length, off + 16);
  let hex = '';
  let asc = '';
  for (let i = off; i < off + 16; i++) {
    if (i < end) {
      const b = bytes[i] ?? 0;
      hex += (b < 16 ? '0' : '') + b.toString(16);
      asc += b >= 32 && b < 127 ? String.fromCharCode(b) : '.';
    } else hex += '  ';
    hex += i === off + 7 ? '  ' : ' ';
  }
  return `${off.toString(16).padStart(8, '0')}  ${hex} ${asc}`;
}

/** Hex dump of at most `maxBytes` bytes. */
export function hexDump(bytes: Uint8Array, maxBytes = 1024 * 1024): { text: string; truncated: boolean } {
  const n = Math.min(bytes.length, maxBytes);
  const lines = Math.max(1, Math.ceil(n / 16));
  const out: string[] = new Array(lines);
  const view = n < bytes.length ? bytes.subarray(0, n) : bytes;
  for (let i = 0; i < lines; i++) out[i] = hexLine(view, i);
  return { text: out.join('\n'), truncated: n < bytes.length };
}
