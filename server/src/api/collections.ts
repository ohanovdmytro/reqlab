import type { Collection, CollectionWithRequests, SavedRequest } from '../../../shared/types.ts';
import type { AppContext } from '../context.ts';
import type { Router } from '../http/router.ts';
import { badRequest, conflict, notFound } from '../http/errors.ts';
import { tx } from '../db/sqlite.ts';
import * as repo from '../db/repos/collections.ts';
import { collectionCreate, collectionPatch, requestCreate, requestPatch } from '../validate.ts';

const OK = { ok: true } as const;

export function registerCollections(router: Router, ctx: AppContext): void {
  const { db } = ctx;

  const requireCollection = (id: string, field?: string): void => {
    if (repo.getCollection(db, id)) return;
    if (field) throw badRequest(`${field}: collection "${id}" does not exist`);
    throw notFound(`Collection "${id}" not found`);
  };

  router.get('/api/collections', (): CollectionWithRequests[] => repo.listCollections(db));

  router.post('/api/collections', ({ body }): Collection => {
    const input = collectionCreate(body);
    return tx(db, () => {
      if (input.id && repo.getCollection(db, input.id)) throw conflict(`Collection "${input.id}" already exists`);
      return repo.createCollection(db, input);
    });
  });

  router.patch('/api/collections/:id', ({ params, body }): Collection => {
    const c = repo.updateCollection(db, params.id as string, collectionPatch(body));
    if (!c) throw notFound(`Collection "${params.id}" not found`);
    return c;
  });

  router.delete('/api/collections/:id', ({ params }) => {
    if (!repo.deleteCollection(db, params.id as string)) throw notFound(`Collection "${params.id}" not found`);
    return OK;
  });

  router.post('/api/requests', ({ body }): SavedRequest => {
    const input = requestCreate(body);
    return tx(db, () => {
      requireCollection(input.collectionId, 'collectionId');
      if (input.id && repo.getRequest(db, input.id)) throw conflict(`Request "${input.id}" already exists`);
      return repo.createRequest(db, input);
    });
  });

  router.patch('/api/requests/:id', ({ params, body }): SavedRequest => {
    const patch = requestPatch(body);
    return tx(db, () => {
      if (patch.collectionId !== undefined) requireCollection(patch.collectionId, 'collectionId');
      const r = repo.updateRequest(db, params.id as string, patch);
      if (!r) throw notFound(`Request "${params.id}" not found`);
      return r;
    });
  });

  router.delete('/api/requests/:id', ({ params }) => {
    if (!repo.deleteRequest(db, params.id as string)) throw notFound(`Request "${params.id}" not found`);
    return OK;
  });
}
