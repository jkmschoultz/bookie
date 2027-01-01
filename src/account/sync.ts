import type { SQLiteDatabase } from 'expo-sqlite';

import * as repo from '@/db/books';
import type { SyncBook } from '@shared/books';

import { api, ApiError } from './api';

/** As many changes as the API takes in one request. */
const BATCH = 200;
/**
 * Each request stays comfortably under 2 MB, the most the account's database takes as one value, even with long notes.
 * Counted in bytes: an accented letter takes 2 and an emoji 4.
 */
const MAX_BATCH_BYTES = 1_500_000;
/** A safety stop: 20 rounds is 4,000 changes sent and 10,000 received in one go; the rest waits for the next sync. */
const MAX_ROUNDS = 20;

interface SyncReply {
  cursor: number;
  changes: SyncBook[];
  more: boolean;
}

const utf8 = new TextEncoder();

/** Takes as many leading changes as fit inside `maxBytes` (at least one, so progress never stalls). */
function takeFitting(changes: SyncBook[], maxBytes: number): SyncBook[] {
  if (changes.length <= 1) return changes;
  const out: SyncBook[] = [];
  let bytes = 2; // []
  for (const c of changes) {
    const size = utf8.encode(JSON.stringify(c)).length + 1;
    if (out.length > 0 && bytes + size > maxBytes) break;
    out.push(c);
    bytes += size;
  }
  return out;
}

/**
 * One sync: send this device's changes and take in the account's, until both sides are up to date. The library on the
 * device stays the source of truth for the shelf; this only moves changes. Returns how many books changed here, and
 * the new cursor, which is saved after every round so an interrupted sync carries on where it stopped, and whether
 * everything was sent. `bulk` says the changes are a whole library sent after signing in, not news for friends.
 */
export async function syncLibrary(
  db: SQLiteDatabase,
  cursor: number,
  saveCursor: (cursor: number) => Promise<void>,
  bulk = false,
): Promise<{ changed: number; cursor: number; done: boolean }> {
  let changed = 0;
  let maxBatch = BATCH;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const pending = await repo.pendingChanges(db, maxBatch);
    const send = takeFitting(pending, MAX_BATCH_BYTES);
    let reply: SyncReply;
    try {
      reply = await api<SyncReply>('POST', '/api/sync', { since: cursor, changes: send, ...(bulk && send.length ? { bulk: true } : {}) });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'too_large' && send.length > 1) {
        maxBatch = Math.max(1, Math.floor(send.length / 2));
        continue;
      }
      throw e;
    }
    changed += await repo.applyRemote(db, reply.changes);
    await repo.markSent(db, send);
    await repo.purgeTombstones(db, false);
    cursor = reply.cursor;
    await saveCursor(cursor);
    if (!reply.more && pending.length < maxBatch && send.length === pending.length) return { changed, cursor, done: true };
  }
  return { changed, cursor, done: false };
}
