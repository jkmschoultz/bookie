import type { OLSearchDoc } from '../metadata/openLibrary';
import { ideaBook, ideaBookId, ideaShelf, IDEA_SHELVES } from '../ideas';

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) } }));

const doc = (n: number, over: Partial<OLSearchDoc> = {}): OLSearchDoc => ({ key: `/works/OL${n}W`, title: `Book ${n}`, author_name: ['A. Writer'], cover_i: n, ...over });

describe('shelves of reading ideas', () => {
  it('leaves out incomplete records and a second copy of the same book', () => {
    const shelf = ideaShelf('trending', [doc(1), doc(2, { cover_i: undefined }), doc(3, { author_name: undefined }), doc(4, { title: 'Book 1' }), doc(5)]);
    expect(shelf.books.map((b) => b.title)).toEqual(['Book 1', 'Book 5']);
    expect(shelf.bookIds).toEqual(['OL1W', 'OL5W']);
  });

  it('opens a book by an id that lasts', () => {
    const shelf = ideaShelf('new', [doc(1), doc(5)]);
    expect(ideaBookId(shelf, shelf.books[1])).toBe('OL5W');
    expect(ideaBook(shelf, 'OL5W')?.title).toBe('Book 5');
    expect(ideaBook(shelf, 'OL9W')).toBeUndefined();
  });

  it('gives every shelf its own book ids', () => {
    const docs = Array.from({ length: 60 }, (_, i) => doc(i + 1));
    const ids = IDEA_SHELVES.flatMap((s) => ideaShelf(s.id, docs).books.map((b) => b.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.max(...ids)).toBeLessThan(-5000);
  });
});
