import type { IncomingMessage } from 'node:http';
import { HttpError, badRequest } from './errors.ts';

/** Reads the whole request body, failing with 413 beyond `limit` bytes. */
export function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  const declared = req.headers['content-length'];
  if (declared !== undefined && Number(declared) > limit) {
    req.resume();
    return Promise.reject(new HttpError(413, 'BODY_TOO_LARGE', `Request body exceeds ${limit} bytes`, { Connection: 'close' }));
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let overflow = false;
    req.on('data', (chunk: Buffer) => {
      if (overflow) return;
      size += chunk.length;
      if (size > limit) {
        overflow = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (overflow) reject(new HttpError(413, 'BODY_TOO_LARGE', `Request body exceeds ${limit} bytes`, { Connection: 'close' }));
      else resolve(Buffer.concat(chunks, size));
    });
    req.on('error', reject);
  });
}

/** Reads and parses a JSON body. An empty body yields `undefined`. */
export async function readJson(req: IncomingMessage, limit: number): Promise<unknown> {
  const buf = await readBody(req, limit);
  if (buf.length === 0) return undefined;
  try {
    return JSON.parse(buf.toString('utf8')) as unknown;
  } catch (err) {
    throw badRequest(`Request body is not valid JSON: ${(err as Error).message}`, 'BAD_JSON');
  }
}

/** True when the request declares a body (non-zero Content-Length or any Transfer-Encoding). */
export function hasRequestBody(req: IncomingMessage): boolean {
  if (req.headers['transfer-encoding'] !== undefined) return true;
  const cl = req.headers['content-length'];
  return cl !== undefined && Number(cl) > 0;
}
