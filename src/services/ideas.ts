import Storage from 'expo-sqlite/kv-store';

import { draftFromSearchDoc, enrichDraft, searchOpenLibrary, type OLSearchDoc } from '@/services/metadata/lookup';
import { openLibraryWorks, trendingOpenLibrary } from '@/services/metadata/openLibrary';
import { fromFriend } from '@/library/fromFriend';
import { duplicateKey } from '@/library/duplicates';
import type { Book, NewBook } from '@/types';

/**
 * Shelves of reading ideas: the first bookcases in the Friends hallway. Their books come from Open Library, asked for
 * straight from the device like a book search, and are kept on it for a day.
 */
export type IdeaShelfId = 'trending' | 'bestsellers' | 'new';

export interface IdeaShelfInfo {
  id: IdeaShelfId;
  title: string;
  /** Short enough for the bookcase's sign. */
  sign: string;
  icon: string;
  color: string;
  /** What's on it, in a line. */
  about: string;
  fetch: (year: number) => Promise<OLSearchDoc[]>;
}

/** Books asked for, and shown at most (SHOW): some have no cover or author. */
const ASK = 60;
/** The books most people have on their Open Library reading lists. */
const mostWanted = (query: string) => searchOpenLibrary(query, undefined, { sort: 'readinglog', limit: ASK });

export const IDEA_SHELVES: IdeaShelfInfo[] = [
  {
    id: 'trending',
    title: 'Trending',
    sign: 'Trending',
    icon: '↗',
    color: '#a5483a',
    about: 'Trending this week',
    fetch: async () => {
      const week = await trendingOpenLibrary(ASK);
      // The weekly list has no genres or page counts, so they're asked for; without them the books still show.
      const full = await openLibraryWorks(week.map((d) => d.key)).catch(() => []);
      return full.length ? full : week;
    },
  },
  {
    id: 'bestsellers',
    title: 'Bestsellers',
    sign: 'Bestsellers',
    icon: '★',
    color: '#9a7428',
    about: 'New York Times bestsellers of the last few years',
    fetch: (year) => mostWanted(`subject:"New York Times bestseller" first_publish_year:[${year - 2} TO ${year}] language:eng`),
  },
  {
    id: 'new',
    title: 'Recently published',
    sign: 'Just out',
    icon: '✦',
    color: '#3f6f78',
    about: 'Popular books from this year and last',
    fetch: (year) => mostWanted(`first_publish_year:[${year - 1} TO ${year}] language:eng`),
  },
];

export const ideaShelfInfo = (id: string) => IDEA_SHELVES.find((s) => s.id === id);

export interface IdeaShelf {
  books: Book[];
  /** Each book's Open Library work ("OL45804W"), in the same order as `books`: for opening one. */
  bookIds: string[];
}

const SHOW = 48;
const DAY = 24 * 60 * 60 * 1000;
const cacheKey = (id: IdeaShelfId) => `ideas.v1.${id}`;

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
    const shelf = ideaShelf(id, await ideaShelfInfo(id)!.fetch(new Date().getFullYear()));
    if (!shelf.books.length) throw new Error('No books came back.');
    const entry = { at: Date.now(), shelf };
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
