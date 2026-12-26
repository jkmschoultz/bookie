import { matchText, searchWords } from '@/shelf/textMatch';

import { cleanIsbn } from './normalize';
import { openLibraryWorks, searchOpenLibrary, type OLSearchDoc } from './openLibrary';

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

/** Books with every word typed, near enough, the most read first; with full details. */
async function searchForgiving(typed: string, signal?: AbortSignal): Promise<OLSearchDoc[]> {
  const query = forgivingQuery(typed);
  if (!query) return [];
  const wide = await searchOpenLibrary(query, signal, { sort: 'readinglog', limit: LOOK_THROUGH, fields: 'key,title,subtitle,author_name' });
  const near = wide.filter((d) => hasEveryWord(d, typed));
  return openLibraryWorks(near.slice(0, SHOW).map((d) => d.key), signal);
}

/**
 * Finds books by title, author, both together in any order, or ISBN. When what was typed finds little, it searches
 * again allowing for typing errors, and puts what that finds first: the best-known books, before oddly spelled editions.
 */
export async function searchBooks(typed: string, signal?: AbortSignal): Promise<OLSearchDoc[]> {
  const isbn = /^[\d\sxX-]+$/.test(typed) ? cleanIsbn(typed) : null;
  if (isbn) return searchOpenLibrary(`isbn:${isbn}`, signal);
  const query = plainQuery(typed);
  if (!query) return [];
  const found = await searchOpenLibrary(query, signal);
  if (found.filter((d) => hasEveryWord(d, query)).length >= ENOUGH) return found;
  // If the second search fails, what the first one found still stands.
  const near = await searchForgiving(query, signal).catch(() => []);
  const already = new Set(near.map((d) => d.key));
  return [...near, ...found.filter((d) => !already.has(d.key))];
}
