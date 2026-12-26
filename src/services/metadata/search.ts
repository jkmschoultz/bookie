import { matchText, searchWords } from '@/shelf/textMatch';

import { cleanIsbn } from './normalize';
import { LIST_FIELDS, searchOpenLibrary, type OLSearchDoc } from './openLibrary';
import { Recent } from './recent';

/** With at least this many books that have every word, near enough, there's no need to look further. */
const ENOUGH = 3;
/** Books looked through for misspelled words, and shown at most. */
const LOOK_THROUGH = 200;
const SHOW = 25;

/** What was typed, without the characters Open Library's search reads as commands ("Dune: Messiah" is a field called Dune). */
export const plainQuery = (typed: string) => typed.replace(/[^\p{L}\p{M}\p{N}'’.,&\s-]/gu, ' ').replace(/(^|\s)-+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * A wider search for misspelled words. Open Library has no spelling tolerance of its own, so this asks for titles and
 * authors with words that start the same ("dune herbrt" → dun…, her…); picking out the near misses is done here. Null
 * when every word is too short to loosen.
 */
export function forgivingQuery(typed: string): string | null {
  const words = searchWords(plainQuery(typed)).filter((w) => w.length > 1);
  const loose = (w: string) => w.length > 3 && !/^\d+$/.test(w);
  if (!words.some(loose)) return null;
  return words.map((w) => (loose(w) ? `${[...w].slice(0, 3).join('')}*` : w)).map((w) => `(title:${w} OR author_name:${w})`).join(' AND ');
}

const docText = (d: OLSearchDoc) => [d.title, d.subtitle, ...(d.author_name ?? [])].filter(Boolean).join(' ');

/** Whether every word typed is in the title or author, near enough. */
const hasEveryWord = (d: OLSearchDoc, typed: string) => matchText(typed, docText(d)).matched === 1;

/** Books with every word typed, near enough, the most read first. */
async function searchForgiving(typed: string, signal?: AbortSignal): Promise<OLSearchDoc[]> {
  const query = forgivingQuery(typed);
  if (!query) return [];
  const wide = await searchOpenLibrary(query, signal, { sort: 'readinglog', limit: LOOK_THROUGH, fields: LIST_FIELDS });
  return wide.filter((d) => hasEveryWord(d, typed)).slice(0, SHOW);
}

/**
 * Finds books by title, author, both together in any order, or ISBN. When what was typed finds little, it searches
 * again allowing for typing errors, and puts what that finds first: the best-known books, before oddly spelled editions.
 * Results have only what a list shows (LIST_FIELDS); see details for the rest. Recent searches are answered from memory.
 */
export async function searchBooks(typed: string, signal?: AbortSignal): Promise<OLSearchDoc[]> {
  const key = typed.trim().toLowerCase().replace(/\s+/g, ' ');
  const known = recent.get(key);
  if (known) return known;
  const { docs, complete } = await search(typed, signal);
  // Finding nothing may only mean Open Library was busy, so that's asked again.
  if (docs.length && complete) recent.set(key, docs);
  return docs;
}

const recent = new Recent<OLSearchDoc[]>(40);

/** `complete` is false when part of the search failed, so it's worth asking again. */
async function search(typed: string, signal?: AbortSignal): Promise<{ docs: OLSearchDoc[]; complete: boolean }> {
  const isbn = /^[\d\sxX-]+$/.test(typed) ? cleanIsbn(typed) : null;
  if (isbn) return { docs: await searchOpenLibrary(`isbn:${isbn}`, signal, { fields: LIST_FIELDS }), complete: true };
  const query = plainQuery(typed);
  if (!query) return { docs: [], complete: true };
  const found = await searchOpenLibrary(query, signal, { fields: LIST_FIELDS });
  if (found.filter((d) => hasEveryWord(d, query)).length >= ENOUGH) return { docs: found, complete: true };
  // If the second search fails, what the first one found still stands.
  const near = await searchForgiving(query, signal).catch(() => null);
  const already = new Set(near?.map((d) => d.key));
  return { docs: [...(near ?? []), ...found.filter((d) => !already.has(d.key))], complete: near != null };
}
