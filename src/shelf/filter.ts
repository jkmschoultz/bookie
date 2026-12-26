import type { Book, ReadStatus } from '@/types';

import { matchText } from './textMatch';

export interface BookFilter {
  /** Empty = any status. */
  statuses: ReadStatus[];
  /** true = only books on your shelf, false = only books you don't own, null = both. */
  owned: boolean | null;
  /** Words from the title, series or author, in any order, or an ISBN. Empty = any book. */
  search?: string;
}

export const NO_FILTER = { statuses: [], owned: null, search: '' } satisfies BookFilter;

/** Whether a book is one you could mean by this search. Every word has to be found, give or take a typing error. */
export function matchesSearch(book: Book, search: string): boolean {
  if (!search.trim()) return true;
  const isbn = search.replace(/[\s-]/g, '');
  if (/^\d{9,12}[\dxX]$/.test(isbn)) return book.isbn13 === isbn || book.isbn10 === isbn.toUpperCase();
  return matchText(search, [book.title, book.subtitle, book.series, ...book.authors].filter(Boolean).join(' ')).matched === 1;
}

export function filterBooks(books: Book[], { statuses, owned, search = '' }: BookFilter): Book[] {
  return books.filter((b) => (!statuses.length || statuses.includes(b.status)) && (owned === null || b.owned === owned) && matchesSearch(b, search));
}
