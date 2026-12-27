import type { TabState } from '../../../../shared/types.ts';
import { type DB, all, run, tx, parseJson } from '../sqlite.ts';

export function listTabs(db: DB): TabState[] {
  return all(db, 'SELECT data FROM tabs ORDER BY position').map((r) => parseJson<TabState>(r.data));
}

/** Replaces the whole ordered tab list atomically. */
export function replaceTabs(db: DB, tabs: TabState[]): TabState[] {
  return tx(db, () => {
    run(db, 'DELETE FROM tabs');
    tabs.forEach((t, i) => run(db, 'INSERT INTO tabs (id, position, data) VALUES (:id, :pos, :data)', { id: t.id, pos: i, data: JSON.stringify(t) }));
    return tabs;
  });
}
