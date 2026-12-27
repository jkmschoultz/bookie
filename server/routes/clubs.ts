import { duplicateKey } from '../../shared/books';
import {
  bookDetails,
  cleanClubName,
  CLUB_BOOKS_MAX,
  CLUB_MEMBERS_MAX,
  clubCover,
  INVITE_DAYS,
  progressOf,
  type BookDetails,
  type ClubBook,
  type ClubBookState,
  type ClubDetail,
  type ClubInvite,
  type ClubSummary,
  type MemberProgress,
} from '../../shared/clubs';
import { readSchedule } from '../../shared/meetings';
import type { ReadStatus } from '../../src/types';
import { param, type Ctx } from '../context';
import { randomToken } from '../crypto';
import type { Statement } from '../db';
import { ApiError, badRequest, json, notFound, readJson, str } from '../http';
import { hit, LIMITS } from '../rateLimit';
import { book as checkedBook, day } from '../validate';
import { notifyClubInvite } from './notifications';

/**
 * Book clubs: a few people reading one book at a time. You get in by accepting a friend's invitation or by opening an
 * invite link, so members may be strangers to each other. All they learn is each other's names and, from those who
 * share it, where they stand with the club's books (and a rating once finished). Everything else on a shelf stays
 * between friends. Any member can invite people and suggest books; the owner picks the book and can remove people.
 */

const INVITE_MS = INVITE_DAYS * 24 * 60 * 60 * 1000;
/** A link with less than this left is replaced when someone asks for one to send. */
const INVITE_MIN_LEFT_MS = 2 * 24 * 60 * 60 * 1000;
/** Clubs one person can be in. */
const CLUBS_MAX = 20;

const gone = () => notFound('That club isn’t there, or you’re not in it.');
const full = () => new ApiError(409, 'club_full', `A club has room for ${CLUB_MEMBERS_MAX} people, and this one is full.`);
const ownerOnly = () => new ApiError(403, 'owner_only', 'Only the person who runs the club can do that.');
const deadLink = () => notFound('This invite link has expired or been replaced. Ask for a new one.');

interface ClubRow {
  id: string;
  name: string;
  owner_id: string;
  schedule: string | null;
  share: number;
}

/** The club, for someone who has joined it. Anyone else is told it isn't there. */
async function clubFor(ctx: Ctx, userId: string): Promise<ClubRow> {
  const club = await ctx.db
    .prepare("SELECT c.id, c.name, c.owner_id, c.schedule, m.share FROM clubs c JOIN club_members m ON m.club_id = c.id WHERE c.id = ? AND m.user_id = ? AND m.status = 'joined'")
    .bind(param(ctx, 0), userId)
    .first<ClubRow>();
  if (!club) throw gone();
  return club;
}

async function ownedClub(ctx: Ctx, userId: string): Promise<ClubRow> {
  const club = await clubFor(ctx, userId);
  if (club.owner_id !== userId) throw ownerOnly();
  return club;
}

async function roomForAnotherClub(ctx: Ctx, userId: string): Promise<void> {
  const row = await ctx.db.prepare("SELECT COUNT(*) AS n FROM club_members WHERE user_id = ? AND status = 'joined'").bind(userId).first<{ n: number }>();
  if ((row?.n ?? 0) >= CLUBS_MAX) throw new ApiError(409, 'too_many_clubs', `You can be in ${CLUBS_MAX} clubs at most. Leave one first.`);
}

interface BookRow {
  id: string;
  club_id: string;
  data: string;
  state: ClubBookState;
  meet_on: string | null;
  suggested_by: string | null;
}

const toBook = (r: BookRow): ClubBook => ({ id: r.id, state: r.state, meetOn: r.meet_on, suggestedBy: r.suggested_by, book: JSON.parse(r.data) as BookDetails });

/** A club's schedule as stored; a bad one counts as none. */
const schedule = (stored: string | null) => (stored ? readSchedule(JSON.parse(stored)) : null);

/** The current book first, then suggestions in the order they came, then what's been read, latest first. */
const BOOK_ORDER = `CASE state WHEN 'current' THEN 0 WHEN 'suggested' THEN 1 ELSE 2 END, CASE WHEN state = 'past' THEN -picked_at ELSE created_at END, id`;

/** GET /api/clubs → the clubs you're in, with their books for the hallway, and invitations waiting. */
export async function listClubs(ctx: Ctx, userId: string): Promise<Response> {
  const { results } = await ctx.db
    .prepare(
      `SELECT c.id, c.name, c.schedule, m.status, COALESCE(u.display_name, u.username) AS invited_by,
         (SELECT COUNT(*) FROM club_members x WHERE x.club_id = c.id AND x.status = 'joined') AS members
       FROM club_members m JOIN clubs c ON c.id = m.club_id LEFT JOIN users u ON u.id = m.invited_by
       WHERE m.user_id = ? ORDER BY COALESCE(m.joined_at, m.created_at), c.id`,
    )
    .bind(userId)
    .all<{ id: string; name: string; schedule: string | null; status: 'invited' | 'joined'; invited_by: string | null; members: number }>();
  const { results: books } = await ctx.db
    .prepare(
      `SELECT id, club_id, data, state, meet_on, suggested_by FROM club_books
       WHERE club_id IN (SELECT club_id FROM club_members WHERE user_id = ? AND status = 'joined') ORDER BY ${BOOK_ORDER}`,
    )
    .bind(userId)
    .all<BookRow>();
  const clubs: ClubSummary[] = results
    .filter((r) => r.status === 'joined')
    .map((r) => ({ id: r.id, name: r.name, members: r.members, schedule: schedule(r.schedule), books: books.filter((b) => b.club_id === r.id).map(toBook) }));
  const invites: ClubInvite[] = results.filter((r) => r.status === 'invited').map((r) => ({ id: r.id, name: r.name, members: r.members, invitedBy: r.invited_by }));
  return json({ clubs, invites });
}

/** POST /api/clubs { name, share } → a new club, run by you. */
export async function createClub(ctx: Ctx, userId: string): Promise<Response> {
  const body = await readJson(ctx.request);
  const name = clubName(body.name);
  const share = shareFlag(body.share);
  await roomForAnotherClub(ctx, userId);
  await hit(ctx.db, LIMITS.clubsMade, userId, ctx.now);
  const id = randomToken(16);
  await ctx.db.batch([
    ctx.db.prepare('INSERT INTO clubs (id, name, owner_id, created_at) VALUES (?, ?, ?, ?)').bind(id, name, userId, ctx.now),
    ctx.db.prepare("INSERT INTO club_members (club_id, user_id, status, share, created_at, joined_at) VALUES (?1, ?2, 'joined', ?3, ?4, ?4)").bind(id, userId, share, ctx.now),
  ]);
  return json({ id }, 201);
}

function clubName(raw: unknown): string {
  const name = cleanClubName(raw);
  if (!name) throw badRequest('Give the club a name.');
  return name;
}

/** Sharing is always said outright, never assumed. */
function shareFlag(raw: unknown): 0 | 1 {
  if (typeof raw !== 'boolean') throw badRequest('share must be true or false.');
  return raw ? 1 : 0;
}

/** GET /api/clubs/:id → who's in it and its books. */
export async function clubDetail(ctx: Ctx, userId: string): Promise<Response> {
  const club = await clubFor(ctx, userId);
  const { results: people } = await ctx.db
    .prepare(
      `SELECT m.user_id, m.status, COALESCE(u.display_name, u.username) AS name FROM club_members m JOIN users u ON u.id = m.user_id
       WHERE m.club_id = ?1 AND (m.status = 'joined' OR m.invited_by = ?2) ORDER BY m.joined_at, m.created_at, m.user_id`,
    )
    .bind(club.id, userId)
    .all<{ user_id: string; status: 'invited' | 'joined'; name: string }>();
  const { results: books } = await ctx.db
    .prepare(`SELECT id, club_id, data, state, meet_on, suggested_by FROM club_books WHERE club_id = ? ORDER BY ${BOOK_ORDER}`)
    .bind(club.id)
    .all<BookRow>();
  const those = (status: string) => people.filter((p) => p.status === status).map((p) => ({ userId: p.user_id, name: p.name }));
  const detail: ClubDetail = { id: club.id, name: club.name, ownerId: club.owner_id, members: those('joined'), invited: those('invited'), share: !!club.share, schedule: schedule(club.schedule), books: books.map(toBook) };
  return json({ club: detail });
}

/** PATCH /api/clubs/:id { name?, share? } → rename it (owner), or change whether the others see where you stand. */
export async function updateClub(ctx: Ctx, userId: string): Promise<Response> {
  const club = await clubFor(ctx, userId);
  const body = await readJson(ctx.request);
  const statements: Statement[] = [];
  if ('name' in body) {
    if (club.owner_id !== userId) throw ownerOnly();
    statements.push(ctx.db.prepare('UPDATE clubs SET name = ? WHERE id = ?').bind(clubName(body.name), club.id));
  }
  if ('share' in body) statements.push(ctx.db.prepare('UPDATE club_members SET share = ? WHERE club_id = ? AND user_id = ?').bind(shareFlag(body.share), club.id, userId));
  if (statements.length) await ctx.db.batch(statements);
  return json({ ok: true });
}

export async function deleteClub(ctx: Ctx, userId: string): Promise<Response> {
  const club = await ownedClub(ctx, userId);
  await ctx.db.prepare('DELETE FROM clubs WHERE id = ?').bind(club.id).run();
  return json({ ok: true });
}

/**
 * POST /api/clubs/:id/link { reset? } → the club's invite link, made if there isn't one with a few days left. There's
 * only ever one, so making a new one (`reset`, for the owner) stops the last one working.
 */
export async function inviteLink(ctx: Ctx, userId: string): Promise<Response> {
  const club = await clubFor(ctx, userId);
  const reset = (await readJson(ctx.request)).reset === true;
  if (reset && club.owner_id !== userId) throw ownerOnly();
  await ctx.db
    .prepare('UPDATE clubs SET invite_code = ?, invite_expires_at = ? WHERE id = ? AND (? OR invite_code IS NULL OR invite_expires_at < ?)')
    .bind(randomToken(16), ctx.now + INVITE_MS, club.id, reset ? 1 : 0, ctx.now + INVITE_MIN_LEFT_MS)
    .run();
  const row = await ctx.db.prepare('SELECT invite_code, invite_expires_at FROM clubs WHERE id = ?').bind(club.id).first<{ invite_code: string; invite_expires_at: number }>();
  if (!row) throw gone();
  return json({ code: row.invite_code, expiresAt: row.invite_expires_at });
}

/** GET /api/clubs/link/:code → the club's name and size, for someone deciding whether to join. No account needed. */
export async function previewLink(ctx: Ctx): Promise<Response> {
  const row = await ctx.db
    .prepare("SELECT c.id, c.name, (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id AND m.status = 'joined') AS members FROM clubs c WHERE c.invite_code = ? AND c.invite_expires_at > ?")
    .bind(param(ctx, 0), ctx.now)
    .first<{ id: string; name: string; members: number }>();
  if (!row) throw deadLink();
  return json({ name: row.name, members: row.members, full: row.members >= CLUB_MEMBERS_MAX });
}

const membership = (ctx: Ctx, clubId: string, userId: string) =>
  ctx.db.prepare('SELECT status FROM club_members WHERE club_id = ? AND user_id = ?').bind(clubId, userId).first<{ status: string }>();

/** SQL: whether a club (`c`) has room for one more member. Part of the write, so two people can't take the last place. */
const HAS_ROOM = `(SELECT COUNT(*) FROM club_members x WHERE x.club_id = c.id AND x.status = 'joined') < ${CLUB_MEMBERS_MAX}`;

/** POST /api/clubs/link/:code/join { share } → you're in. Opening the link of a club you're already in changes nothing. */
export async function joinByLink(ctx: Ctx, userId: string): Promise<Response> {
  const share = shareFlag((await readJson(ctx.request)).share);
  const club = await ctx.db.prepare('SELECT id FROM clubs WHERE invite_code = ? AND invite_expires_at > ?').bind(param(ctx, 0), ctx.now).first<{ id: string }>();
  if (!club) throw deadLink();
  if ((await membership(ctx, club.id, userId))?.status === 'joined') return json({ id: club.id });
  await roomForAnotherClub(ctx, userId);
  await ctx.db
    .prepare(
      `INSERT INTO club_members (club_id, user_id, status, share, created_at, joined_at)
       SELECT c.id, ?2, 'joined', ?3, ?4, ?4 FROM clubs c WHERE c.invite_code = ?1 AND c.invite_expires_at > ?4 AND ${HAS_ROOM}
       ON CONFLICT(club_id, user_id) DO UPDATE SET status = 'joined', share = excluded.share, joined_at = excluded.joined_at WHERE club_members.status = 'invited'`,
    )
    .bind(param(ctx, 0), userId, share, ctx.now)
    .run();
  if ((await membership(ctx, club.id, userId))?.status !== 'joined') throw full();
  return json({ id: club.id }, 201);
}

/** POST /api/clubs/:id/members { userId } → invite one of your friends. They decide; inviting twice changes nothing. */
export async function inviteFriend(ctx: Ctx, userId: string): Promise<Response> {
  const club = await clubFor(ctx, userId);
  const friendId = str((await readJson(ctx.request)).userId, 'userId', 100);
  const friends = await ctx.db
    .prepare("SELECT 1 FROM friendships WHERE status = 'accepted' AND ((requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1))")
    .bind(userId, friendId)
    .first();
  if (!friends) throw notFound('You can only invite your friends this way. Send anyone else the link.');
  await hit(ctx.db, LIMITS.clubInvites, userId, ctx.now);
  const { meta } = await ctx.db
    .prepare(
      `INSERT INTO club_members (club_id, user_id, status, invited_by, created_at)
       SELECT ?1, ?2, 'invited', ?3, ?4 WHERE (SELECT COUNT(*) FROM club_members WHERE club_id = ?1) < ${CLUB_MEMBERS_MAX}
       ON CONFLICT(club_id, user_id) DO NOTHING`,
    )
    .bind(club.id, friendId, userId, ctx.now)
    .run();
  if (!(await membership(ctx, club.id, friendId))) throw full();
  if (meta.changes) notifyClubInvite(ctx, userId, friendId, club);
  return json({ ok: true }, 201);
}

/** POST /api/clubs/:id/join { share } → accept a friend's invitation. */
export async function joinByInvite(ctx: Ctx, userId: string): Promise<Response> {
  const clubId = param(ctx, 0);
  const share = shareFlag((await readJson(ctx.request)).share);
  const mine = await membership(ctx, clubId, userId);
  if (!mine) throw notFound('That invitation has gone.');
  if (mine.status === 'joined') return json({ id: clubId });
  await roomForAnotherClub(ctx, userId);
  const { meta } = await ctx.db
    .prepare(
      `UPDATE club_members SET status = 'joined', share = ?3, joined_at = ?4 WHERE club_id = ?1 AND user_id = ?2 AND status = 'invited'
       AND EXISTS (SELECT 1 FROM clubs c WHERE c.id = ?1 AND ${HAS_ROOM})`,
    )
    .bind(clubId, userId, share, ctx.now)
    .run();
  if (!meta.changes) throw full();
  return json({ id: clubId });
}

/**
 * Takes someone out of one club, or all of theirs. A club they run passes to whoever has been in it longest; with
 * nobody left in it, it's deleted, invitations and all.
 */
export function leaveStatements(ctx: Ctx, userId: string, clubId: string | null = null): Statement[] {
  const heir = `(SELECT m.user_id FROM club_members m WHERE m.club_id = clubs.id AND m.status = 'joined' AND m.user_id <> ?1 ORDER BY m.joined_at, m.user_id LIMIT 1)`;
  return [
    ctx.db.prepare(`UPDATE clubs SET owner_id = ${heir} WHERE owner_id = ?1 AND (?2 IS NULL OR id = ?2) AND ${heir} IS NOT NULL`).bind(userId, clubId),
    ctx.db.prepare('DELETE FROM clubs WHERE owner_id = ?1 AND (?2 IS NULL OR id = ?2)').bind(userId, clubId),
    ctx.db.prepare('DELETE FROM club_members WHERE user_id = ?1 AND (?2 IS NULL OR club_id = ?2)').bind(userId, clubId),
  ];
}

/**
 * DELETE /api/clubs/:id/members/:userId → leave or decline (your own id), take back an invitation you sent, or remove
 * someone (owner). Removing a member also stops the invite link, which they may still have.
 */
export async function removeMember(ctx: Ctx, userId: string): Promise<Response> {
  const clubId = param(ctx, 0);
  const who = param(ctx, 1);
  if (who === userId) {
    if (!(await membership(ctx, clubId, userId))) throw gone();
    await ctx.db.batch(leaveStatements(ctx, userId, clubId));
    return json({ ok: true });
  }
  const club = await clubFor(ctx, userId);
  if (club.owner_id === userId) {
    await ctx.db.batch([
      ctx.db.prepare("UPDATE clubs SET invite_code = NULL, invite_expires_at = NULL WHERE id = ?1 AND EXISTS (SELECT 1 FROM club_members WHERE club_id = ?1 AND user_id = ?2 AND status = 'joined')").bind(club.id, who),
      ctx.db.prepare('DELETE FROM club_members WHERE club_id = ? AND user_id = ?').bind(club.id, who),
    ]);
    return json({ ok: true });
  }
  const { meta } = await ctx.db.prepare("DELETE FROM club_members WHERE club_id = ? AND user_id = ? AND status = 'invited' AND invited_by = ?").bind(club.id, who, userId).run();
  if (!meta.changes) throw ownerOnly();
  return json({ ok: true });
}

/** POST /api/clubs/:id/books { book } → suggest a book. Only what the book is gets kept, not how you're reading it. */
export async function suggestBook(ctx: Ctx, userId: string): Promise<Response> {
  const club = await clubFor(ctx, userId);
  const checked = checkedBook((await readJson(ctx.request, 32_000)).book);
  const details = { ...bookDetails(checked), coverUrl: clubCover(checked.coverUrl) };
  await hit(ctx.db, LIMITS.clubBooks, userId, ctx.now);
  const id = randomToken(16);
  const key = duplicateKey(details);
  const { meta } = await ctx.db
    .prepare(
      `INSERT INTO club_books (id, club_id, data, match_key, suggested_by, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM club_books WHERE club_id = ?2) < ${CLUB_BOOKS_MAX}
       ON CONFLICT(club_id, match_key) DO NOTHING`,
    )
    .bind(id, club.id, JSON.stringify(details), key, userId, ctx.now)
    .run();
  if (meta.changes) return json({ id }, 201);
  const same = await ctx.db.prepare('SELECT state FROM club_books WHERE club_id = ? AND match_key = ?').bind(club.id, key).first<{ state: ClubBookState }>();
  if (!same) throw new ApiError(409, 'too_many_books', `A club can hold ${CLUB_BOOKS_MAX} books. Remove some first.`);
  const where = { suggested: 'That book has been suggested already.', current: 'That’s the book you’re reading now.', past: 'The club has read that one already.' }[same.state];
  throw new ApiError(409, 'already_there', where);
}

async function clubBook(ctx: Ctx, clubId: string, bookId: string): Promise<BookRow> {
  const row = await ctx.db.prepare('SELECT id, club_id, data, state, meet_on, suggested_by FROM club_books WHERE id = ? AND club_id = ?').bind(bookId, clubId).first<BookRow>();
  if (!row) throw notFound('That book is no longer in the club.');
  return row;
}

/** DELETE /api/clubs/:id/books/:book → take back a suggestion of yours, or remove any book (owner). */
export async function removeBook(ctx: Ctx, userId: string): Promise<Response> {
  const club = await clubFor(ctx, userId);
  const row = await clubBook(ctx, club.id, param(ctx, 1));
  if (club.owner_id !== userId && !(row.suggested_by === userId && row.state === 'suggested')) throw ownerOnly();
  await ctx.db.prepare('DELETE FROM club_books WHERE id = ?').bind(row.id).run();
  return json({ ok: true });
}

/**
 * POST /api/clubs/:id/current { bookId, meetOn, schedule? } → what the club reads now, and when it meets (owner): on a date, or
 * regularly. The book before
 * it joins the ones you've read together. The same book again changes when; `bookId: null` finishes it. The schedule is the
 * club's, so it carries on from book to book until it's changed (null clears it, leaving it out keeps it).
 */
export async function setCurrentBook(ctx: Ctx, userId: string): Promise<Response> {
  const club = await ownedClub(ctx, userId);
  const body = await readJson(ctx.request);
  const next = body.bookId == null ? null : (await clubBook(ctx, club.id, str(body.bookId, 'bookId', 100))).id;
  const meetOn = day(body.meetOn);
  const statements = [ctx.db.prepare("UPDATE club_books SET state = 'past' WHERE club_id = ? AND state = 'current' AND id IS NOT ?").bind(club.id, next)];
  if (next)
    statements.push(
      ctx.db.prepare("UPDATE club_books SET picked_at = CASE WHEN state = 'current' THEN picked_at ELSE ?2 END, state = 'current', meet_on = ?3 WHERE id = ?1").bind(next, ctx.now, meetOn),
    );
  if (body.schedule !== undefined) {
    const regular = readSchedule(body.schedule);
    if (body.schedule !== null && !regular) throw badRequest('That isn’t a schedule Bookie knows.');
    statements.push(ctx.db.prepare('UPDATE clubs SET schedule = ? WHERE id = ?').bind(regular && JSON.stringify(regular), club.id));
  }
  await ctx.db.batch(statements);
  return json({ ok: true });
}

/**
 * A word to narrow members' books down by in SQL before comparing titles properly (duplicateKey): the title's longest
 * plain one. SQLite can't strip accents, so words with any are passed over; null when that leaves none.
 */
export function titleWord(title: string): string | null {
  const plain = title.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => /^[a-z0-9]+$/.test(w));
  return plain.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** GET /api/clubs/:id/books/:book/progress → where each member stands with a book, by the copy on their own shelf. */
export async function clubProgress(ctx: Ctx, userId: string): Promise<Response> {
  const club = await clubFor(ctx, userId);
  const { book } = toBook(await clubBook(ctx, club.id, param(ctx, 1)));
  const { results: members } = await ctx.db
    .prepare("SELECT user_id, share FROM club_members WHERE club_id = ? AND status = 'joined' ORDER BY joined_at, user_id")
    .bind(club.id)
    .all<{ user_id: string; share: number }>();
  // Members have different editions, so it's the same ISBN or the same title and first author.
  const { results: copies } = await ctx.db
    .prepare(
      `SELECT b.user_id, json_extract(b.data, '$.status') AS status, json_extract(b.data, '$.rating') AS rating,
         json_extract(b.data, '$.isbn13') AS isbn13, json_extract(b.data, '$.title') AS title, json_extract(b.data, '$.authors') AS authors
       FROM club_members m JOIN books b ON b.user_id = m.user_id
       WHERE m.club_id = ?1 AND m.status = 'joined' AND m.share = 1 AND b.deleted_at IS NULL
         AND (json_extract(b.data, '$.isbn13') = ?2 OR ?3 IS NULL OR instr(lower(json_extract(b.data, '$.title')), ?3) > 0)`,
    )
    .bind(club.id, book.isbn13, titleWord(book.title))
    .all<{ user_id: string; status: ReadStatus; rating: number | null; isbn13: string | null; title: string; authors: string | null }>();
  const key = duplicateKey(book);
  const same = copies.filter((c) => (book.isbn13 != null && c.isbn13 === book.isbn13) || duplicateKey({ title: c.title, authors: JSON.parse(c.authors ?? '[]') }) === key);
  const progress: MemberProgress[] = members.map((m) =>
    m.share ? { userId: m.user_id, ...progressOf(same.filter((c) => c.user_id === m.user_id)) } : { userId: m.user_id, state: 'private', rating: null },
  );
  return json({ progress });
}
