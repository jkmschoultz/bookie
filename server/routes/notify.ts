import type { Ctx } from '../context';
import { randomToken, sha256 } from '../crypto';
import { badRequest, json, readJson, str } from '../http';
import { clientIp, hit, LIMITS } from '../rateLimit';

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/**
 * POST /api/notify { email, notify: true } → { token }: keeps an address to tell about new features.
 * POST /api/notify { email, notify: false, token } → takes out what that token put in, and nothing else.
 *
 * The answer is the same whether or not the address was there, so it can't be used to find out who signed up. Nothing
 * here proves an address belongs to whoever typed it: the first email has to ask, and have a way to unsubscribe.
 */
export async function notifyMe(ctx: Ctx): Promise<Response> {
  const body = await readJson(ctx.request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL.test(email)) throw badRequest('That doesn’t look like an email address.', 'invalid_email');
  if (typeof body.notify !== 'boolean') throw badRequest('notify must be true or false.');
  // Addresses from before there were tokens are removed without one.
  const given = body.notify || body.token == null ? null : str(body.token, 'token', 100);
  await hit(ctx.db, LIMITS.notify, clientIp(ctx.request), ctx.now);
  if (!body.notify) {
    await ctx.db.prepare('DELETE FROM notify_requests WHERE email = ? AND token_hash = ?').bind(email, given ? await sha256(given) : '').run();
    return json({ ok: true });
  }
  const token = randomToken(16);
  await ctx.db.prepare('INSERT INTO notify_requests (email, token_hash, created_at) VALUES (?, ?, ?)').bind(email, await sha256(token), ctx.now).run();
  return json({ ok: true, token });
}
