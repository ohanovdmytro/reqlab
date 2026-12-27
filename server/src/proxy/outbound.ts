// One outbound HTTP exchange via node:http / node:https, sending headers
// verbatim (case, order, duplicates).

import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { ClientRequest, IncomingMessage } from 'node:http';
import type { DialTarget } from './alias.ts';
import type { Capped } from './decode.ts';
import { MAX_HEADER_SIZE } from './limits.ts';

// Methods for which Node does not chunk-encode by default; for every other
// method an empty body would otherwise be sent as "Transfer-Encoding: chunked".
const NO_DEFAULT_BODY_METHODS = new Set(['GET', 'HEAD', 'DELETE', 'OPTIONS', 'TRACE', 'CONNECT']);

/** Live handles so a timeout can abort whatever is in flight. */
export interface Track {
  req: ClientRequest | null;
  res: IncomingMessage | null;
}

export class CodedError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const hasHeader = (headers: [string, string][], lower: string): boolean => headers.some(([k]) => k.toLowerCase() === lower);

/** Adds only what is required: Host, Basic auth from URL userinfo, Content-Length. */
export function buildOutgoingHeaders(url: URL, method: string, headers: [string, string][], bodyLength: number): [string, string][] {
  const out: [string, string][] = [];
  // Host keeps the URL's authority even when the dial target was rewritten.
  if (!hasHeader(headers, 'host')) out.push(['Host', url.host]);
  if ((url.username || url.password) && !hasHeader(headers, 'authorization')) {
    const creds = `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`;
    out.push(['Authorization', `Basic ${Buffer.from(creds).toString('base64')}`]);
  }
  for (const pair of headers) out.push(pair);
  if (!hasHeader(headers, 'content-length') && !hasHeader(headers, 'transfer-encoding')) {
    if (bodyLength > 0 || !NO_DEFAULT_BODY_METHODS.has(method.toUpperCase())) out.push(['Content-Length', String(bodyLength)]);
  }
  return out;
}

export interface SendOptions {
  url: URL;
  dial: DialTarget;
  method: string;
  headers: [string, string][];
  body: Buffer;
  insecureTLS: boolean;
}

/** Sends one request; resolves with the response once its headers arrive. */
export function sendOne(o: SendOptions, track: Track): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const isHttps = o.url.protocol === 'https:';
    const lib = isHttps ? https : http;
    const flat = buildOutgoingHeaders(o.url, o.method, o.headers, o.body.length).flat();
    const originalHost = o.url.hostname.replace(/^\[|\]$/g, '');
    let req: ClientRequest;
    try {
      req = lib.request({
        protocol: o.url.protocol,
        hostname: o.dial.hostname,
        port: o.dial.port,
        path: (o.url.pathname || '/') + o.url.search,
        method: o.method,
        // Array form: Node sends these verbatim (case, order, duplicates kept)
        // and adds nothing except a Connection header.
        headers: flat as unknown as http.OutgoingHttpHeaders,
        agent: false,
        maxHeaderSize: MAX_HEADER_SIZE,
        rejectUnauthorized: !o.insecureTLS,
        // When dialling an alias, verify TLS against the name the user typed.
        ...(isHttps && o.dial.rewritten && !net.isIP(originalHost) ? { servername: originalHost } : {}),
      });
    } catch (err) {
      reject(err);
      return;
    }
    track.req = req;
    req.once('response', resolve);
    req.once('error', reject);
    req.end(o.body.length ? o.body : undefined);
  });
}

/** Reads the wire body up to `cap` bytes. */
export function collectBody(res: IncomingMessage, cap: number, track: Track): Promise<Capped> {
  return new Promise((resolve, reject) => {
    track.res = res;
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const settle = (fn: () => void): void => {
      if (!settled) { settled = true; fn(); }
    };
    res.on('data', (chunk: Buffer) => {
      if (settled) return;
      if (size + chunk.length > cap) {
        chunks.push(chunk.subarray(0, cap - size));
        size = cap;
        settle(() => resolve({ buf: Buffer.concat(chunks, size), truncated: true }));
        res.destroy();
        return;
      }
      chunks.push(chunk);
      size += chunk.length;
    });
    res.on('end', () => settle(() => resolve({ buf: Buffer.concat(chunks, size), truncated: false })));
    res.on('error', (err) => settle(() => reject(err)));
    res.on('close', () => {
      if (!res.complete) settle(() => reject(new CodedError('ECONNRESET', 'Connection closed before the response body was complete')));
    });
  });
}
