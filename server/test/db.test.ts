import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DB_FILENAME, openDatabase } from '../src/db/sqlite.ts';
import { SCHEMA_VERSION, userVersion } from '../src/db/migrations.ts';
import { createCollection, deleteCollection, createRequest, listCollections } from '../src/db/repos/collections.ts';
import { getSettings, updateSettings } from '../src/db/repos/settings.ts';
import { api, sampleRequest, startApp, tmpDir } from './helpers.ts';

test('fresh database: created in a new data dir, migrated, pragmas set', () => {
  const dir = tmpDir();
  try {
    const dataDir = path.join(dir, 'nested', 'data');
    const db = openDatabase(dataDir);
    assert.ok(fs.existsSync(path.join(dataDir, DB_FILENAME)));
    assert.equal(userVersion(db), SCHEMA_VERSION);
    assert.equal((db.prepare('PRAGMA journal_mode').get() as any).journal_mode, 'wal');
    assert.equal((db.prepare('PRAGMA foreign_keys').get() as any).foreign_keys, 1);
    assert.equal((db.prepare('PRAGMA busy_timeout').get() as any).timeout, 5000);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as any[]).map((r) => r.name);
    assert.deepEqual(tables, ['collections', 'environments', 'history', 'requests', 'settings', 'tabs']);
    db.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('reopening an existing database keeps data and does not re-run migrations', () => {
  const dir = tmpDir();
  try {
    let db = openDatabase(dir);
    const c = createCollection(db, { name: 'Persisted' });
    updateSettings(db, { theme: 'dark' });
    db.close();

    db = openDatabase(dir);
    assert.equal(userVersion(db), SCHEMA_VERSION);
    assert.deepEqual(listCollections(db).map((x) => x.id), [c.id]);
    assert.equal(getSettings(db).theme, 'dark');
    assert.equal(getSettings(db).historyLimit, 500, 'missing keys fall back to defaults');
    db.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a database from a newer schema is refused', () => {
  const dir = tmpDir();
  try {
    const raw = new DatabaseSync(path.join(dir, DB_FILENAME));
    raw.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
    raw.close();
    assert.throws(() => openDatabase(dir), /newer than this server supports/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('FK cascade at the SQL level', () => {
  const dir = tmpDir();
  try {
    const db = openDatabase(dir);
    const c = createCollection(db, { name: 'C' });
    createRequest(db, { collectionId: c.id, name: 'R', request: sampleRequest() });
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM requests').get() as any).n, 1);
    assert.ok(deleteCollection(db, c.id));
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM requests').get() as any).n, 0);
    assert.throws(() => createRequest(db, { collectionId: 'missing', name: 'R', request: sampleRequest() }), /FOREIGN KEY/);
    db.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('data survives an app restart on the same data dir', async () => {
  const dir = tmpDir();
  try {
    let t = await startApp({ dataDir: dir });
    await api(t.port, 'POST', '/api/collections', { id: 'keep', name: 'Keep me' });
    await t.stop(); // removes only its own temp dir, not dataDir
    t = await startApp({ dataDir: dir });
    const cols = (await api(t.port, 'GET', '/api/collections')).body;
    assert.deepEqual(cols.map((c: any) => c.id), ['keep']);
    await t.stop();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
