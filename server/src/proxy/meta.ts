// Parses and validates the x-reqlab-meta header (base64 of UTF-8 JSON ProxyMeta).

import type { RequestDoc } from '../../../shared/types.ts';
import { HttpError } from '../http/errors.ts';
import { requestDoc, str } from '../validate.ts';
import { DEFAULT_TIMEOUT_MS } from './limits.ts';

export interface ParsedMeta {
  url: string;
  method: string;
  headers: [string, string][];
  followRedirects: boolean;
  timeoutMs: number;
  insecureTLS: boolean;
  history: { request: RequestDoc; tabId?: string } | null;
}

export class MetaError extends Error {
  readonly code = 'BAD_META';
}

const bad = (message: string): never => {
  throw new MetaError(message);
};

export function parseMeta(headerValue: string | string[] | undefined): ParsedMeta {
  if (typeof headerValue !== 'string' || headerValue.trim() === '') bad('Missing x-reqlab-meta header');
  const b64 = (headerValue as string).trim();
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(b64)) bad('x-reqlab-meta is not valid base64');

  let meta: unknown;
  try {
    meta = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  } catch (e) {
    bad(`x-reqlab-meta is not valid base64-encoded JSON: ${(e as Error).message}`);
  }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) bad('x-reqlab-meta must be a JSON object');
  const m = meta as Record<string, unknown>;

  if (typeof m.url !== 'string' || m.url.trim() === '') bad('"url" must be a non-empty string');

  let method = m.method;
  if (method === undefined || method === null || method === '') method = 'GET';
  if (typeof method !== 'string') bad('"method" must be a string');

  let rawHeaders = m.headers;
  if (rawHeaders === undefined || rawHeaders === null) rawHeaders = [];
  if (!Array.isArray(rawHeaders)) bad('"headers" must be an array of [name, value] pairs');
  const headers = (rawHeaders as unknown[]).map((pair, i): [string, string] => {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' ||
        (typeof pair[1] !== 'string' && typeof pair[1] !== 'number')) {
      bad(`"headers[${i}]" must be a [name, value] pair of strings`);
    }
    const p = pair as [string, string | number];
    return [p[0], String(p[1])];
  });

  const followRedirects = m.followRedirects === undefined ? true : m.followRedirects;
  if (typeof followRedirects !== 'boolean') bad('"followRedirects" must be a boolean');

  const timeoutMs = m.timeoutMs === undefined || m.timeoutMs === null ? DEFAULT_TIMEOUT_MS : m.timeoutMs;
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) bad('"timeoutMs" must be a positive number');

  const insecureTLS = m.insecureTLS === undefined ? false : m.insecureTLS;
  if (typeof insecureTLS !== 'boolean') bad('"insecureTLS" must be a boolean');

  let history: ParsedMeta['history'] = null;
  if (m.history !== undefined && m.history !== null) {
    try {
      const h = m.history;
      if (typeof h !== 'object' || Array.isArray(h)) bad('"history" must be an object');
      const ho = h as Record<string, unknown>;
      history = { request: requestDoc(ho.request, 'history.request') };
      if (ho.tabId !== undefined) history.tabId = str(ho.tabId, 'history.tabId');
    } catch (err) {
      if (err instanceof HttpError) bad(`"history" is invalid: ${err.message}`);
      throw err;
    }
  }

  return {
    url: (m.url as string).trim(),
    method: method as string,
    headers,
    followRedirects: followRedirects as boolean,
    timeoutMs: timeoutMs as number,
    insecureTLS: insecureTLS as boolean,
    history,
  };
}
