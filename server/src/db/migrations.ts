// Versioned schema migrations tracked in PRAGMA user_version.
// Append new migrations; never edit a released one.

import type { DatabaseSync } from 'node:sqlite';

export const MIGRATIONS: readonly string[] = [
  // 1: initial schema
  `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) STRICT;

  CREATE TABLE tabs (
    id       TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    data     TEXT NOT NULL
  ) STRICT;

  CREATE TABLE collections (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    sort_order REAL NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE requests (
    id            TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    method        TEXT NOT NULL,
    url           TEXT NOT NULL,
    request       TEXT NOT NULL,
    sort_order    REAL NOT NULL,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX requests_by_collection ON requests(collection_id, sort_order);

  CREATE TABLE environments (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    variables  TEXT NOT NULL,
    sort_order REAL NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE history (
    seq        INTEGER PRIMARY KEY AUTOINCREMENT,
    id         TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    method     TEXT NOT NULL,
    url        TEXT NOT NULL,
    ok         INTEGER NOT NULL,
    status     INTEGER,
    error_code TEXT,
    total_ms   REAL,
    body_size  INTEGER,
    request    TEXT NOT NULL,
    response   TEXT
  ) STRICT;
  CREATE INDEX history_newest_first ON history(created_at DESC, seq DESC);
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export function userVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  return row ? Number(row.user_version) : 0;
}

/** Applies pending migrations, each in its own transaction. */
export function migrate(db: DatabaseSync): void {
  const current = userVersion(db);
  if (current > SCHEMA_VERSION) {
    throw new Error(`Database schema version ${current} is newer than this server supports (${SCHEMA_VERSION}); upgrade reqlab.`);
  }
  for (let v = current; v < SCHEMA_VERSION; v++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(MIGRATIONS[v] as string);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}
