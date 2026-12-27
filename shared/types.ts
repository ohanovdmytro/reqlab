/**
 * Shared contract between the reqlab server (server/) and web app (web/).
 * Both sides import from here; change it only in coordination.
 *
 * Conventions
 * - All ids are opaque strings (crypto.randomUUID()). The client may supply an id on create.
 * - All timestamps are epoch milliseconds (number).
 * - Keep this file to erasable TypeScript only (no enums / namespaces / runtime code),
 *   so it can be consumed by Node's type stripping and by Vite alike.
 */

/* ───────────────────────── Request model ───────────────────────── */

/** Upper-case HTTP method. Standard ones listed for convenience; custom methods allowed. */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS' | (string & {});

/** A row in a key/value table (params, headers, urlencoded body, environment variables). */
export interface KV {
  id: string;
  key: string;
  value: string;
  description?: string;
  enabled: boolean;
  /** Environment variables only: hide the value in the UI. */
  secret?: boolean;
}

export type AuthType = 'none' | 'bearer' | 'basic' | 'apikey';

/** All variants are kept so switching type does not lose what was typed. */
export interface AuthConfig {
  type: AuthType;
  bearer: { token: string };
  basic: { username: string; password: string };
  apikey: { key: string; value: string; in: 'header' | 'query' };
}

export type BodyMode = 'none' | 'raw' | 'formdata' | 'urlencoded' | 'binary' | 'graphql';
export type RawLanguage = 'json' | 'text' | 'xml' | 'html' | 'javascript';

/** File contents are never persisted; only the name/type/size hint, so the UI can ask to re-select. */
export interface FileRef {
  name: string;
  type?: string;
  size?: number;
}

export interface FormDataField {
  id: string;
  key: string;
  enabled: boolean;
  description?: string;
  kind: 'text' | 'file';
  value: string;
  file?: FileRef | null;
}

/** All modes are kept so switching mode does not lose what was typed. */
export interface RequestBody {
  mode: BodyMode;
  raw: { language: RawLanguage; text: string };
  formdata: FormDataField[];
  urlencoded: KV[];
  binary: FileRef | null;
  graphql: { query: string; variables: string };
}

export interface RequestSettings {
  followRedirects: boolean;
  timeoutMs: number;
  insecureTLS: boolean;
  /** Lower-cased names of auto-generated headers the user switched off (e.g. "user-agent"). */
  disabledAutoHeaders: string[];
}

/** A request as authored (may contain {{variables}}). */
export interface RequestDoc {
  method: HttpMethod;
  url: string;
  params: KV[];
  headers: KV[];
  auth: AuthConfig;
  body: RequestBody;
  settings: RequestSettings;
}

/* ───────────────────────── Workspace entities ───────────────────────── */

export interface Collection {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface SavedRequest {
  id: string;
  collectionId: string;
  name: string;
  request: RequestDoc;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface CollectionWithRequests extends Collection {
  requests: SavedRequest[];
}

export interface Environment {
  id: string;
  name: string;
  variables: KV[];
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

/** One open editor tab. Persisted as an ordered list via PUT /api/tabs. */
export interface TabState {
  id: string;
  /** User-given title; when absent the UI derives one from method + URL. */
  title?: string;
  /** Set when the tab is editing a saved request. */
  savedRequestId?: string | null;
  request: RequestDoc;
  /** True when request differs from the saved request (or was never saved and is non-empty). */
  dirty: boolean;
  /** History entry holding this tab's last response, loaded via GET /api/history/:id. */
  lastHistoryId?: string | null;
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  layout: 'stacked' | 'side';
  sendMode: 'proxy' | 'direct';
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  /** Fraction (0..1) of the request/response split given to the request pane. */
  splitRatio: number;
  activeEnvironmentId: string | null;
  activeTabId: string | null;
  /** Max history entries kept; older ones are pruned by the server. */
  historyLimit: number;
  /** Responses larger than this are stored in history without a body. */
  historyMaxBodyBytes: number;
}

/* ───────────────────────── Proxy contract ───────────────────────── */

/**
 * POST /proxy
 *   header  x-reqlab-meta: standard base64 of UTF-8 JSON ProxyMeta
 *   body    exact raw bytes of the outgoing request body (may be empty)
 * Always answers HTTP 200 application/json with ProxyResult,
 * except 403 (host/origin guard) and 405 (wrong method).
 */
export interface ProxyMeta {
  url: string;
  method: string;
  /** Ordered [name, value] pairs; duplicates allowed. */
  headers: [string, string][];
  followRedirects?: boolean; // default true
  timeoutMs?: number; // default 30000
  insecureTLS?: boolean; // default false
  /** When present, the server records a history entry and returns its id. */
  history?: { request: RequestDoc; tabId?: string };
}

export interface ProxyTimings {
  totalMs: number;
  ttfbMs?: number;
}

export interface RedirectHop {
  status: number;
  url: string;
  location: string;
}

export interface ProxySuccess {
  ok: true;
  status: number;
  statusText: string;
  httpVersion: string;
  headers: [string, string][];
  /** Decoded (decompressed) body, base64. */
  bodyBase64: string;
  bodySize: number;
  wireSize: number;
  truncated: boolean;
  finalUrl: string;
  redirects: RedirectHop[];
  timings: ProxyTimings;
  /** When localhost was rewritten to the docker host alias, the URL actually dialled. */
  dialedUrl?: string;
  historyId?: string;
}

export interface ProxyFailure {
  ok: false;
  error: { code: string; message: string };
  timings: ProxyTimings;
  historyId?: string;
}

export type ProxyResult = ProxySuccess | ProxyFailure;

/* ───────────────────────── History ───────────────────────── */

export interface HistorySummary {
  id: string;
  createdAt: number;
  method: string;
  /** Resolved URL that was sent. */
  url: string;
  ok: boolean;
  status: number | null;
  errorCode: string | null;
  totalMs: number | null;
  bodySize: number | null;
}

export interface HistoryEntry extends HistorySummary {
  /** The request as authored (with {{variables}}), for reopening. */
  request: RequestDoc;
  /** Full result; bodyBase64 is "" and bodyOmitted true when over historyMaxBodyBytes. */
  response: (ProxyResult & { bodyOmitted?: boolean }) | null;
}

export interface HistoryPage {
  items: HistorySummary[];
  /** Pass as ?before= to get the next (older) page; null when there is none. */
  nextCursor: string | null;
}

/* ───────────────────────── REST API (all JSON) ─────────────────────────
 *
 * Every /api/* mutation requires Content-Type: application/json.
 * Errors: non-2xx with ApiError body.
 *
 * GET    /api/bootstrap                      -> Bootstrap
 * PUT    /api/settings          Settings     -> Settings
 * PUT    /api/tabs              TabState[]   -> TabState[]          (full ordered replace)
 *
 * GET    /api/collections                    -> CollectionWithRequests[]
 * POST   /api/collections       {id?, name}  -> Collection
 * PATCH  /api/collections/:id   {name?, sortOrder?} -> Collection
 * DELETE /api/collections/:id                -> {ok:true}           (cascades to requests)
 *
 * POST   /api/requests          {id?, collectionId, name, request} -> SavedRequest
 * PATCH  /api/requests/:id      {name?, request?, collectionId?, sortOrder?} -> SavedRequest
 * DELETE /api/requests/:id                   -> {ok:true}
 *
 * GET    /api/environments                   -> Environment[]
 * POST   /api/environments      {id?, name, variables?} -> Environment
 * PATCH  /api/environments/:id  {name?, variables?, sortOrder?} -> Environment
 * DELETE /api/environments/:id               -> {ok:true}
 *
 * GET    /api/history?limit=50&before=<cursor>&q=<text> -> HistoryPage   (newest first; q matches url/method)
 * GET    /api/history/:id                    -> HistoryEntry
 * POST   /api/history           HistoryCreate -> HistorySummary     (used by direct mode)
 * DELETE /api/history/:id                    -> {ok:true}
 * DELETE /api/history                        -> {ok:true}
 *
 * GET    /api/export                         -> WorkspaceExport
 * POST   /api/import?mode=merge|replace  WorkspaceExport -> Bootstrap
 *
 * GET    /health                             -> {ok:true, version}
 */

export interface ServerInfo {
  version: string;
  /** e.g. "host.docker.internal" when running in Docker with localhost rewriting on; else null. */
  localhostAlias: string | null;
  /** Hostnames the server accepts (for display). */
  allowedHosts: string[];
}

export interface Bootstrap {
  server: ServerInfo;
  settings: Settings;
  tabs: TabState[];
  collections: CollectionWithRequests[];
  environments: Environment[];
  history: HistoryPage;
}

export interface HistoryCreate {
  request: RequestDoc;
  method: string;
  url: string;
  response: ProxyResult;
}

export interface WorkspaceExport {
  format: 'reqlab-workspace';
  version: 1;
  exportedAt: number;
  collections: CollectionWithRequests[];
  environments: Environment[];
  history?: HistoryEntry[];
}

export interface ApiError {
  error: { code: string; message: string };
}
