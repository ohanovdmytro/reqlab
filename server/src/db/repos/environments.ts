import { randomUUID } from 'node:crypto';
import type { Environment, KV } from '../../../../shared/types.ts';
import { type DB, type Row, all, get, run, parseJson } from '../sqlite.ts';

const toEnvironment = (r: Row): Environment => ({
  id: String(r.id),
  name: String(r.name),
  variables: parseJson<KV[]>(r.variables),
  sortOrder: Number(r.sort_order),
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});

const params = (e: Environment) => ({
  id: e.id,
  name: e.name,
  variables: JSON.stringify(e.variables),
  sortOrder: e.sortOrder,
  createdAt: Math.round(e.createdAt),
  updatedAt: Math.round(e.updatedAt),
});

export function listEnvironments(db: DB): Environment[] {
  return all(db, 'SELECT * FROM environments ORDER BY sort_order, created_at, id').map(toEnvironment);
}

export function getEnvironment(db: DB, id: string): Environment | null {
  const r = get(db, 'SELECT * FROM environments WHERE id = :id', { id });
  return r ? toEnvironment(r) : null;
}

export function createEnvironment(db: DB, input: { id?: string; name: string; variables: KV[] }): Environment {
  const now = Date.now();
  const row = get(db, 'SELECT COALESCE(MAX(sort_order) + 1, 0) AS next FROM environments');
  const e: Environment = { id: input.id ?? randomUUID(), name: input.name, variables: input.variables, sortOrder: Number(row?.next ?? 0), createdAt: now, updatedAt: now };
  run(db, `INSERT INTO environments (id, name, variables, sort_order, created_at, updated_at)
           VALUES (:id, :name, :variables, :sortOrder, :createdAt, :updatedAt)`, params(e));
  return e;
}

export function updateEnvironment(db: DB, id: string, patch: { name?: string; variables?: KV[]; sortOrder?: number }): Environment | null {
  const cur = getEnvironment(db, id);
  if (!cur) return null;
  const next: Environment = {
    ...cur,
    name: patch.name ?? cur.name,
    variables: patch.variables ?? cur.variables,
    sortOrder: patch.sortOrder ?? cur.sortOrder,
    updatedAt: Date.now(),
  };
  run(db, 'UPDATE environments SET name = :name, variables = :variables, sort_order = :sortOrder, updated_at = :updatedAt WHERE id = :id', {
    id, name: next.name, variables: JSON.stringify(next.variables), sortOrder: next.sortOrder, updatedAt: next.updatedAt,
  });
  return next;
}

export function deleteEnvironment(db: DB, id: string): boolean {
  return run(db, 'DELETE FROM environments WHERE id = :id', { id }).changes > 0;
}

export function upsertEnvironment(db: DB, e: Environment): void {
  run(db, `INSERT INTO environments (id, name, variables, sort_order, created_at, updated_at)
           VALUES (:id, :name, :variables, :sortOrder, :createdAt, :updatedAt)
           ON CONFLICT(id) DO UPDATE SET name = excluded.name, variables = excluded.variables, sort_order = excluded.sort_order,
             created_at = excluded.created_at, updated_at = excluded.updated_at`, params(e));
}

export function deleteAllEnvironments(db: DB): void {
  run(db, 'DELETE FROM environments');
}
