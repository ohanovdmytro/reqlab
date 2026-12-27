import { describe, expect, it } from 'vitest';
import type { CollectionWithRequests } from '../../../shared/types.ts';
import { blankRequest } from '../lib/request/model.ts';
import { computeDirty, showsDirtyDot } from './selectors.ts';

const col = (request = blankRequest()): CollectionWithRequests[] => [
  { id: 'c', name: 'C', sortOrder: 0, createdAt: 0, updatedAt: 0, requests: [{ id: 'r', collectionId: 'c', name: 'R', request, sortOrder: 0, createdAt: 0, updatedAt: 0 }] },
];

describe('dirty rules (finding 29)', () => {
  it('scratch tabs are dirty when non-empty but never show the dot', () => {
    const r = { ...blankRequest(), url: 'http://x' };
    expect(computeDirty(r, null, [])).toBe(true);
    expect(showsDirtyDot({ id: 't', request: r, dirty: true, savedRequestId: null })).toBe(false);
  });
  it('saved tabs compare with the saved request, ignoring row ids', () => {
    const saved = { ...blankRequest(), url: 'http://x', params: [{ id: 'a', key: 'k', value: 'v', enabled: true }] };
    const same = { ...saved, params: [{ id: 'b', key: 'k', value: 'v', enabled: true }] };
    expect(computeDirty(same, 'r', col(saved))).toBe(false);
    expect(computeDirty({ ...same, url: 'http://y' }, 'r', col(saved))).toBe(true);
    expect(showsDirtyDot({ id: 't', request: same, dirty: true, savedRequestId: 'r' })).toBe(true);
  });
});
