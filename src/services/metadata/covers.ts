import { searchWords } from '@/shelf/textMatch';

import { cleanIsbn, isbn10to13, parseYear } from './normalize';
import { coverUrl } from './openLibrary';
import { Recent } from './recent';

const BASE = 'https://openlibrary.org';

export interface Edition {
  title?: string;
  covers?: (number | null)[];
  languages?: { key: string }[];
  publish_date?: string;
  physical_format?: string;
  isbn_10?: string[];
  isbn_13?: string[];
}

/** Distinct cover ids, in order, with the ones Open Library uses for "no cover" (-1 and 0) left out. */
export function distinctCoverIds(ids: (number | null | undefined)[]): number[] {
  return [...new Set(ids.filter((id): id is number => !!id && id > 0))];
}

const isbn13Of = (raw: string | null | undefined) => {
  const isbn = cleanIsbn(raw);
  return isbn?.length === 10 ? isbn10to13(isbn) : isbn;
};

/** The language most of these editions are in, if any say. */
function commonLanguage(editions: Edition[]): string | undefined {
  const count = new Map<string, number>();
  for (const { languages } of editions) for (const { key } of languages ?? []) count.set(key, (count.get(key) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * A book's editions, the ones whose cover you'd most likely want first: the edition with this ISBN, then ones in the
 * same language, then ones that don't say their language but have the same title, then the rest (translations). Within
 * each, audiobooks come last (their covers are square) and newer ones before older. The book's language is its
 * edition's, or else the one most editions with its title are in.
 */
export function rankEditions(editions: Edition[], book: { isbn?: string | null; title: string }): Edition[] {
  const isbn = isbn13Of(book.isbn);
  const isIt = (e: Edition) => !!isbn && [...(e.isbn_13 ?? []), ...(e.isbn_10 ?? [])].some((i) => isbn13Of(i) === isbn);
  const title = searchWords(book.title).join(' ');
  // "Piranesi [Paperback]" is the same title too.
  const sameTitle = (e: Edition) => !!title && `${searchWords(e.title ?? '').join(' ')} `.startsWith(`${title} `);
  const language = commonLanguage(editions.filter(isIt)) ?? commonLanguage(editions.filter(sameTitle));
  const group = (e: Edition) => {
    if (isIt(e)) return 0;
    if (e.languages?.length) return e.languages.some((l) => l.key === language) ? 1 : 3;
    return sameTitle(e) ? 2 : 3;
  };
  const ranked = editions.map((edition) => ({
    edition,
    group: group(edition),
    audio: Number(/audio|\bcd\b|mp3|cassette/i.test(edition.physical_format ?? '')),
    year: parseYear(edition.publish_date) ?? 0,
  }));
  return ranked.sort((a, b) => a.group - b.group || a.audio - b.audio || b.year - a.year).map((r) => r.edition);
}

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  return res.ok ? ((await res.json()) as T) : null;
}

interface CoverSubject {
  workKey?: string | null;
  /** Of the copy at hand. Leave it out for a search result, which has the ISBN of any one of its editions. */
  isbn?: string | null;
  title: string;
  author?: string | null;
}

/** Recent answers, and ones still on their way, so asking ahead of time and asking again share one request. */
const recent = new Recent<Promise<string[]>>(40);

/**
 * Cover images Open Library has for a book: its own edition's, the work's main one, then other editions' (paperbacks,
 * reissues, translations; see rankEditions). Finds the work from its key when known (a search result), else from the ISBN or title and author.
 * Resolves to [] when nothing turns up or the network fails.
 */
export function findCoverOptions(book: CoverSubject): Promise<string[]> {
  const key = book.workKey || book.isbn || `${book.title}|${book.author ?? ''}`;
  const known = recent.get(key);
  if (known) return known;
  const asked = lookUpCovers(book);
  recent.set(key, asked);
  // Nothing found may only mean the network failed, so that's asked again.
  asked.then((urls) => !urls.length && recent.delete(key));
  return asked;
}

async function lookUpCovers(book: CoverSubject): Promise<string[]> {
  try {
    let workKey = book.workKey ?? null;
    let workCover: number | undefined;
    if (!workKey) {
      const query = book.isbn
        ? `q=isbn:${encodeURIComponent(book.isbn)}`
        : `title=${encodeURIComponent(book.title)}${book.author ? `&author=${encodeURIComponent(book.author)}` : ''}`;
      if (!book.isbn && !book.title.trim()) return [];
      const found = await getJson<{ docs: { key: string; cover_i?: number }[] }>(`${BASE}/search.json?${query}&fields=key,cover_i&limit=1`);
      workKey = found?.docs?.[0]?.key ?? null;
      workCover = found?.docs?.[0]?.cover_i;
    }
    if (!workKey || !/^\/works\/OL\d+W$/.test(workKey)) return [];
    const editions = await getJson<{ entries?: Edition[] }>(`${BASE}${workKey}/editions.json?limit=100`);
    // The work's main cover, when that was looked up, comes after the best edition's (the very one with the ISBN).
    const [best, ...others] = rankEditions(editions?.entries ?? [], book).map((e) => e.covers ?? []);
    const ids = distinctCoverIds([...(best ?? []), workCover, ...others.flat()]);
    return ids.map((id) => coverUrl(id)).filter((u): u is string => !!u);
  } catch {
    return [];
  }
}
