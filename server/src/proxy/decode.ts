// Content-Encoding decoding (gzip, deflate, br, zstd). Unknown encodings or
// decode failures fall back to the raw bytes.

import zlib from 'node:zlib';
import type { Transform } from 'node:stream';

type Maker = () => Transform;

function decoderFactory(enc: string, partial: boolean): Maker[] | null {
  const flush = partial ? { finishFlush: zlib.constants.Z_SYNC_FLUSH } : {};
  const brFlush = partial ? { finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH } : {};
  switch (enc) {
    case 'gzip':
    case 'x-gzip':
      return [() => zlib.createGunzip(flush)];
    case 'deflate':
      // Servers send both zlib-wrapped and raw deflate; try both.
      return [() => zlib.createInflate(flush), () => zlib.createInflateRaw(flush)];
    case 'br':
      return [() => zlib.createBrotliDecompress(brFlush)];
    case 'zstd': {
      const make = (zlib as unknown as { createZstdDecompress?: () => Transform }).createZstdDecompress;
      return typeof make === 'function' ? [() => make()] : null;
    }
    default:
      return null;
  }
}

export interface Capped {
  buf: Buffer;
  truncated: boolean;
}

function runDecoder(make: Maker, input: Buffer, cap: number): Promise<Capped> {
  return new Promise((resolve, reject) => {
    const stream = make();
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    stream.on('data', (chunk: Buffer) => {
      if (settled) return;
      if (size + chunk.length > cap) {
        chunks.push(chunk.subarray(0, cap - size));
        size = cap;
        settled = true;
        resolve({ buf: Buffer.concat(chunks, size), truncated: true });
        stream.destroy();
        return;
      }
      chunks.push(chunk);
      size += chunk.length;
    });
    stream.on('end', () => {
      if (!settled) { settled = true; resolve({ buf: Buffer.concat(chunks, size), truncated: false }); }
    });
    stream.on('error', (err) => {
      if (!settled) { settled = true; reject(err); }
    });
    stream.end(input);
  });
}

/**
 * Decodes `raw` per the Content-Encoding header (applied encodings undone in
 * reverse order). `wireTruncated` lets a truncated stream decode what it can.
 */
export async function decodeBody(raw: Buffer, contentEncoding: string | undefined, wireTruncated: boolean, cap: number): Promise<Capped> {
  const encs = String(contentEncoding ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== 'identity');
  if (encs.length === 0 || raw.length === 0) return { buf: raw, truncated: false };
  let buf = raw;
  let truncated = false;
  for (const enc of encs.reverse()) {
    const makers = decoderFactory(enc, wireTruncated);
    if (!makers) return { buf: raw, truncated: false };
    let decoded: Capped | null = null;
    for (const make of makers) {
      try {
        decoded = await runDecoder(make, buf, cap);
        break;
      } catch {
        // try next decoder variant
      }
    }
    if (!decoded) return { buf: raw, truncated: false };
    buf = decoded.buf;
    truncated = truncated || decoded.truncated;
  }
  return { buf, truncated };
}
