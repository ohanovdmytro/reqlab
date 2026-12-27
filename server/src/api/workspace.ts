// GET /api/export and POST /api/import?mode=merge|replace

import type { Bootstrap, WorkspaceExport } from '../../../shared/types.ts';
import type { AppContext } from '../context.ts';
import type { Router } from '../http/router.ts';
import { badRequest } from '../http/errors.ts';
import { tx } from '../db/sqlite.ts';
import { deleteAllCollections, listCollections, upsertCollection } from '../db/repos/collections.ts';
import { deleteAllEnvironments, listEnvironments, upsertEnvironment } from '../db/repos/environments.ts';
import { clearHistory, listAllHistory, pruneHistory, storableResponse, upsertHistory } from '../db/repos/history.ts';
import { getSettings } from '../db/repos/settings.ts';
import { workspaceExport } from '../validate.ts';
import { buildBootstrap } from './bootstrap.ts';

const IMPORT_BODY_LIMIT = 200 * 1024 * 1024;
const TRUE = new Set(['1', 'true', 'yes']);

export function registerWorkspace(router: Router, ctx: AppContext): void {
  const { db } = ctx;

  // History is left out unless ?history=true (it can be large and holds response data).
  router.get('/api/export', ({ query }): WorkspaceExport => {
    const out: WorkspaceExport = {
      format: 'reqlab-workspace',
      version: 1,
      exportedAt: Date.now(),
      collections: listCollections(db),
      environments: listEnvironments(db),
    };
    if (TRUE.has((query.get('history') ?? '').toLowerCase())) out.history = listAllHistory(db);
    return out;
  });

  router.post('/api/import', ({ query, body }): Bootstrap => {
    const mode = query.get('mode') ?? 'merge';
    if (mode !== 'merge' && mode !== 'replace') throw badRequest('mode must be "merge" or "replace"');
    const data = workspaceExport(body);
    tx(db, () => {
      if (mode === 'replace') {
        deleteAllCollections(db); // requests cascade
        deleteAllEnvironments(db);
        if (data.history) clearHistory(db);
      }
      for (const c of data.collections) upsertCollection(db, c);
      for (const e of data.environments) upsertEnvironment(db, e);
      if (data.history) {
        const s = getSettings(db);
        for (const h of data.history) {
          upsertHistory(db, { ...h, response: h.response && storableResponse(h.response, s.historyMaxBodyBytes) });
        }
        pruneHistory(db, s.historyLimit);
      }
    });
    return buildBootstrap(ctx);
  }, { bodyLimit: IMPORT_BODY_LIMIT });
}
