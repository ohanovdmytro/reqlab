import type { AppContext } from '../context.ts';
import { Router } from '../http/router.ts';
import { registerBootstrap } from './bootstrap.ts';
import { registerCollections } from './collections.ts';
import { registerEnvironments } from './environments.ts';
import { registerHistory } from './history.ts';
import { registerSettings } from './settings.ts';
import { registerWorkspace } from './workspace.ts';

/** Router for everything under /api. */
export function createApiRouter(ctx: AppContext): Router {
  const router = new Router();
  registerBootstrap(router, ctx);
  registerSettings(router, ctx);
  registerCollections(router, ctx);
  registerEnvironments(router, ctx);
  registerHistory(router, ctx);
  registerWorkspace(router, ctx);
  return router;
}
