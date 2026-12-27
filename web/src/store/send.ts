import type { HistoryEntry, HistorySummary, ProxyResult } from '../../../shared/types.ts';
import { api, errorMessage } from '../api/client.ts';
import { materializeBody, sendDirect, sendViaProxy, UserError, type Materialized } from '../api/proxy.ts';
import { getHeader, resolveRequest, type ResolvedRequest } from '../lib/http/resolve.ts';
import { validateUrl } from '../lib/url/url.ts';
import { prependHistory } from './history.ts';
import { selectVars } from './selectors.ts';
import { getState, patchRuntime, setState } from './store.ts';
import { openRequest } from './tabs.ts';
import { toastError } from './toasts.ts';
import type { ResponseState, SentSummary } from './types.ts';

const TEXT_CAP = 65536;

export function sentSummary(res: ResolvedRequest, body: Materialized | null, reconstructed = false): SentSummary {
  const headers = body?.headers ?? res.headers;
  const s: SentSummary = { method: res.method, url: res.url, headers, bodyMode: res.body.mode, contentType: getHeader(headers, 'content-type') };
  if (reconstructed) s.reconstructed = true;
  if (body?.bytes) s.bodySize = body.bytes.length;
  const b = res.body;
  if (b.mode === 'text') {
    s.bodyMode = b.kind;
    s.bodyText = b.text.length > TEXT_CAP ? b.text.slice(0, TEXT_CAP) : b.text;
    s.bodyTextTruncated = b.text.length > TEXT_CAP;
  } else if (b.mode === 'formdata') {
    s.fields = b.fields.map((f) => (f.kind === 'file' ? { key: f.key, file: f.fileName } : { key: f.key, value: f.value.length > 2000 ? `${f.value.slice(0, 2000)}…` : f.value }));
  } else if (b.mode === 'binary') s.fileName = b.fileName;
  return s;
}

function summaryOf(id: string, res: ResolvedRequest, r: ProxyResult): HistorySummary {
  return {
    id, createdAt: Date.now(), method: res.method, url: res.url, ok: r.ok,
    status: r.ok ? r.status : null, errorCode: r.ok ? null : r.error.code,
    totalMs: r.timings.totalMs, bodySize: r.ok ? r.bodySize : null,
  };
}

const localFailure = (code: string, message: string): ProxyResult => ({ ok: false, error: { code, message }, timings: { totalMs: 0 } });

/** Sends the tab's request. Invalid URLs are reported inline and never reach history. */
export async function send(tabId: string): Promise<void> {
  const s = getState();
  const tab = s.tabs.find((t) => t.id === tabId);
  if (!tab || s.runtime[tabId]?.inflight) return;
  const mode = s.settings.sendMode;
  const res = resolveRequest(tab.request, selectVars(s));
  const urlProblem = tab.request.url.trim() ? validateUrl(res.url) : 'Enter a URL';
  if (urlProblem) {
    patchRuntime(tabId, { urlError: urlProblem, focusUrl: Date.now() });
    return;
  }
  patchRuntime(tabId, { urlError: null });
  if (res.errors.length) {
    patchRuntime(tabId, { response: { result: localFailure('REQUEST_INVALID', res.errors.join('\n')), mode, sent: sentSummary(res, null), at: Date.now() } });
    return;
  }
  const controller = new AbortController();
  patchRuntime(tabId, { inflight: { controller, startedAt: performance.now(), method: res.method, url: res.url, mode }, cancelled: null });
  const t0 = performance.now();
  let body: Materialized | null = null;
  let response: ResponseState;
  try {
    body = await materializeBody(res, tabId);
    if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const opts = { res, body, settings: tab.request.settings, signal: controller.signal };
    if (mode === 'direct') {
      const d = await sendDirect(opts);
      response = { result: d.result, mode, sent: sentSummary(res, body), at: Date.now(), droppedHeaders: d.droppedHeaders };
      void recordDirect(tabId, res, d.result);
    } else {
      const result = await sendViaProxy(opts, { request: tab.request, tabId });
      response = { result, mode, sent: sentSummary(res, body), at: Date.now() };
      if (result.historyId) {
        const hid = result.historyId;
        setState((st) => ({ tabs: st.tabs.map((t) => (t.id === tabId ? { ...t, lastHistoryId: hid } : t)) }));
        prependHistory(summaryOf(hid, res, result));
      }
    }
  } catch (e) {
    const totalMs = performance.now() - t0;
    if (e instanceof DOMException && e.name === 'AbortError') {
      // Keep the previous response on screen; the status line says "Cancelled" (once).
      const prev = getState().runtime[tabId]?.response;
      if (prev && !prev.cancelled) {
        patchRuntime(tabId, { inflight: null, cancelled: { totalMs, at: Date.now() } });
        return;
      }
      response = { result: { ok: false, error: { code: 'CANCELLED', message: 'The request was stopped before a response arrived.' }, timings: { totalMs } }, mode, sent: sentSummary(res, body), at: Date.now(), cancelled: true };
    } else if (e instanceof UserError) {
      response = { result: localFailure('REQUEST_INVALID', e.message), mode, sent: sentSummary(res, body), at: Date.now() };
    } else {
      response = { result: { ok: false, error: { code: 'CLIENT_ERROR', message: errorMessage(e) }, timings: { totalMs } }, mode, sent: sentSummary(res, body), at: Date.now() };
    }
  }
  if (!getState().tabs.some((t) => t.id === tabId)) return;
  patchRuntime(tabId, { inflight: null, response, cancelled: null, responseLoad: 'idle' });
}

async function recordDirect(tabId: string, res: ResolvedRequest, result: ProxyResult): Promise<void> {
  const tab = getState().tabs.find((t) => t.id === tabId);
  if (!tab) return;
  try {
    const summary = await api.createHistory({ request: tab.request, method: res.method, url: res.url, response: result });
    setState((st) => ({ tabs: st.tabs.map((t) => (t.id === tabId ? { ...t, lastHistoryId: summary.id } : t)) }));
    prependHistory(summary);
  } catch (e) {
    toastError(`Could not record history: ${errorMessage(e)}`);
  }
}

export function cancel(tabId: string): void {
  getState().runtime[tabId]?.inflight?.controller.abort();
}

function responseFromEntry(entry: HistoryEntry): ResponseState | null {
  if (!entry.response) return null;
  const res = resolveRequest(entry.request, selectVars(getState()));
  res.url = entry.url;
  res.method = entry.method;
  return { result: entry.response, mode: 'proxy', sent: sentSummary(res, null, true), at: entry.createdAt };
}

/** Loads a tab's last response from history (lazily, after reload). */
export async function loadLastResponse(tabId: string): Promise<void> {
  const s = getState();
  const tab = s.tabs.find((t) => t.id === tabId);
  const rt = s.runtime[tabId];
  if (!tab?.lastHistoryId || rt?.response || rt?.inflight || rt?.responseLoad === 'loading') return;
  patchRuntime(tabId, { responseLoad: 'loading' });
  try {
    const entry = await api.getHistory(tab.lastHistoryId);
    const cur = getState().runtime[tabId];
    if (cur?.response || cur?.inflight) return;
    patchRuntime(tabId, { response: responseFromEntry(entry), responseLoad: 'idle' });
  } catch {
    patchRuntime(tabId, { responseLoad: 'error' });
  }
}

/** Opens a history entry in a tab, with its stored response. */
export async function openHistoryItem(id: string): Promise<void> {
  try {
    const entry = await api.getHistory(id);
    const response = responseFromEntry(entry);
    openRequest(entry.request, { lastHistoryId: id, runtime: { response } });
  } catch (e) {
    toastError(`Could not open history entry: ${errorMessage(e)}`);
  }
}
