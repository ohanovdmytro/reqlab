// POST /proxy. The Host/Origin guard runs before this (see app.ts).

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ProxyResult } from '../../../shared/types.ts';
import type { AppContext } from '../context.ts';
import { getSettings } from '../db/repos/settings.ts';
import { recordHistory } from '../db/repos/history.ts';
import { sendJson } from '../http/respond.ts';
import { MAX_REQUEST_BODY } from './limits.ts';
import { MetaError, parseMeta, type ParsedMeta } from './meta.ts';
import { failure, performProxy } from './perform.ts';

const tooLarge = (): ProxyResult => failure('BODY_TOO_LARGE', `Request body exceeds ${MAX_REQUEST_BODY} bytes`);

/** Reads the raw body; resolves null when it exceeds MAX_REQUEST_BODY. */
function readRawBody(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let overflow = false;
    req.on('data', (chunk: Buffer) => {
      if (overflow) return;
      size += chunk.length;
      if (size > MAX_REQUEST_BODY) {
        overflow = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', () => resolve(null));
    req.on('end', () => resolve(overflow ? null : Buffer.concat(chunks, size)));
  });
}

/** Records a history row when requested; failures to record never break the proxy response. */
function withHistory(ctx: AppContext, meta: ParsedMeta, result: ProxyResult): ProxyResult {
  if (!meta.history) return result;
  try {
    const s = getSettings(ctx.db);
    const summary = recordHistory(ctx.db, { request: meta.history.request, method: meta.method, url: meta.url, response: result }, s);
    return { ...result, historyId: summary.id };
  } catch (err) {
    console.error('reqlab: failed to record history:', err);
    return result;
  }
}

export async function handleProxy(ctx: AppContext, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    req.resume();
    return sendJson(res, 405, failure('METHOD_NOT_ALLOWED', 'Use POST /proxy'), { Allow: 'POST' });
  }

  let meta: ParsedMeta;
  try {
    meta = parseMeta(req.headers['x-reqlab-meta']);
  } catch (err) {
    req.resume();
    if (err instanceof MetaError) return sendJson(res, 200, failure(err.code, err.message));
    throw err;
  }

  const declared = req.headers['content-length'];
  if (declared !== undefined && Number(declared) > MAX_REQUEST_BODY) {
    req.resume();
    return sendJson(res, 200, withHistory(ctx, meta, tooLarge()), { Connection: 'close' });
  }

  const body = await readRawBody(req);
  if (body === null) return sendJson(res, 200, withHistory(ctx, meta, tooLarge()), { Connection: 'close' });

  const result = await performProxy(meta, body, { localhostAlias: ctx.config.localhostAlias });
  const out = withHistory(ctx, meta, result);
  if (!res.destroyed) sendJson(res, 200, out);
}
