// Shared test utilities: temp dirs, an app on an ephemeral port, raw HTTP calls.

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { ProxyMeta, ProxyResult, RequestDoc } from '../../shared/types.ts';
import { createApp, type App } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config.ts';

export function tmpDir(prefix = 'reqlab-test-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export interface TestApp {
  app: App;
  port: number;
  dir: string;
  stop(): Promise<void>;
}

/** Starts an app on 127.0.0.1:<random> with a fresh temp data dir (and web dist unless given). */
export async function startApp(overrides: Partial<Config> = {}): Promise<TestApp> {
  const dir = tmpDir();
  const config: Config = {
    ...loadConfig({}),
    port: 0,
    host: '127.0.0.1',
    dataDir: path.join(dir, 'data'),
    webDist: path.join(dir, 'dist'),
    ...overrides,
  };
  const app = createApp(config);
  const addr = await app.listen();
  return {
    app,
    port: addr.port,
    dir,
    stop: async () => {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function listen(server: http.Server): Promise<number> {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));
}

export function closeServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}

export function readAll(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data', (c: Buffer) => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

export interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

export function rawRequest(port: number, opts: { method?: string; path?: string; headers?: Record<string, string>; body?: string | Buffer } = {}): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method: opts.method ?? 'GET', path: opts.path ?? '/', headers: opts.headers ?? {}, agent: false },
      async (res) => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: await readAll(res) }),
    );
    req.on('error', reject);
    req.end(opts.body);
  });
}

export const json = <T = any>(r: RawResponse): T => JSON.parse(r.body.toString('utf8')) as T;

export function encodeMeta(meta: unknown): string {
  return Buffer.from(JSON.stringify(meta), 'utf8').toString('base64');
}

/** POST /proxy; asserts nothing, returns status + parsed envelope. */
export async function proxyRaw(port: number, meta: Partial<ProxyMeta> | Record<string, unknown>, body?: string | Buffer, headers: Record<string, string> = {}) {
  const r = await rawRequest(port, { method: 'POST', path: '/proxy', headers: { 'x-reqlab-meta': encodeMeta(meta), ...headers }, body });
  return { status: r.status, headers: r.headers, env: json<ProxyResult & Record<string, any>>(r) };
}

/** JSON API call with Content-Type: application/json when a body is given. */
export async function api<T = any>(port: number, method: string, p: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: T; headers: http.IncomingHttpHeaders }> {
  const h: Record<string, string> = { ...headers };
  let payload: string | undefined;
  if (body !== undefined) {
    payload = JSON.stringify(body);
    h['Content-Type'] ??= 'application/json';
  }
  const r = await rawRequest(port, { method, path: p, headers: h, body: payload });
  return { status: r.status, headers: r.headers, body: (r.body.length ? json<T>(r) : undefined) as T };
}

export function pairs(raw: string[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < raw.length; i += 2) out.push([raw[i] as string, raw[i + 1] as string]);
  return out;
}

export function sampleRequest(over: Partial<RequestDoc> = {}): RequestDoc {
  return {
    method: 'GET',
    url: 'https://example.com/{{path}}',
    params: [{ id: 'p1', key: 'a', value: '1', enabled: true }],
    headers: [{ id: 'h1', key: 'X-Test', value: 'yes', enabled: true, description: 'test header' }],
    auth: {
      type: 'bearer',
      bearer: { token: '{{token}}' },
      basic: { username: '', password: '' },
      apikey: { key: '', value: '', in: 'header' },
    },
    body: {
      mode: 'raw',
      raw: { language: 'json', text: '{"a":1}' },
      formdata: [{ id: 'f1', key: 'file', enabled: true, kind: 'file', value: '', file: { name: 'a.png', type: 'image/png', size: 3 } }],
      urlencoded: [],
      binary: null,
      graphql: { query: '', variables: '' },
    },
    settings: { followRedirects: true, timeoutMs: 30000, insecureTLS: false, disabledAutoHeaders: ['user-agent'] },
    ...over,
  };
}

/** Echo/redirect/compression test upstream (same routes as the legacy suite). */
export { targetHandler } from './upstream.ts';
