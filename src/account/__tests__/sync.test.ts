import * as repo from '@/db/books';
import { migrate } from '@/db/migrations';
import { makeBook } from '@/test/makeBook';
import { nodeSqlite } from '@/test/nodeSqlite';
import type { NewBook } from '@/types';

import { ApiError } from '../api';
import * as apiModule from '../api';
import { syncLibrary } from '../sync';

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

const newBook = (overrides: Partial<NewBook> = {}): NewBook => {
  const { id, ...book } = makeBook(overrides);
  return book;
};

describe('syncLibrary', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('splits large pending libraries across rounds and shrinks batch on 413', async () => {
    const db = nodeSqlite();
    await migrate(db);
    for (let i = 0; i < 4; i++) await repo.insertBook(db, newBook({ title: `Book ${i}` }));

    const calls: number[] = [];
    let failFirst = true;
    jest.spyOn(apiModule, 'api').mockImplementation(async (_method, _path, body) => {
      const { changes } = body as { changes: { id: string; updatedAt: number }[] };
      calls.push(changes.length);
      if (failFirst) {
        failFirst = false;
        throw new ApiError(413, 'too_large', 'That request is too large.');
      }
      return { cursor: calls.length, changes: [], more: false } as never;
    });

    const cursors: number[] = [];
    const res = await syncLibrary(db, 0, async (c) => {
      cursors.push(c);
    });
    expect(res.done).toBe(true);
    expect(calls).toEqual([4, 2, 2, 0]);
    expect(cursors.length).toBeGreaterThan(0);
    expect(await repo.pendingChanges(db, 10)).toEqual([]);
  });

  it('counts bytes, not characters, when splitting long notes', async () => {
    const db = nodeSqlite();
    await migrate(db);
    // 1.2 million characters, but 2.4 MB.
    for (let i = 0; i < 80; i++) await repo.insertBook(db, newBook({ title: `Book ${i}`, notes: 'å'.repeat(15_000) }));
    const sizes: number[] = [];
    let sent = 0;
    jest.spyOn(apiModule, 'api').mockImplementation(async (_method, _path, body) => {
      const { changes } = body as { changes: unknown[] };
      sizes.push(Buffer.byteLength(JSON.stringify(changes)));
      sent += changes.length;
      return { cursor: sizes.length, changes: [], more: false } as never;
    });
    expect((await syncLibrary(db, 0, async () => {})).done).toBe(true);
    expect(sent).toBe(80);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(1_500_000);
  });

  it('doesn’t shrink the batch when the account is full, it stops', async () => {
    const db = nodeSqlite();
    await migrate(db);
    for (let i = 0; i < 4; i++) await repo.insertBook(db, newBook({ title: `Book ${i}` }));
    const api = jest.spyOn(apiModule, 'api').mockRejectedValue(new ApiError(413, 'account_full', 'Your account is full.'));
    await expect(syncLibrary(db, 0, async () => {})).rejects.toMatchObject({ code: 'account_full' });
    expect(api).toHaveBeenCalledTimes(1);
    expect(await repo.pendingChanges(db, 10)).toHaveLength(4);
  });
});
