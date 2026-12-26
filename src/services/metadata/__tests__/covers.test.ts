import { distinctCoverIds, findCoverOptions, rankEditions, type Edition } from '../covers';
import { largeCoverUrl } from '../openLibrary';

const json = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);

describe('cover options', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps distinct real cover ids, in order', () => {
    expect(distinctCoverIds([5, -1, 5, null, 0, 7, 8])).toEqual([5, 7, 8]);
  });

  it('collects covers from every edition of a known work', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      expect(String(url)).toBe('https://openlibrary.org/works/OL1W/editions.json?limit=100');
      return json({ entries: [{ covers: [11, -1] }, {}, { covers: [12, 11] }] });
    });
    expect(await findCoverOptions({ workKey: '/works/OL1W', title: 'Dune' })).toEqual([
      'https://covers.openlibrary.org/b/id/11-M.jpg',
      'https://covers.openlibrary.org/b/id/12-M.jpg',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('finds the work from the ISBN first, and puts that edition’s cover first, then the main one', async () => {
    const urls: string[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      urls.push(String(url));
      return String(url).includes('search.json') ? json({ docs: [{ key: '/works/OL2W', cover_i: 3 }] }) : json({ entries: [{ covers: [4] }, { covers: [5], isbn_13: ['9780441013593'] }] });
    });
    const covers = await findCoverOptions({ isbn: '9780441013593', title: 'Dune', author: 'Frank Herbert' });
    expect(urls[0]).toContain('q=isbn:9780441013593');
    expect(covers).toEqual([5, 3, 4].map((id) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`));
  });

  it('gives up quietly when offline or given an odd work key', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await findCoverOptions({ title: 'Dune' })).toEqual([]);
    expect(await findCoverOptions({ workKey: '../../evil', title: 'Dune' })).toEqual([]);
  });
});

describe('rankEditions', () => {
  const edition = (title: string, lang: string | null, date?: string, more: Partial<Edition> = {}): Edition => ({
    title,
    languages: lang ? [{ key: `/languages/${lang}` }] : undefined,
    publish_date: date,
    ...more,
  });
  const names = (list: Edition[]) => list.map((e) => `${e.title} ${e.languages?.[0].key.slice(-3) ?? '-'} ${e.publish_date ?? '-'}`);

  it('puts the book’s language first, newest first, and translations last', () => {
    const list = [
      edition('Der Astronaut', 'ger', '18.02.2026'),
      edition('Project Hail Mary [Paperback]', null, '2022'),
      edition('Proyecto Hail Mary', null, '2024'),
      edition('Project Hail Mary', 'eng', '2021'),
      edition('Project Hail Mary', 'eng'),
      edition('Project Hail Mary', 'eng', 'Dec 4, 2025'),
    ];
    expect(names(rankEditions(list, { title: 'Project Hail Mary' }))).toEqual([
      'Project Hail Mary eng Dec 4, 2025',
      'Project Hail Mary eng 2021',
      'Project Hail Mary eng -',
      'Project Hail Mary [Paperback] - 2022',
      'Der Astronaut ger 18.02.2026',
      'Proyecto Hail Mary - 2024',
    ]);
  });

  it('puts the edition with the book’s ISBN first, and goes by its language', () => {
    const list = [
      edition('Dune', 'eng', '2020'),
      edition('Dune', 'eng', '2019'),
      edition('Dune', 'swe', '2021'),
      edition('Dune', 'swe', '1999', { isbn_10: ['0441013597'] }),
    ];
    expect(names(rankEditions(list, { title: 'Dune', isbn: '9780441013593' }))).toEqual(['Dune swe 1999', 'Dune swe 2021', 'Dune eng 2020', 'Dune eng 2019']);
  });

  it('puts audiobooks after books in the same language', () => {
    const list = [edition('Dune', 'eng', '2024', { physical_format: 'Audio CD' }), edition('Dune', 'eng', '2001'), edition('Duna', 'spa', '2025')];
    expect(names(rankEditions(list, { title: 'Dune' }))).toEqual(['Dune eng 2001', 'Dune eng 2024', 'Duna spa 2025']);
  });
});

describe('largeCoverUrl', () => {
  it('asks Open Library for the large size of a medium cover', () => {
    expect(largeCoverUrl('https://covers.openlibrary.org/b/id/123-M.jpg')).toBe('https://covers.openlibrary.org/b/id/123-L.jpg');
    expect(largeCoverUrl('https://covers.openlibrary.org/b/isbn/9780441013593-M.jpg')).toBe(
      'https://covers.openlibrary.org/b/isbn/9780441013593-L.jpg',
    );
  });

  it('leaves other covers alone', () => {
    expect(largeCoverUrl('https://books.google.com/books/content?id=x&img=1')).toBe('https://books.google.com/books/content?id=x&img=1');
    expect(largeCoverUrl('data:image/jpeg;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA');
    expect(largeCoverUrl(null)).toBeNull();
  });
});
