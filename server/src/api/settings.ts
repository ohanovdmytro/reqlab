import type { Settings, TabState } from '../../../shared/types.ts';
import type { AppContext } from '../context.ts';
import type { Router } from '../http/router.ts';
import { tx } from '../db/sqlite.ts';
import { getSettings, updateSettings } from '../db/repos/settings.ts';
import { pruneHistory } from '../db/repos/history.ts';
import { replaceTabs } from '../db/repos/tabs.ts';
import { settingsPatch, tabList } from '../validate.ts';

export function registerSettings(router: Router, ctx: AppContext): void {
  const { db } = ctx;

  // Accepts a full Settings object (missing fields keep their current value).
  router.put('/api/settings', ({ body }): Settings => {
    const patch = settingsPatch(body);
    return tx(db, () => {
      const before = getSettings(db);
      const next = updateSettings(db, patch);
      if (next.historyLimit < before.historyLimit) pruneHistory(db, next.historyLimit);
      return next;
    });
  });

  router.put('/api/tabs', ({ body }): TabState[] => replaceTabs(db, tabList(body)));
}
