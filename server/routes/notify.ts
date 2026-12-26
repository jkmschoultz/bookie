import type { Ctx } from '../context';
import { badRequest, json, readJson } from '../http';
import { clientIp, hit, LIMITS } from '../rateLimit';

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/**
 * POST /api/notify { email, notify } → keeps an address to tell about new features, or removes it. The answer is the
 * same whether or not the address was there, so it can't be used to find out who signed up.
 */
export async function notifyMe(ctx: Ctx): Promise<Response> {
  const body = await readJson(ctx.request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL.test(email)) throw badRequest('That doesn’t look like an email address.', 'invalid_email');
  if (typeof body.notify !== 'boolean') throw badRequest('notify must be true or false.');
  await hit(ctx.db, LIMITS.notify, clientIp(ctx.request), ctx.now);
  await (body.notify
    ? ctx.db.prepare('INSERT INTO notify_emails (email, created_at) VALUES (?, ?) ON CONFLICT(email) DO NOTHING').bind(email, ctx.now)
    : ctx.db.prepare('DELETE FROM notify_emails WHERE email = ?').bind(email)
  ).run();
  return json({ ok: true });
}
