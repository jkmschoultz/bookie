import Storage from 'expo-sqlite/kv-store';

import { publicApi } from '@/account/api';
import { IDEA_IDS, type IdeaId } from '@shared/ideas';

/** The ideas liked on this device: kept only here, since the count on the server doesn't say whose they are. */
const KEY = 'ideas.liked';

export async function loadLikedIdeas(): Promise<IdeaId[]> {
  try {
    const saved: unknown = JSON.parse((await Storage.getItem(KEY)) ?? '[]');
    return Array.isArray(saved) ? IDEA_IDS.filter((id) => saved.includes(id)) : [];
  } catch {
    return [];
  }
}

/** Counts a like, or takes it back. Sends which idea it is and nothing else. Resolves to what's liked now. */
export async function likeIdea(id: IdeaId, like: boolean): Promise<IdeaId[]> {
  await publicApi('POST', `/api/ideas/${id}/like`, { like });
  const others = (await loadLikedIdeas()).filter((x) => x !== id);
  const now = like ? [...others, id] : others;
  await Storage.setItem(KEY, JSON.stringify(now));
  return now;
}
