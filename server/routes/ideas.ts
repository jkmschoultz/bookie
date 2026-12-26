import { IDEA_IDS, type IdeaId } from '../../shared/ideas';
import { param, type Ctx } from '../context';
import { badRequest, json, notFound, readJson } from '../http';
import { clientIp, hit, LIMITS } from '../rateLimit';

/**
 * POST /api/ideas/:id/like { like } → counts someone who'd like an idea from "What's to come", or takes it back. No
 * account needed, and only a number is kept: each device remembers what it liked, and the limit per address is what
 * stops one person counting many times. So it's a rough guide to what to build next, not a vote.
 */
export async function likeIdea(ctx: Ctx): Promise<Response> {
  const idea = param(ctx, 0);
  if (!IDEA_IDS.includes(idea as IdeaId)) throw notFound('That idea has gone.');
  const like = (await readJson(ctx.request)).like;
  if (typeof like !== 'boolean') throw badRequest('like must be true or false.');
  await hit(ctx.db, LIMITS.ideaLikes, clientIp(ctx.request), ctx.now);
  await (like
    ? ctx.db.prepare('INSERT INTO idea_likes (idea, likes) VALUES (?, 1) ON CONFLICT(idea) DO UPDATE SET likes = likes + 1').bind(idea)
    : ctx.db.prepare('UPDATE idea_likes SET likes = MAX(likes - 1, 0) WHERE idea = ?').bind(idea)
  ).run();
  return json({ ok: true });
}
