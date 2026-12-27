// SQLite connection helpers on top of node:sqlite (DatabaseSync).

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { migrate } from './migrations.ts';

export type DB = DatabaseSync;
export type Params = Record<string, SQLInputValue>;
export type Row = Record<string, unknown>;

export const DB_FILENAME = 'reqlab.db';

/** Opens (creating if needed) <dataDir>/reqlab.db, applies pragmas and migrations. */
export function openDatabase(dataDir: string): DB {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, DB_FILENAME));
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  migrate(db);
  return db;
}

const cache = new WeakMap<DB, Map<string, StatementSync>>();

/** Prepared-statement cache per connection. */
export function stmt(db: DB, sql: string): StatementSync {
  let m = cache.get(db);
  if (!m) cache.set(db, (m = new Map()));
  let s = m.get(sql);
  if (!s) m.set(sql, (s = db.prepare(sql)));
  return s;
}

export const all = (db: DB, sql: string, params: Params = {}): Row[] => stmt(db, sql).all(params) as Row[];
export const get = (db: DB, sql: string, params: Params = {}): Row | undefined => stmt(db, sql).get(params) as Row | undefined;
export const run = (db: DB, sql: string, params: Params = {}): { changes: number } => {
  const r = stmt(db, sql).run(params);
  return { changes: Number(r.changes) };
};

const depth = new WeakMap<DB, number>();

/** Runs fn in a transaction (nested calls join the outer one). */
export function tx<T>(db: DB, fn: () => T): T {
  const d = depth.get(db) ?? 0;
  if (d > 0) {
    depth.set(db, d + 1);
    try {
      return fn();
    } finally {
      depth.set(db, d);
    }
  }
  db.exec('BEGIN IMMEDIATE');
  depth.set(db, 1);
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    depth.set(db, 0);
  }
}

export const parseJson = <T>(text: unknown): T => JSON.parse(String(text)) as T;
