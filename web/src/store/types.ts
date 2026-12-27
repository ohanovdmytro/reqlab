import type {
  CollectionWithRequests, Environment, HistorySummary, ProxyResult, ServerInfo, Settings, TabState,
} from '../../../shared/types.ts';
import type { Header } from '../lib/http/resolve.ts';

export type ReqTab = 'params' | 'auth' | 'headers' | 'body' | 'settings';
export type RespTab = 'body' | 'headers' | 'cookies' | 'request';
export type BodyView = 'pretty' | 'raw' | 'preview';

export interface TabUi {
  reqTab: ReqTab;
  respTab: RespTab;
  view: BodyView;
  /** Response (`at`) the view was picked for: Preview sticks to later responses only where it is supported. */
  viewAt?: number;
  wrap: boolean;
  headersBulk: boolean;
}

/** What was actually sent (for the response "Request" tab). */
export interface SentSummary {
  method: string;
  url: string;
  headers: Header[];
  bodyMode: string;
  bodyText?: string;
  bodyTextTruncated?: boolean;
  bodySize?: number;
  contentType?: string | null;
  fields?: { key: string; value?: string; file?: string }[];
  fileName?: string;
  /** Rebuilt from the history entry, not captured at send time. */
  reconstructed?: boolean;
}

export interface ResponseState {
  result: ProxyResult & { bodyOmitted?: boolean };
  mode: 'proxy' | 'direct';
  sent: SentSummary | null;
  at: number;
  cancelled?: boolean;
  droppedHeaders?: string[];
}

export interface Inflight {
  controller: AbortController;
  startedAt: number;
  method: string;
  url: string;
  mode: 'proxy' | 'direct';
}

export interface TabRuntime {
  ui: TabUi;
  inflight: Inflight | null;
  response: ResponseState | null;
  /** Set when the last send was cancelled while an earlier response stays on screen. */
  cancelled: { totalMs: number; at: number } | null;
  /** Lazy load of the last response from history. */
  responseLoad: 'idle' | 'loading' | 'error';
  /** Inline URL problem shown under the URL bar. */
  urlError: string | null;
  /** Bumped to ask the request pane to focus its URL input. */
  focusUrl: number;
  /** Bumped to start an inline rename in the tab strip. */
  rename: number;
}

export interface Toast {
  id: number;
  message: string;
  kind: 'info' | 'error';
}

export type ModalState =
  | { kind: 'none' }
  | { kind: 'settings' }
  | { kind: 'environments'; selectId?: string | null }
  | { kind: 'curlImport'; target: 'new' | 'current' }
  | { kind: 'curlExport'; tabId: string }
  | { kind: 'save'; tabId: string; saveAs: boolean }
  | { kind: 'shortcuts' }
  | { kind: 'import' };

export interface HistoryState {
  items: HistorySummary[];
  nextCursor: string | null;
  q: string;
  loading: boolean;
}

export interface AppState {
  status: 'loading' | 'ready' | 'error';
  bootError: string | null;
  server: ServerInfo | null;
  settings: Settings;
  tabs: TabState[];
  runtime: Record<string, TabRuntime>;
  collections: CollectionWithRequests[];
  environments: Environment[];
  history: HistoryState;
  sidebarTab: 'history' | 'collections';
  closedCollections: Record<string, true>;
  modal: ModalState;
  toasts: Toast[];
}
