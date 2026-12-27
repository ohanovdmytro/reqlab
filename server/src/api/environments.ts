import type { Environment } from '../../../shared/types.ts';
import type { AppContext } from '../context.ts';
import type { Router } from '../http/router.ts';
import { conflict, notFound } from '../http/errors.ts';
import { tx } from '../db/sqlite.ts';
import * as repo from '../db/repos/environments.ts';
import { getSettings, updateSettings } from '../db/repos/settings.ts';
import { environmentCreate, environmentPatch } from '../validate.ts';

export function registerEnvironments(router: Router, ctx: AppContext): void {
  const { db } = ctx;

  router.get('/api/environments', (): Environment[] => repo.listEnvironments(db));

  router.post('/api/environments', ({ body }): Environment => {
    const input = environmentCreate(body);
    return tx(db, () => {
      if (input.id && repo.getEnvironment(db, input.id)) throw conflict(`Environment "${input.id}" already exists`);
      return repo.createEnvironment(db, input);
    });
  });

  router.patch('/api/environments/:id', ({ params, body }): Environment => {
    const e = repo.updateEnvironment(db, params.id as string, environmentPatch(body));
    if (!e) throw notFound(`Environment "${params.id}" not found`);
    return e;
  });

  router.delete('/api/environments/:id', ({ params }) => {
    const id = params.id as string;
    return tx(db, () => {
      if (!repo.deleteEnvironment(db, id)) throw notFound(`Environment "${id}" not found`);
      // Don't leave the deleted environment selected.
      if (getSettings(db).activeEnvironmentId === id) updateSettings(db, { activeEnvironmentId: null });
      return { ok: true } as const;
    });
  });
}
