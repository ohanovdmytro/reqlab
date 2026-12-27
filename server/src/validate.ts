// Hand-written input guards. Each returns a normalised value containing only
// contract fields (unknown fields are ignored), or throws a 400 HttpError
// naming the offending path.

import type {
  AuthConfig, CollectionWithRequests, Environment, FileRef, FormDataField, HistoryCreate, HistoryEntry, KV,
  ProxyResult, ProxyTimings, RedirectHop, RequestBody, RequestDoc, RequestSettings, SavedRequest, Settings,
  TabState, WorkspaceExport,
} from '../../shared/types.ts';
import { badRequest } from './http/errors.ts';

type Obj = Record<string, unknown>;

/* ───────────── primitives ───────────── */

const fail = (path: string, what: string): never => {
  throw badRequest(`${path || 'body'} ${what}`);
};

export function obj(v: unknown, path: string): Obj {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) fail(path, 'must be an object');
  return v as Obj;
}

export function str(v: unknown, path: string, opts: { nonEmpty?: boolean; max?: number } = {}): string {
  if (typeof v !== 'string') return fail(path, 'must be a string');
  if (opts.nonEmpty && v.trim() === '') fail(path, 'must not be empty');
  if (opts.max !== undefined && v.length > opts.max) fail(path, `must be at most ${opts.max} characters`);
  return v;
}

export function bool(v: unknown, path: string): boolean {
  if (typeof v !== 'boolean') fail(path, 'must be a boolean');
  return v as boolean;
}

export function num(v: unknown, path: string, opts: { int?: boolean; min?: number; max?: number } = {}): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fail(path, 'must be a finite number');
  if (opts.int && !Number.isInteger(v)) fail(path, 'must be an integer');
  if (opts.min !== undefined && v < opts.min) fail(path, `must be >= ${opts.min}`);
  if (opts.max !== undefined && v > opts.max) fail(path, `must be <= ${opts.max}`);
  return v;
}

export function arr<T>(v: unknown, path: string, item: (x: unknown, p: string) => T): T[] {
  if (!Array.isArray(v)) return fail(path, 'must be an array');
  return v.map((x, i) => item(x, `${path}[${i}]`));
}

export function oneOf<T extends string>(v: unknown, path: string, values: readonly T[]): T {
  if (typeof v !== 'string' || !(values as readonly string[]).includes(v)) {
    fail(path, `must be one of: ${values.join(', ')}`);
  }
  return v as T;
}

export const id = (v: unknown, path: string): string => str(v, path, { nonEmpty: true, max: 200 });
export const optional = <T>(v: unknown, f: (x: unknown) => T): T | undefined => (v === undefined ? undefined : f(v));
const nullable = <T>(v: unknown, f: (x: unknown) => T): T | null => (v === null ? null : f(v));
const name = (v: unknown, path: string): string => str(v, path, { nonEmpty: true, max: 500 }).trim();
const timestamp = (v: unknown, path: string): number => num(v, path, { min: 0 });


/* ───────────── request model ───────────── */

export function kv(v: unknown, p: string): KV {
  const o = obj(v, p);
  const out: KV = { id: id(o.id, `${p}.id`), key: str(o.key, `${p}.key`), value: str(o.value, `${p}.value`), enabled: bool(o.enabled, `${p}.enabled`) };
  if (o.description !== undefined) out.description = str(o.description, `${p}.description`);
  if (o.secret !== undefined) out.secret = bool(o.secret, `${p}.secret`);
  return out;
}

function fileRef(v: unknown, p: string): FileRef {
  const o = obj(v, p);
  const out: FileRef = { name: str(o.name, `${p}.name`) };
  if (o.type !== undefined) out.type = str(o.type, `${p}.type`);
  if (o.size !== undefined) out.size = num(o.size, `${p}.size`, { min: 0 });
  return out;
}

function formField(v: unknown, p: string): FormDataField {
  const o = obj(v, p);
  const out: FormDataField = {
    id: id(o.id, `${p}.id`),
    key: str(o.key, `${p}.key`),
    enabled: bool(o.enabled, `${p}.enabled`),
    kind: oneOf(o.kind, `${p}.kind`, ['text', 'file'] as const),
    value: str(o.value, `${p}.value`),
  };
  if (o.description !== undefined) out.description = str(o.description, `${p}.description`);
  if (o.file !== undefined) out.file = nullable(o.file, (x) => fileRef(x, `${p}.file`));
  return out;
}

function auth(v: unknown, p: string): AuthConfig {
  const o = obj(v, p);
  const bearer = obj(o.bearer, `${p}.bearer`);
  const basic = obj(o.basic, `${p}.basic`);
  const apikey = obj(o.apikey, `${p}.apikey`);
  return {
    type: oneOf(o.type, `${p}.type`, ['none', 'bearer', 'basic', 'apikey'] as const),
    bearer: { token: str(bearer.token, `${p}.bearer.token`) },
    basic: { username: str(basic.username, `${p}.basic.username`), password: str(basic.password, `${p}.basic.password`) },
    apikey: {
      key: str(apikey.key, `${p}.apikey.key`),
      value: str(apikey.value, `${p}.apikey.value`),
      in: oneOf(apikey.in, `${p}.apikey.in`, ['header', 'query'] as const),
    },
  };
}

function requestBody(v: unknown, p: string): RequestBody {
  const o = obj(v, p);
  const raw = obj(o.raw, `${p}.raw`);
  const gql = obj(o.graphql, `${p}.graphql`);
  return {
    mode: oneOf(o.mode, `${p}.mode`, ['none', 'raw', 'formdata', 'urlencoded', 'binary', 'graphql'] as const),
    raw: {
      language: oneOf(raw.language, `${p}.raw.language`, ['json', 'text', 'xml', 'html', 'javascript'] as const),
      text: str(raw.text, `${p}.raw.text`),
    },
    formdata: arr(o.formdata, `${p}.formdata`, formField),
    urlencoded: arr(o.urlencoded, `${p}.urlencoded`, kv),
    binary: nullable(o.binary, (x) => fileRef(x, `${p}.binary`)),
    graphql: { query: str(gql.query, `${p}.graphql.query`), variables: str(gql.variables, `${p}.graphql.variables`) },
  };
}

function requestSettings(v: unknown, p: string): RequestSettings {
  const o = obj(v, p);
  return {
    followRedirects: bool(o.followRedirects, `${p}.followRedirects`),
    timeoutMs: num(o.timeoutMs, `${p}.timeoutMs`, { min: 0 }),
    insecureTLS: bool(o.insecureTLS, `${p}.insecureTLS`),
    disabledAutoHeaders: arr(o.disabledAutoHeaders, `${p}.disabledAutoHeaders`, (x, q) => str(x, q).toLowerCase()),
  };
}

export function requestDoc(v: unknown, p: string): RequestDoc {
  const o = obj(v, p);
  return {
    method: str(o.method, `${p}.method`, { max: 100 }),
    url: str(o.url, `${p}.url`),
    params: arr(o.params, `${p}.params`, kv),
    headers: arr(o.headers, `${p}.headers`, kv),
    auth: auth(o.auth, `${p}.auth`),
    body: requestBody(o.body, `${p}.body`),
    settings: requestSettings(o.settings, `${p}.settings`),
  };
}

/* ───────────── settings & tabs ───────────── */

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export const SETTINGS_LIMITS = {
  sidebarWidth: [160, 800],
  splitRatio: [0.1, 0.9],
  historyLimit: [1, 100_000],
  historyMaxBodyBytes: [0, 50 * 1024 * 1024],
} as const;

/** Validates a (possibly partial) Settings object; numeric fields are clamped to sane ranges. */
export function settingsPatch(v: unknown): Partial<Settings> {
  const o = obj(v, '');
  const out: Partial<Settings> = {};
  if (o.theme !== undefined) out.theme = oneOf(o.theme, 'theme', ['system', 'light', 'dark'] as const);
  if (o.layout !== undefined) out.layout = oneOf(o.layout, 'layout', ['stacked', 'side'] as const);
  if (o.sendMode !== undefined) out.sendMode = oneOf(o.sendMode, 'sendMode', ['proxy', 'direct'] as const);
  if (o.sidebarCollapsed !== undefined) out.sidebarCollapsed = bool(o.sidebarCollapsed, 'sidebarCollapsed');
  if (o.sidebarWidth !== undefined) out.sidebarWidth = Math.round(clamp(num(o.sidebarWidth, 'sidebarWidth'), ...SETTINGS_LIMITS.sidebarWidth));
  if (o.splitRatio !== undefined) out.splitRatio = clamp(num(o.splitRatio, 'splitRatio'), ...SETTINGS_LIMITS.splitRatio);
  if (o.historyLimit !== undefined) out.historyLimit = Math.round(clamp(num(o.historyLimit, 'historyLimit'), ...SETTINGS_LIMITS.historyLimit));
  if (o.historyMaxBodyBytes !== undefined) {
    out.historyMaxBodyBytes = Math.round(clamp(num(o.historyMaxBodyBytes, 'historyMaxBodyBytes'), ...SETTINGS_LIMITS.historyMaxBodyBytes));
  }
  if (o.activeEnvironmentId !== undefined) out.activeEnvironmentId = nullable(o.activeEnvironmentId, (x) => id(x, 'activeEnvironmentId'));
  if (o.activeTabId !== undefined) out.activeTabId = nullable(o.activeTabId, (x) => id(x, 'activeTabId'));
  return out;
}

export function tabState(v: unknown, p: string): TabState {
  const o = obj(v, p);
  const out: TabState = { id: id(o.id, `${p}.id`), request: requestDoc(o.request, `${p}.request`), dirty: bool(o.dirty, `${p}.dirty`) };
  if (o.title !== undefined) out.title = str(o.title, `${p}.title`, { max: 500 });
  if (o.savedRequestId !== undefined) out.savedRequestId = nullable(o.savedRequestId, (x) => id(x, `${p}.savedRequestId`));
  if (o.lastHistoryId !== undefined) out.lastHistoryId = nullable(o.lastHistoryId, (x) => id(x, `${p}.lastHistoryId`));
  return out;
}

export function tabList(v: unknown): TabState[] {
  const tabs = arr(v, 'tabs', tabState);
  const seen = new Set<string>();
  for (const t of tabs) {
    if (seen.has(t.id)) fail('tabs', `contains duplicate id "${t.id}"`);
    seen.add(t.id);
  }
  return tabs;
}

/* ───────────── collections / requests / environments ───────────── */

export function collectionCreate(v: unknown): { id?: string; name: string } {
  const o = obj(v, '');
  return { id: optional(o.id, (x) => id(x, 'id')), name: name(o.name, 'name') };
}

export function collectionPatch(v: unknown): { name?: string; sortOrder?: number } {
  const o = obj(v, '');
  return { name: optional(o.name, (x) => name(x, 'name')), sortOrder: optional(o.sortOrder, (x) => num(x, 'sortOrder')) };
}

export function requestCreate(v: unknown): { id?: string; collectionId: string; name: string; request: RequestDoc } {
  const o = obj(v, '');
  return {
    id: optional(o.id, (x) => id(x, 'id')),
    collectionId: id(o.collectionId, 'collectionId'),
    name: name(o.name, 'name'),
    request: requestDoc(o.request, 'request'),
  };
}

export function requestPatch(v: unknown): { name?: string; request?: RequestDoc; collectionId?: string; sortOrder?: number } {
  const o = obj(v, '');
  return {
    name: optional(o.name, (x) => name(x, 'name')),
    request: optional(o.request, (x) => requestDoc(x, 'request')),
    collectionId: optional(o.collectionId, (x) => id(x, 'collectionId')),
    sortOrder: optional(o.sortOrder, (x) => num(x, 'sortOrder')),
  };
}

export function environmentCreate(v: unknown): { id?: string; name: string; variables: KV[] } {
  const o = obj(v, '');
  return {
    id: optional(o.id, (x) => id(x, 'id')),
    name: name(o.name, 'name'),
    variables: o.variables === undefined ? [] : arr(o.variables, 'variables', kv),
  };
}

export function environmentPatch(v: unknown): { name?: string; variables?: KV[]; sortOrder?: number } {
  const o = obj(v, '');
  return {
    name: optional(o.name, (x) => name(x, 'name')),
    variables: optional(o.variables, (x) => arr(x, 'variables', kv)),
    sortOrder: optional(o.sortOrder, (x) => num(x, 'sortOrder')),
  };
}

/* ───────────── proxy results & history ───────────── */

export function headerPairs(v: unknown, p: string): [string, string][] {
  return arr(v, p, (x, q) => {
    if (!Array.isArray(x) || x.length !== 2) fail(q, 'must be a [name, value] pair');
    const pair = x as unknown[];
    return [str(pair[0], `${q}[0]`), str(pair[1], `${q}[1]`)] as [string, string];
  });
}

function timings(v: unknown, p: string): ProxyTimings {
  const o = obj(v, p);
  const out: ProxyTimings = { totalMs: num(o.totalMs, `${p}.totalMs`, { min: 0 }) };
  if (o.ttfbMs !== undefined) out.ttfbMs = num(o.ttfbMs, `${p}.ttfbMs`, { min: 0 });
  return out;
}

function redirectHop(v: unknown, p: string): RedirectHop {
  const o = obj(v, p);
  return { status: num(o.status, `${p}.status`, { int: true }), url: str(o.url, `${p}.url`), location: str(o.location, `${p}.location`) };
}

const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

/** A ProxyResult (plus the optional history-only `bodyOmitted`). */
export function proxyResult(v: unknown, p: string): ProxyResult & { bodyOmitted?: boolean } {
  const o = obj(v, p);
  const ok = bool(o.ok, `${p}.ok`);
  if (!ok) {
    const e = obj(o.error, `${p}.error`);
    const out: ProxyResult = { ok: false, error: { code: str(e.code, `${p}.error.code`), message: str(e.message, `${p}.error.message`) }, timings: timings(o.timings, `${p}.timings`) };
    if (o.historyId !== undefined) out.historyId = id(o.historyId, `${p}.historyId`);
    return out;
  }
  const bodyBase64 = str(o.bodyBase64, `${p}.bodyBase64`);
  if (!BASE64_RE.test(bodyBase64)) fail(`${p}.bodyBase64`, 'must be standard base64');
  const out: ProxyResult & { bodyOmitted?: boolean } = {
    ok: true,
    status: num(o.status, `${p}.status`, { int: true, min: 0, max: 999 }),
    statusText: str(o.statusText, `${p}.statusText`),
    httpVersion: str(o.httpVersion, `${p}.httpVersion`),
    headers: headerPairs(o.headers, `${p}.headers`),
    bodyBase64,
    bodySize: num(o.bodySize, `${p}.bodySize`, { int: true, min: 0 }),
    wireSize: num(o.wireSize, `${p}.wireSize`, { int: true, min: 0 }),
    truncated: bool(o.truncated, `${p}.truncated`),
    finalUrl: str(o.finalUrl, `${p}.finalUrl`),
    redirects: arr(o.redirects, `${p}.redirects`, redirectHop),
    timings: timings(o.timings, `${p}.timings`),
  };
  if (o.dialedUrl !== undefined) out.dialedUrl = str(o.dialedUrl, `${p}.dialedUrl`);
  if (o.historyId !== undefined) out.historyId = id(o.historyId, `${p}.historyId`);
  if (o.bodyOmitted !== undefined) out.bodyOmitted = bool(o.bodyOmitted, `${p}.bodyOmitted`);
  return out;
}

export function historyCreate(v: unknown): HistoryCreate {
  const o = obj(v, '');
  return {
    request: requestDoc(o.request, 'request'),
    method: str(o.method, 'method', { nonEmpty: true, max: 100 }),
    url: str(o.url, 'url'),
    response: proxyResult(o.response, 'response'),
  };
}

function historyEntry(v: unknown, p: string): HistoryEntry {
  const o = obj(v, p);
  return {
    id: id(o.id, `${p}.id`),
    createdAt: timestamp(o.createdAt, `${p}.createdAt`),
    method: str(o.method, `${p}.method`, { max: 100 }),
    url: str(o.url, `${p}.url`),
    ok: bool(o.ok, `${p}.ok`),
    status: nullable(o.status, (x) => num(x, `${p}.status`, { int: true })),
    errorCode: nullable(o.errorCode, (x) => str(x, `${p}.errorCode`)),
    totalMs: nullable(o.totalMs, (x) => num(x, `${p}.totalMs`)),
    bodySize: nullable(o.bodySize, (x) => num(x, `${p}.bodySize`)),
    request: requestDoc(o.request, `${p}.request`),
    response: nullable(o.response, (x) => proxyResult(x, `${p}.response`)),
  };
}

/* ───────────── export / import ───────────── */

function savedRequest(v: unknown, p: string, collectionId: string): SavedRequest {
  const o = obj(v, p);
  return {
    id: id(o.id, `${p}.id`),
    collectionId,
    name: name(o.name, `${p}.name`),
    request: requestDoc(o.request, `${p}.request`),
    sortOrder: num(o.sortOrder, `${p}.sortOrder`),
    createdAt: timestamp(o.createdAt, `${p}.createdAt`),
    updatedAt: timestamp(o.updatedAt, `${p}.updatedAt`),
  };
}

function collectionWithRequests(v: unknown, p: string): CollectionWithRequests {
  const o = obj(v, p);
  const cid = id(o.id, `${p}.id`);
  return {
    id: cid,
    name: name(o.name, `${p}.name`),
    sortOrder: num(o.sortOrder, `${p}.sortOrder`),
    createdAt: timestamp(o.createdAt, `${p}.createdAt`),
    updatedAt: timestamp(o.updatedAt, `${p}.updatedAt`),
    requests: arr(o.requests, `${p}.requests`, (x, q) => savedRequest(x, q, cid)),
  };
}

function environment(v: unknown, p: string): Environment {
  const o = obj(v, p);
  return {
    id: id(o.id, `${p}.id`),
    name: name(o.name, `${p}.name`),
    variables: arr(o.variables, `${p}.variables`, kv),
    sortOrder: num(o.sortOrder, `${p}.sortOrder`),
    createdAt: timestamp(o.createdAt, `${p}.createdAt`),
    updatedAt: timestamp(o.updatedAt, `${p}.updatedAt`),
  };
}

function uniqueIds(items: { id: string }[], p: string): void {
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.id)) fail(p, `contains duplicate id "${it.id}"`);
    seen.add(it.id);
  }
}

export function workspaceExport(v: unknown): WorkspaceExport {
  const o = obj(v, '');
  if (o.format !== 'reqlab-workspace') fail('format', 'must be "reqlab-workspace"');
  if (o.version !== 1) fail('version', `is unsupported (got ${JSON.stringify(o.version)}, expected 1)`);
  const out: WorkspaceExport = {
    format: 'reqlab-workspace',
    version: 1,
    exportedAt: o.exportedAt === undefined ? Date.now() : timestamp(o.exportedAt, 'exportedAt'),
    collections: arr(o.collections, 'collections', collectionWithRequests),
    environments: arr(o.environments, 'environments', environment),
  };
  if (o.history !== undefined) out.history = arr(o.history, 'history', historyEntry);
  uniqueIds(out.collections, 'collections');
  uniqueIds(out.collections.flatMap((c) => c.requests), 'collections[].requests');
  uniqueIds(out.environments, 'environments');
  if (out.history) uniqueIds(out.history, 'history');
  return out;
}
