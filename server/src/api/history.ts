import type { HistoryEntry, HistoryPage, HistorySummary } from '../../../shared/types.ts';
import type { AppContext } from '../context.ts';
import type { Router } from '../http/router.ts';
import { badRequest, notFound } from '../http/errors.ts';
import * as repo from '../db/repos/history.ts';
import { getSettings } from '../db/repos/settings.ts';
import { historyCreate } from '../validate.ts';

export const DEFAULT_HISTORY_PAGE = 50;
export const MAX_HISTORY_PAGE = 500;
/** Direct-mode responses carry base64 bodies of up to 50 MB decoded. */
const HISTORY_BODY_LIMIT = 100 * 1024 * 1024;

function parseLimit(raw: string | null): number {
  if (raw === null || raw === '') return DEFAULT_HISTORY_PAGE;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_HISTORY_PAGE) throw badRequest(`limit must be an integer 1-${MAX_HISTORY_PAGE}`);
  return n;
}

export function registerHistory(router: Router, ctx: AppContext): void {
  const { db } = ctx;

  router.get('/api/history', ({ query }): HistoryPage => repo.listHistory(db, {
    limit: parseLimit(query.get('limit')),
    before: query.get('before') || null,
    q: query.get('q')?.trim() || null,
  }));

  router.get('/api/history/:id', ({ params }): HistoryEntry => {
    const e = repo.getHistory(db, params.id as string);
    if (!e) throw notFound(`History entry "${params.id}" not found`);
    return e;
  });

  router.post('/api/history', ({ body }): HistorySummary => repo.recordHistory(db, historyCreate(body), getSettings(db)), {
    bodyLimit: HISTORY_BODY_LIMIT,
  });

  router.delete('/api/history/:id', ({ params }) => {
    if (!repo.deleteHistory(db, params.id as string)) throw notFound(`History entry "${params.id}" not found`);
    return { ok: true } as const;
  });

  router.delete('/api/history', () => {
    repo.clearHistory(db);
    return { ok: true } as const;
  });
}
