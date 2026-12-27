// Entry point: `node server/src/index.ts`.

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig, type Config } from './config.ts';
import { createApp, type App } from './app.ts';
import { DB_FILENAME } from './db/sqlite.ts';

export { createApp, type App } from './app.ts';
export { loadConfig, type Config } from './config.ts';

/** Loads config (env + overrides), opens the DB and starts listening. */
export async function start(overrides: Partial<Config> = {}): Promise<App> {
  const app = createApp({ ...loadConfig(), ...overrides });
  await app.listen();
  return app;
}

async function main(): Promise<void> {
  const app = await start();
  const { address, port } = app.server.address() as { address: string; port: number };
  const shown = address.includes(':') ? `[${address}]` : address;
  console.log(`reqlab ${app.config.version} listening on http://${shown}:${port}/`);
  console.log(`  data:  ${path.join(app.config.dataDir, DB_FILENAME)}`);
  console.log(`  web:   ${app.config.webDist}`);
  console.log(`  hosts: ${app.config.allowedHosts.join(', ')}`);
  if (app.config.localhostAlias) console.log(`  localhost alias: ${app.config.localhostAlias}`);

  let stopping = false;
  const shutdown = (signal: string): void => {
    if (stopping) return;
    stopping = true;
    console.log(`reqlab: ${signal} received, shutting down`);
    app.close().then(() => process.exit(0), (err: unknown) => {
      console.error(err);
      process.exit(1);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(path.resolve(entry)).href) {
  main().catch((err: unknown) => {
    console.error(`reqlab failed to start: ${(err as Error)?.message ?? err}`);
    process.exit(1);
  });
}
