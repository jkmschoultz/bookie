import Storage from 'expo-sqlite/kv-store';

import { draftFromSearchDoc, enrichDraft, searchOpenLibrary, type OLSearchDoc } from '@/services/metadata/lookup';
import { openLibraryWorks, trendingOpenLibrary } from '@/services/metadata/openLibrary';
import { findBooks } from '@/services/metadata/search';
import { numberOnes, yearsBest } from '@/services/metadata/wikipedia';
import { fromFriend } from '@/library/fromFriend';
import { duplicateKey } from '@/library/duplicates';
import type { Book, NewBook } from '@/types';

/**
 * Shelves of reading ideas: the first bookcases in the Friends hallway. Their books come from Open Library (which books are
 * bestsellers, from Wikipedia), asked for straight from the device like a book search, and are kept on it for a day.
 */
export type IdeaShelfId = 'trending' | 'bestsellers' | 'new';

export interface IdeaShelfInfo {
  id: IdeaShelfId;
  title: string;
  /** Short enough for the bookcase's sign. */
  sign: string;
  /** A character for the sign, or a flame, which is an image. */
  icon: '★' | '✦' | 'flame';
  color: string;
  /** What's on it, in a line. */
  about: string;
  fetch: (year: number) => Promise<Found>;
}

interface Found {
  docs: OLSearchDoc[];
  /** False when something was missing or second best, so it's worth asking again soon. */
  complete: boolean;
}

/** Books asked for, and shown at most (SHOW): some have no cover or author. */
const ASK = 60;
/** With fewer number ones than this, something went wrong: there's a year or more of them. */
const FEWEST = 20;
/** The books most people have on their Open Library reading lists. */
const mostWanted = (query: string) => searchOpenLibrary(query, undefined, { sort: 'readinglog', limit: ASK });

/**
 * The ten best-selling books of each of the last two years, then the New York Times number ones of this year and last,
 * latest first. The Times has closed its own feed, so the lists are Wikipedia's. If too few come of that (the page
 * changed shape, say), it's the books Open Library has marked as bestsellers, mostly older ones.
 */
async function bestsellers(year: number): Promise<Found> {
  // The number ones are most of the shelf, so it can do without the others for now.
  const [best, ...lists] = await Promise.all([yearsBest(year).catch(() => null), numberOnes(year), numberOnes(year - 1)]);
  // A book can be on several lists; findBooks gives it once.
  const found = await findBooks([...(best ?? []), ...lists.flat()].slice(0, ASK));
  if (found.length >= FEWEST) return { docs: found, complete: best != null };
  return { docs: await mostWanted(`subject:"New York Times bestseller" first_publish_year:[${year - 2} TO ${year}] language:eng`), complete: false };
}

export const IDEA_SHELVES: IdeaShelfInfo[] = [
  {
    id: 'trending',
    title: 'Trending',
    sign: 'Trending',
    icon: 'flame',
    color: '#a5483a',
    about: 'Trending this week',
    fetch: async () => {
      const week = await trendingOpenLibrary(ASK);
      // The weekly list has no genres or page counts, so they're asked for; without them the books still show.
      const full = await openLibraryWorks(week.map((d) => d.key)).catch(() => []);
      return full.length ? { docs: full, complete: true } : { docs: week, complete: false };
    },
  },
  {
    id: 'bestsellers',
    title: 'Bestsellers',
    sign: 'Bestsellers',
    icon: '★',
    color: '#9a7428',
    about: 'Yearly bestsellers',
    fetch: bestsellers,
  },
  {
    id: 'new',
    title: 'Recently published',
    sign: 'Just out',
    icon: '✦',
    color: '#3f6f78',
    about: 'New books from this and last year',
    fetch: async (year) => ({ docs: await mostWanted(`first_publish_year:[${year - 1} TO ${year}] language:eng`), complete: true }),
  },
];

export const ideaShelfInfo = (id: string) => IDEA_SHELVES.find((s) => s.id === id);

export interface IdeaShelf {
  books: Book[];
  /** Each book's Open Library work ("OL45804W"), in the same order as `books`: for opening one. */
  bookIds: string[];
}

const SHOW = 48;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const cacheKey = (id: IdeaShelfId) => `ideas.v3.${id}`;

const shelves = new Map<IdeaShelfId, { at: number; shelf: IdeaShelf }>();
const loading = new Map<IdeaShelfId, Promise<IdeaShelf>>();

/**
 * Search results as books the shelf components can draw. Ones without a cover or an author are left out: they're mostly
 * incomplete records. They're drawn as plain books on the shelf, not faded as "not owned". Pure, for testing.
 */
export function ideaShelf(id: IdeaShelfId, docs: OLSearchDoc[]): IdeaShelf {
  const seen = new Set<string>();
  const first = -10_000 - 1000 * IDEA_SHELVES.findIndex((s) => s.id === id);
  const kept = docs
    .filter((d) => d.title && d.author_name?.length && (d.cover_i ?? 0) > 0 && /^\/works\/OL\d+W$/.test(d.key))
    .map((d) => ({ bookId: d.key.slice('/works/'.length), draft: draftFromSearchDoc(d) }))
    .filter(({ draft }) => !seen.has(duplicateKey(draft)) && seen.add(duplicateKey(draft)))
    .slice(0, SHOW);
  return {
    // Ids are only for drawing: negative, and apart from friends' books and other idea shelves.
    books: kept.map(({ draft }, i) => ({ ...fromFriend({ ...draft } as Book, 'owned'), dateAdded: '', source: 'openlibrary', id: first - i })),
    bookIds: kept.map((k) => k.bookId),
  };
}

async function readCache(id: IdeaShelfId) {
  try {
    const saved = JSON.parse((await Storage.getItem(cacheKey(id))) ?? 'null') as { at: number; shelf: IdeaShelf } | null;
    if (saved?.shelf?.books?.length) shelves.set(id, saved);
  } catch {
    // Nothing kept, or not readable: it's fetched again.
  }
}

async function load(id: IdeaShelfId): Promise<IdeaShelf> {
  if (!shelves.has(id)) await readCache(id);
  const kept = shelves.get(id);
  if (kept && Date.now() - kept.at < DAY) return kept.shelf;
  try {
    const { docs, complete } = await ideaShelfInfo(id)!.fetch(new Date().getFullYear());
    const shelf = ideaShelf(id, docs);
    if (!shelf.books.length) throw new Error('No books came back.');
    // An incomplete one is kept for an hour rather than a day.
    const entry = { at: complete ? Date.now() : Date.now() - DAY + HOUR, shelf };
    shelves.set(id, entry);
    Storage.setItem(cacheKey(id), JSON.stringify(entry)).catch(() => {});
    return shelf;
  } catch {
    // Offline, or Open Library is having a bad day: yesterday's ideas are still good ones.
    if (kept) return kept.shelf;
    throw new Error('Couldn’t load these books. Check your connection and try again.');
  }
}

/** The books on a shelf of ideas: today's if they're here already, else fetched. Only one fetch per shelf at a time. */
export function getIdeaShelf(id: IdeaShelfId): Promise<IdeaShelf> {
  let going = loading.get(id);
  if (!going) {
    going = load(id).finally(() => loading.delete(id));
    loading.set(id, going);
  }
  return going;
}

export const cachedIdeaShelf = (id: string) => shelves.get(id as IdeaShelfId)?.shelf;
export const ideaBookId = (shelf: IdeaShelf, book: Book) => shelf.bookIds[shelf.books.indexOf(book)];
export const ideaBook = (shelf: IdeaShelf, bookId: string): Book | undefined => shelf.books[shelf.bookIds.indexOf(bookId)];

/** An idea as a new book of your own, with what else can be found out about it (its height, more genres). */
export async function fromIdea(book: Book, status: 'owned' | 'want'): Promise<NewBook> {
  const mine = fromFriend(book, status);
  return { ...mine, ...(await enrichDraft({ ...mine, source: 'openlibrary' }).catch(() => ({ source: 'openlibrary' as const }))) };
}
