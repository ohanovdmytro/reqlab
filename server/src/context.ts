import type { Config } from './config.ts';
import type { DB } from './db/sqlite.ts';

/** Everything a handler needs; created once per app. */
export interface AppContext {
  config: Config;
  db: DB;
}
