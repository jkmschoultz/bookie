import type { OLSearchDoc } from '../metadata/openLibrary';
import { findBooks } from '../metadata/search';
import { numberOnes, yearsBest } from '../metadata/wikipedia';
import { getIdeaShelf, ideaBook, ideaBookId, ideaShelf, IDEA_SHELVES } from '../ideas';

jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) } }));

jest.mock('../metadata/wikipedia');
jest.mock('../metadata/search');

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

  it('asks again within the hour when a list was missing, and otherwise after a day', async () => {
    const HOUR = 60 * 60 * 1000;
    jest.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z') });
    const later = (ms: number) => jest.setSystemTime(Date.now() + ms);
    const book = { title: 'Book', author: 'A. Writer' };
    jest.mocked(numberOnes).mockResolvedValue([book]);
    jest.mocked(findBooks).mockResolvedValue(Array.from({ length: 30 }, (_, i) => doc(i + 1)));
    const best = jest.mocked(yearsBest).mockRejectedValueOnce(new Error('429')).mockResolvedValue([book]);
    expect((await getIdeaShelf('bestsellers')).books).toHaveLength(30);
    later(0.9 * HOUR);
    await getIdeaShelf('bestsellers');
    expect(best).toHaveBeenCalledTimes(1);
    later(0.2 * HOUR);
    await getIdeaShelf('bestsellers');
    expect(best).toHaveBeenCalledTimes(2);
    later(23 * HOUR);
    await getIdeaShelf('bestsellers');
    expect(best).toHaveBeenCalledTimes(2);
    later(2 * HOUR);
    await getIdeaShelf('bestsellers');
    expect(best).toHaveBeenCalledTimes(3);
    jest.useRealTimers();
  });
});
