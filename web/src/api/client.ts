import type {
  Bootstrap, Collection, CollectionWithRequests, Environment, HistoryCreate, HistoryEntry, HistoryPage, HistorySummary,
  KV, RequestDoc, SavedRequest, Settings, TabState, WorkspaceExport,
} from '../../../shared/types.ts';

/** Error from /api/* (or the network). `status` is 0 when the server was unreachable. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function errorFrom(status: number, body: unknown, fallback: string): ApiError {
  if (isRecord(body) && isRecord(body.error)) {
    const { code, message } = body.error;
    return new ApiError(status, typeof code === 'string' ? code : `HTTP_${status}`, typeof message === 'string' ? message : fallback);
  }
  return new ApiError(status, `HTTP_${status}`, fallback);
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function request<T>(method: Method, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'same-origin',
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', 'The reqlab server is not reachable.');
  }
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) throw errorFrom(res.status, parsed, `${method} ${path} failed with HTTP ${res.status}`);
  return parsed as T;
}

const enc = encodeURIComponent;
type Ok = { ok: true };

export const api = {
  bootstrap: (signal?: AbortSignal) => request<Bootstrap>('GET', '/api/bootstrap', undefined, signal),
  putSettings: (s: Partial<Settings>) => request<Settings>('PUT', '/api/settings', s),
  putTabs: (tabs: TabState[]) => request<TabState[]>('PUT', '/api/tabs', tabs),

  listCollections: () => request<CollectionWithRequests[]>('GET', '/api/collections'),
  createCollection: (b: { id?: string; name: string }) => request<Collection>('POST', '/api/collections', b),
  patchCollection: (id: string, b: { name?: string; sortOrder?: number }) => request<Collection>('PATCH', `/api/collections/${enc(id)}`, b),
  deleteCollection: (id: string) => request<Ok>('DELETE', `/api/collections/${enc(id)}`),

  createRequest: (b: { id?: string; collectionId: string; name: string; request: RequestDoc }) => request<SavedRequest>('POST', '/api/requests', b),
  patchRequest: (id: string, b: { name?: string; request?: RequestDoc; collectionId?: string; sortOrder?: number }) =>
    request<SavedRequest>('PATCH', `/api/requests/${enc(id)}`, b),
  deleteRequest: (id: string) => request<Ok>('DELETE', `/api/requests/${enc(id)}`),

  listEnvironments: () => request<Environment[]>('GET', '/api/environments'),
  createEnvironment: (b: { id?: string; name: string; variables?: KV[] }) => request<Environment>('POST', '/api/environments', b),
  patchEnvironment: (id: string, b: { name?: string; variables?: KV[]; sortOrder?: number }) => request<Environment>('PATCH', `/api/environments/${enc(id)}`, b),
  deleteEnvironment: (id: string) => request<Ok>('DELETE', `/api/environments/${enc(id)}`),

  listHistory: (p: { limit?: number; before?: string | null; q?: string }, signal?: AbortSignal) => {
    const qs = new URLSearchParams();
    if (p.limit) qs.set('limit', String(p.limit));
    if (p.before) qs.set('before', p.before);
    if (p.q) qs.set('q', p.q);
    const s = qs.toString();
    return request<HistoryPage>('GET', `/api/history${s ? `?${s}` : ''}`, undefined, signal);
  },
  getHistory: (id: string, signal?: AbortSignal) => request<HistoryEntry>('GET', `/api/history/${enc(id)}`, undefined, signal),
  createHistory: (b: HistoryCreate) => request<HistorySummary>('POST', '/api/history', b),
  deleteHistory: (id: string) => request<Ok>('DELETE', `/api/history/${enc(id)}`),
  clearHistory: () => request<Ok>('DELETE', '/api/history'),

  exportWorkspace: (withHistory: boolean) => request<WorkspaceExport>('GET', `/api/export${withHistory ? '?history=true' : ''}`),
  importWorkspace: (data: unknown, mode: 'merge' | 'replace') => request<Bootstrap>('POST', `/api/import?mode=${mode}`, data),
};

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));
