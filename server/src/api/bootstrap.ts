import type { Bootstrap, ServerInfo } from '../../../shared/types.ts';
import type { AppContext } from '../context.ts';
import type { Router } from '../http/router.ts';
import { listCollections } from '../db/repos/collections.ts';
import { listEnvironments } from '../db/repos/environments.ts';
import { listHistory } from '../db/repos/history.ts';
import { getSettings } from '../db/repos/settings.ts';
import { listTabs } from '../db/repos/tabs.ts';
import { DEFAULT_HISTORY_PAGE } from './history.ts';

export function serverInfo(ctx: AppContext): ServerInfo {
  return { version: ctx.config.version, localhostAlias: ctx.config.localhostAlias, allowedHosts: ctx.config.allowedHosts };
}

export function buildBootstrap(ctx: AppContext): Bootstrap {
  const { db } = ctx;
  return {
    server: serverInfo(ctx),
    settings: getSettings(db),
    tabs: listTabs(db),
    collections: listCollections(db),
    environments: listEnvironments(db),
    history: listHistory(db, { limit: DEFAULT_HISTORY_PAGE }),
  };
}

export function registerBootstrap(router: Router, ctx: AppContext): void {
  router.get('/api/bootstrap', () => buildBootstrap(ctx));
}
