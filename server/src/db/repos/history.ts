// Request history: newest-first paging with an opaque cursor, substring
// search, body omission over the size cap, and pruning to the size limit.

import { randomUUID } from 'node:crypto';
import type { HistoryCreate, HistoryEntry, HistoryPage, HistorySummary, ProxyResult, RequestDoc } from '../../../../shared/types.ts';
import { badRequest } from '../../http/errors.ts';
import { type DB, type Params, type Row, all, get, run, tx, parseJson } from '../sqlite.ts';

type StoredResponse = ProxyResult & { bodyOmitted?: boolean };

const SUMMARY_COLS = 'seq, id, created_at, method, url, ok, status, error_code, total_ms, body_size';

const toSummary = (r: Row): HistorySummary => ({
  id: String(r.id),
  createdAt: Number(r.created_at),
  method: String(r.method),
  url: String(r.url),
  ok: Number(r.ok) === 1,
  status: r.status === null ? null : Number(r.status),
  errorCode: r.error_code === null ? null : String(r.error_code),
  totalMs: r.total_ms === null ? null : Number(r.total_ms),
  bodySize: r.body_size === null ? null : Number(r.body_size),
});

const toEntry = (r: Row): HistoryEntry => ({
  ...toSummary(r),
  request: parseJson<RequestDoc>(r.request),
  response: r.response === null ? null : parseJson<StoredResponse>(r.response),
});

/* ───────────── cursor ───────────── */

function encodeCursor(createdAt: number, seq: number): string {
  return Buffer.from(JSON.stringify([createdAt, seq])).toString('base64url');
}

function decodeCursor(cursor: string): [number, number] {
  try {
    const v = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
    if (Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n))) return [Number(v[0]), Number(v[1])];
  } catch {
    // fall through
  }
  throw badRequest('Invalid history cursor', 'BAD_CURSOR');
}

/* ───────────── reads ───────────── */

export function listHistory(db: DB, opts: { limit: number; before?: string | null; q?: string | null }): HistoryPage {
  const where: string[] = [];
  const params: Params = { limit: opts.limit + 1 };
  if (opts.before) {
    const [createdAt, seq] = decodeCursor(opts.before);
    where.push('(created_at < :cAt OR (created_at = :cAt AND seq < :cSeq))');
    params.cAt = createdAt;
    params.cSeq = seq;
  }
  if (opts.q) {
    where.push("(url LIKE :pat ESCAPE '\\' OR method LIKE :pat ESCAPE '\\')");
    params.pat = `%${opts.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }
  const sql = `SELECT ${SUMMARY_COLS} FROM history ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
               ORDER BY created_at DESC, seq DESC LIMIT :limit`;
  const rows = all(db, sql, params);
  const page = rows.slice(0, opts.limit);
  const last = page[page.length - 1];
  return {
    items: page.map(toSummary),
    nextCursor: rows.length > opts.limit && last ? encodeCursor(Number(last.created_at), Number(last.seq)) : null,
  };
}

export function getHistory(db: DB, id: string): HistoryEntry | null {
  const r = get(db, 'SELECT * FROM history WHERE id = :id', { id });
  return r ? toEntry(r) : null;
}

export function listAllHistory(db: DB): HistoryEntry[] {
  return all(db, 'SELECT * FROM history ORDER BY created_at DESC, seq DESC').map(toEntry);
}

export function countHistory(db: DB): number {
  return Number(get(db, 'SELECT COUNT(*) AS n FROM history')?.n ?? 0);
}

/* ───────────── writes ───────────── */

/** Copy of the result fit for storage: no historyId, body dropped when over the cap. */
export function storableResponse(response: StoredResponse, maxBodyBytes: number): StoredResponse {
  const { historyId: _ignored, ...rest } = response;
  if (rest.ok && Buffer.byteLength(rest.bodyBase64, 'base64') > maxBodyBytes) {
    return { ...rest, bodyBase64: '', bodyOmitted: true };
  }
  return rest;
}

function insert(db: DB, e: HistoryEntry): void {
  run(db, `INSERT INTO history (id, created_at, method, url, ok, status, error_code, total_ms, body_size, request, response)
           VALUES (:id, :createdAt, :method, :url, :ok, :status, :errorCode, :totalMs, :bodySize, :request, :response)
           ON CONFLICT(id) DO UPDATE SET created_at = excluded.created_at, method = excluded.method, url = excluded.url,
             ok = excluded.ok, status = excluded.status, error_code = excluded.error_code, total_ms = excluded.total_ms,
             body_size = excluded.body_size, request = excluded.request, response = excluded.response`, {
    id: e.id,
    createdAt: Math.round(e.createdAt),
    method: e.method,
    url: e.url,
    ok: e.ok ? 1 : 0,
    status: e.status,
    errorCode: e.errorCode,
    totalMs: e.totalMs,
    bodySize: e.bodySize === null ? null : Math.round(e.bodySize),
    request: JSON.stringify(e.request),
    response: e.response === null ? null : JSON.stringify(e.response),
  });
}

/** Records one exchange, then prunes beyond `limits.historyLimit`. */
export function recordHistory(
  db: DB,
  input: HistoryCreate,
  limits: { historyLimit: number; historyMaxBodyBytes: number },
): HistorySummary {
  const r = input.response;
  const entry: HistoryEntry = {
    id: randomUUID(),
    createdAt: Date.now(),
    method: input.method,
    url: input.url,
    ok: r.ok,
    status: r.ok ? r.status : null,
    errorCode: r.ok ? null : r.error.code,
    totalMs: r.timings.totalMs,
    bodySize: r.ok ? r.bodySize : null,
    request: input.request,
    response: storableResponse(r, limits.historyMaxBodyBytes),
  };
  tx(db, () => {
    insert(db, entry);
    pruneHistory(db, limits.historyLimit);
  });
  const { request: _req, response: _res, ...summary } = entry;
  return summary;
}

/** Inserts/overwrites an entry as-is (import). */
export function upsertHistory(db: DB, e: HistoryEntry): void {
  insert(db, e);
}

/** Keeps only the newest `keep` entries. */
export function pruneHistory(db: DB, keep: number): number {
  return run(db, `DELETE FROM history WHERE seq IN (
                    SELECT seq FROM history ORDER BY created_at DESC, seq DESC LIMIT -1 OFFSET :keep)`, { keep }).changes;
}

export function deleteHistory(db: DB, id: string): boolean {
  return run(db, 'DELETE FROM history WHERE id = :id', { id }).changes > 0;
}

export function clearHistory(db: DB): void {
  run(db, 'DELETE FROM history');
}
