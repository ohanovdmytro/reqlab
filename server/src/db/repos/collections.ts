// Collections and the saved requests inside them.

import { randomUUID } from 'node:crypto';
import type { Collection, CollectionWithRequests, RequestDoc, SavedRequest } from '../../../../shared/types.ts';
import { type DB, type Row, all, get, run, tx, parseJson } from '../sqlite.ts';

const toCollection = (r: Row): Collection => ({
  id: String(r.id),
  name: String(r.name),
  sortOrder: Number(r.sort_order),
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});

const toRequest = (r: Row): SavedRequest => ({
  id: String(r.id),
  collectionId: String(r.collection_id),
  name: String(r.name),
  request: parseJson<RequestDoc>(r.request),
  sortOrder: Number(r.sort_order),
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});

/* ───────────── collections ───────────── */

export function getCollection(db: DB, id: string): Collection | null {
  const r = get(db, 'SELECT * FROM collections WHERE id = :id', { id });
  return r ? toCollection(r) : null;
}

export function listCollections(db: DB): CollectionWithRequests[] {
  const cols = all(db, 'SELECT * FROM collections ORDER BY sort_order, created_at, id').map(toCollection);
  const reqs = all(db, 'SELECT * FROM requests ORDER BY sort_order, created_at, id').map(toRequest);
  const byCol = new Map<string, SavedRequest[]>(cols.map((c) => [c.id, []]));
  for (const r of reqs) byCol.get(r.collectionId)?.push(r);
  return cols.map((c) => ({ ...c, requests: byCol.get(c.id) ?? [] }));
}

export function createCollection(db: DB, input: { id?: string; name: string }): Collection {
  const now = Date.now();
  const row = get(db, 'SELECT COALESCE(MAX(sort_order) + 1, 0) AS next FROM collections');
  const c: Collection = { id: input.id ?? randomUUID(), name: input.name, sortOrder: Number(row?.next ?? 0), createdAt: now, updatedAt: now };
  run(db, 'INSERT INTO collections (id, name, sort_order, created_at, updated_at) VALUES (:id, :name, :sortOrder, :createdAt, :updatedAt)', { ...c });
  return c;
}

export function updateCollection(db: DB, id: string, patch: { name?: string; sortOrder?: number }): Collection | null {
  const cur = getCollection(db, id);
  if (!cur) return null;
  const next: Collection = { ...cur, name: patch.name ?? cur.name, sortOrder: patch.sortOrder ?? cur.sortOrder, updatedAt: Date.now() };
  run(db, 'UPDATE collections SET name = :name, sort_order = :sortOrder, updated_at = :updatedAt WHERE id = :id', {
    id, name: next.name, sortOrder: next.sortOrder, updatedAt: next.updatedAt,
  });
  return next;
}

/** Deletes a collection; its requests go with it (FK ON DELETE CASCADE). */
export function deleteCollection(db: DB, id: string): boolean {
  return run(db, 'DELETE FROM collections WHERE id = :id', { id }).changes > 0;
}

/** Inserts or fully overwrites a collection and its requests (import). */
export function upsertCollection(db: DB, c: CollectionWithRequests): void {
  tx(db, () => {
    run(db, `INSERT INTO collections (id, name, sort_order, created_at, updated_at) VALUES (:id, :name, :sortOrder, :createdAt, :updatedAt)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, sort_order = excluded.sort_order,
               created_at = excluded.created_at, updated_at = excluded.updated_at`, {
      id: c.id, name: c.name, sortOrder: c.sortOrder, createdAt: Math.round(c.createdAt), updatedAt: Math.round(c.updatedAt),
    });
    for (const r of c.requests) upsertRequest(db, { ...r, collectionId: c.id });
  });
}

/* ───────────── saved requests ───────────── */

export function getRequest(db: DB, id: string): SavedRequest | null {
  const r = get(db, 'SELECT * FROM requests WHERE id = :id', { id });
  return r ? toRequest(r) : null;
}

function nextRequestOrder(db: DB, collectionId: string): number {
  const row = get(db, 'SELECT COALESCE(MAX(sort_order) + 1, 0) AS next FROM requests WHERE collection_id = :collectionId', { collectionId });
  return Number(row?.next ?? 0);
}

const requestParams = (r: SavedRequest) => ({
  id: r.id,
  collectionId: r.collectionId,
  name: r.name,
  method: r.request.method,
  url: r.request.url,
  request: JSON.stringify(r.request),
  sortOrder: r.sortOrder,
  createdAt: Math.round(r.createdAt),
  updatedAt: Math.round(r.updatedAt),
});

export function createRequest(db: DB, input: { id?: string; collectionId: string; name: string; request: RequestDoc }): SavedRequest {
  const now = Date.now();
  const r: SavedRequest = {
    id: input.id ?? randomUUID(),
    collectionId: input.collectionId,
    name: input.name,
    request: input.request,
    sortOrder: nextRequestOrder(db, input.collectionId),
    createdAt: now,
    updatedAt: now,
  };
  run(db, `INSERT INTO requests (id, collection_id, name, method, url, request, sort_order, created_at, updated_at)
           VALUES (:id, :collectionId, :name, :method, :url, :request, :sortOrder, :createdAt, :updatedAt)`, requestParams(r));
  return r;
}

export function updateRequest(
  db: DB,
  id: string,
  patch: { name?: string; request?: RequestDoc; collectionId?: string; sortOrder?: number },
): SavedRequest | null {
  return tx(db, () => {
    const cur = getRequest(db, id);
    if (!cur) return null;
    const moved = patch.collectionId !== undefined && patch.collectionId !== cur.collectionId;
    const collectionId = patch.collectionId ?? cur.collectionId;
    const next: SavedRequest = {
      ...cur,
      name: patch.name ?? cur.name,
      request: patch.request ?? cur.request,
      collectionId,
      // Moving without an explicit position appends to the target collection.
      sortOrder: patch.sortOrder ?? (moved ? nextRequestOrder(db, collectionId) : cur.sortOrder),
      updatedAt: Date.now(),
    };
    run(db, `UPDATE requests SET collection_id = :collectionId, name = :name, method = :method, url = :url, request = :request,
               sort_order = :sortOrder, created_at = :createdAt, updated_at = :updatedAt WHERE id = :id`, requestParams(next));
    return next;
  });
}

export function deleteRequest(db: DB, id: string): boolean {
  return run(db, 'DELETE FROM requests WHERE id = :id', { id }).changes > 0;
}

export function upsertRequest(db: DB, r: SavedRequest): void {
  run(db, `INSERT INTO requests (id, collection_id, name, method, url, request, sort_order, created_at, updated_at)
           VALUES (:id, :collectionId, :name, :method, :url, :request, :sortOrder, :createdAt, :updatedAt)
           ON CONFLICT(id) DO UPDATE SET collection_id = excluded.collection_id, name = excluded.name, method = excluded.method,
             url = excluded.url, request = excluded.request, sort_order = excluded.sort_order,
             created_at = excluded.created_at, updated_at = excluded.updated_at`, requestParams(r));
}

export function deleteAllCollections(db: DB): void {
  run(db, 'DELETE FROM collections');
}
