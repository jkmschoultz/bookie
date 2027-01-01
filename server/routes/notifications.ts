import { isNotificationKind, type NotificationKind, type NotificationSettings, type PushMessage } from '../../shared/notifications';
import type { Ctx } from '../context';
import { sha256 } from '../crypto';
import { badRequest, json, readJson, str } from '../http';
import { hasBytes, isPushEndpoint, sendPush, vapidKeys, type Subscription } from '../webPush';
import { ACTIVITY_MANY_JOIN_MS, type ActivityKind } from './activity';

/**
 * Notifications on people's devices: friend requests, club invitations, and books friends add, start or finish. A device
 * turns them on for itself; which kinds is chosen per person. They go out after the request that caused them has been
 * answered, and one that can't be sent is dropped: the app shows the same news when it's opened.
 */

/** Cloudflare allows 50 outgoing requests per API request on its free plan. The most recently opened devices go first. */
export const MAX_SENDS = 40;

const offList = (stored: string | null | undefined): NotificationKind[] => (stored ? (JSON.parse(stored) as unknown[]).filter(isNotificationKind) : []);

async function settings(ctx: Ctx, userId: string): Promise<NotificationSettings> {
  const row = await ctx.db.prepare('SELECT notify_off FROM users WHERE id = ?').bind(userId).first<{ notify_off: string | null }>();
  return { publicKey: vapidKeys(ctx.env.VAPID_KEYS)?.publicKey ?? null, off: offList(row?.notify_off) };
}

/** GET /api/notifications → NotificationSettings */
export async function getNotifications(ctx: Ctx, userId: string): Promise<Response> {
  return json(await settings(ctx, userId));
}

/** PATCH /api/notifications { kind, on } → turns one kind on or off, for all your devices. */
export async function updateNotifications(ctx: Ctx, userId: string): Promise<Response> {
  const { kind, on } = await readJson(ctx.request);
  if (!isNotificationKind(kind)) throw badRequest('That isn’t a kind of notification Bookie has.');
  if (typeof on !== 'boolean') throw badRequest('on must be true or false.');
  // In one statement, so two switches flipped quickly don't undo each other.
  await ctx.db
    .prepare(
      `UPDATE users SET notify_off = (SELECT json_group_array(value) FROM
         (SELECT value FROM json_each(COALESCE(users.notify_off, '[]')) WHERE value <> ?2 UNION SELECT ?2 WHERE ?3)) WHERE id = ?1`,
    )
    .bind(userId, kind, on ? 0 : 1)
    .run();
  return json(await settings(ctx, userId));
}

/** POST /api/notifications/device { endpoint, p256dh, auth } → sends them to this device from now on. */
export async function addDevice(ctx: Ctx, userId: string, sessionId: string): Promise<Response> {
  const body = await readJson(ctx.request);
  const endpoint = str(body.endpoint, 'endpoint', 2000);
  const p256dh = str(body.p256dh, 'p256dh', 100);
  const secret = str(body.auth, 'auth', 100);
  if (!isPushEndpoint(endpoint)) throw badRequest('Bookie can’t send notifications to this browser.', 'unknown_push_service');
  if (!hasBytes(p256dh, 65) || !hasBytes(secret, 16)) throw badRequest('This browser’s notification keys aren’t valid.');
  await ctx.db.batch([
    // The same browser under an earlier session, whoever was signed in then.
    ctx.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? OR session_id = ?').bind(endpoint, sessionId),
    ctx.db
      .prepare('INSERT INTO push_subscriptions (session_id, user_id, endpoint, p256dh, auth, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(sessionId, userId, endpoint, p256dh, secret, ctx.now),
  ]);
  return json({ ok: true }, 201);
}

/** DELETE /api/notifications/device → stops them on this device. */
export async function removeDevice(ctx: Ctx, _userId: string, sessionId: string): Promise<Response> {
  await ctx.db.prepare('DELETE FROM push_subscriptions WHERE session_id = ?').bind(sessionId).run();
  return json({ ok: true });
}

interface Outgoing {
  to: string[];
  kind: NotificationKind;
  message: PushMessage;
}

/** Does this once the answer has gone out. Whatever goes wrong here never reaches the person whose request it was. */
function later(ctx: Ctx, work: () => Promise<void>): void {
  if (!vapidKeys(ctx.env.VAPID_KEYS)) return;
  ctx.waitUntil(work().catch((e) => console.error(`Notifications failed: ${e instanceof Error ? e.message : String(e)}`)));
}

async function send(ctx: Ctx, outgoing: Outgoing[]): Promise<void> {
  const keys = vapidKeys(ctx.env.VAPID_KEYS)!;
  const sends: { device: Subscription; message: PushMessage; topic: string }[] = [];
  for (const { to, kind, message } of outgoing) {
    if (!to.length || sends.length >= MAX_SENDS) continue;
    const { results } = await ctx.db
      .prepare(
        `SELECT p.endpoint, p.p256dh, p.auth FROM push_subscriptions p
         JOIN sessions s ON s.id = p.session_id AND s.expires_at > ?1 JOIN users u ON u.id = p.user_id
         WHERE p.user_id IN (SELECT value FROM json_each(?2))
           AND NOT EXISTS (SELECT 1 FROM json_each(COALESCE(u.notify_off, '[]')) WHERE value = ?3)
         ORDER BY p.updated_at DESC LIMIT ?4`,
      )
      .bind(ctx.now, JSON.stringify(to), kind, MAX_SENDS - sends.length)
      .all<Subscription>();
    const topic = (await sha256(message.tag)).slice(0, 32);
    sends.push(...results.map((device) => ({ device, message, topic })));
  }
  const gone: string[] = [];
  await Promise.all(
    sends.map(async ({ device, message, topic }) => {
      const service = new URL(device.endpoint).hostname;
      try {
        const status = await sendPush(keys, device, JSON.stringify(message), topic, ctx.now);
        if (status === 404 || status === 410) gone.push(device.endpoint);
        else if (status >= 300) console.error(`${service} refused a notification: ${status}`);
      } catch (e) {
        console.error(`${service} couldn’t be sent a notification: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
  );
  if (gone.length) await ctx.db.prepare('DELETE FROM push_subscriptions WHERE endpoint IN (SELECT value FROM json_each(?))').bind(JSON.stringify(gone)).run();
}

async function nameOf(ctx: Ctx, userId: string): Promise<string> {
  const row = await ctx.db.prepare('SELECT COALESCE(display_name, username) AS name FROM users WHERE id = ?').bind(userId).first<{ name: string }>();
  return row?.name ?? 'Someone';
}

/** Someone asked to be friends. */
export function notifyRequest(ctx: Ctx, from: string, to: string): void {
  later(ctx, async () => {
    const message = { title: 'Friend request', body: `${await nameOf(ctx, from)} wants to be friends.`, url: '/friends', tag: `request:${from}` };
    await send(ctx, [{ to: [to], kind: 'requests', message }]);
  });
}

/** `from` accepted the request `to` had sent. */
export function notifyAccepted(ctx: Ctx, from: string, to: string): void {
  later(ctx, async () => {
    const message = { title: 'You’re friends now', body: `${await nameOf(ctx, from)} accepted your friend request.`, url: `/friends/${from}`, tag: `request:${from}` };
    await send(ctx, [{ to: [to], kind: 'requests', message }]);
  });
}

export function notifyClubInvite(ctx: Ctx, from: string, to: string, club: { id: string; name: string }): void {
  later(ctx, async () => {
    const message = { title: 'Book club invitation', body: `${await nameOf(ctx, from)} invites you to ${club.name}.`, url: '/friends', tag: `club:${club.id}` };
    await send(ctx, [{ to: [to], kind: 'clubs', message }]);
  });
}

interface NewsRow {
  book_id: string | null;
  kind: ActivityKind;
  title: string | null;
  count: number;
  created_at: number;
}

const DONE = { started: 'started reading', finished: 'finished', added: 'added' } as const;

/**
 * What to tell friends about the news one sync brought: one notification per kind, however many books. A big import
 * arrives over several syncs, so only the first of them is told, without a number that would soon be wrong.
 */
export function newsMessages(who: { id: string; name: string }, rows: NewsRow[], now: number, addedNow: number): { kind: NotificationKind; message: PushMessage }[] {
  const url = `/friends/${who.id}`;
  const fresh = rows.filter((r) => r.created_at === now);
  const many = rows.find((r) => r.kind === 'added_many');
  const out: { kind: NotificationKind; message: PushMessage }[] = [];
  if (many && many.created_at === now && many.count === addedNow)
    out.push({ kind: 'added', message: { title: `${who.name} added lots of books`, body: 'See what’s new on their shelf.', url, tag: `added:${who.id}` } });
  for (const kind of ['started', 'finished', 'added'] as const) {
    if (kind === 'added' && many) continue;
    const books = fresh.filter((r) => r.kind === kind);
    if (!books.length) continue;
    const title = `${who.name} ${DONE[kind]} ${books.length === 1 ? 'a book' : `${books.length} books`}`;
    // Books added one after another share a notification, so filling a shelf doesn't buzz every time.
    const tag = kind === 'added' ? `added:${who.id}` : `${kind}:${who.id}:${books[0].book_id}`;
    out.push({ kind, message: { title, body: books.map((b) => b.title).join(', ').slice(0, 300), url, tag } });
  }
  return out;
}

/** Tells friends the news a sync has just recorded (activityStatements). `addedNow`: how many books it added. */
export function notifyNews(ctx: Ctx, userId: string, addedNow: number): void {
  later(ctx, async () => {
    const { results: rows } = await ctx.db
      .prepare('SELECT book_id, kind, title, count, created_at FROM friend_activity WHERE user_id = ? AND (created_at = ? OR (kind = \'added_many\' AND created_at > ?)) ORDER BY id')
      .bind(userId, ctx.now, ctx.now - ACTIVITY_MANY_JOIN_MS)
      .all<NewsRow>();
    if (!rows.length) return;
    const { results: friends } = await ctx.db
      .prepare("SELECT CASE WHEN requester_id = ?1 THEN addressee_id ELSE requester_id END AS id FROM friendships WHERE status = 'accepted' AND (requester_id = ?1 OR addressee_id = ?1)")
      .bind(userId)
      .all<{ id: string }>();
    if (!friends.length) return;
    const to = friends.map((f) => f.id);
    const messages = newsMessages({ id: userId, name: await nameOf(ctx, userId) }, rows, ctx.now, addedNow);
    await send(ctx, messages.map((m) => ({ to, ...m })));
  });
}
