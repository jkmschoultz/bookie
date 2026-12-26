import type { OLSearchDoc } from '../openLibrary';
import { forgivingQuery, plainQuery, searchBooks, findBooks } from '../search';

const doc = (n: number, title: string, author: string): OLSearchDoc => ({ key: `/works/OL${n}W`, title, author_name: [author] });
const piranesi = doc(1, 'Piranesi', 'Susanna Clarke');
const dune = doc(2, 'Dune', 'Frank Herbert');

/** Answers each search in turn, and collects what was asked. */
function answer(...results: (OLSearchDoc[] | Error)[]): string[] {
  const asked: string[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
    asked.push(new URL(String(url)).searchParams.get('q')!);
    const docs = results.shift() ?? [];
    return docs instanceof Error ? Promise.reject(docs) : Promise.resolve({ ok: true, json: () => Promise.resolve({ docs }) } as Response);
  });
  return asked;
}

describe('searching for books to add', () => {
  afterEach(() => jest.restoreAllMocks());

  it('leaves out characters the search would read as commands', () => {
    expect(plainQuery('Dune: Messiah (1969)')).toBe('Dune Messiah 1969');
    expect(plainQuery('-what? "quoted" catch-22')).toBe('what quoted catch-22');
  });

  it('allows errors in longer words only', () => {
    expect(forgivingQuery('the susana clark')).toBe('(title:the OR author_name:the) AND (title:sus* OR author_name:sus*) AND (title:cla* OR author_name:cla*)');
    expect(forgivingQuery('it 22')).toBeNull();
  });

  it('asks once when what was typed is found', async () => {
    const asked = answer([dune, doc(3, 'Dune Messiah', 'Frank Herbert'), doc(4, 'Children of Dune', 'Frank Herbert')]);
    expect(await searchBooks('dune herbert')).toHaveLength(3);
    expect(asked).toEqual(['dune herbert']);
  });

  it('searches again for a misspelled title and author, near misses first and each book once', async () => {
    const asked = answer([dune], [dune, piranesi]);
    expect(await searchBooks('pirnaesi susana clark')).toEqual([piranesi, dune]);
    expect(asked).toHaveLength(2);
  });

  it('keeps what it found when the second search fails, but reports the first failing', async () => {
    answer([dune], new Error('offline'));
    expect(await searchBooks('dune herbrt')).toEqual([dune]);
    // Half a search isn't remembered.
    const again = answer([dune], [dune]);
    await searchBooks('dune herbrt');
    expect(again).toHaveLength(2);
    answer(new Error('offline'));
    await expect(searchBooks('dune')).rejects.toThrow('offline');
  });

  it('looks an ISBN up as one', async () => {
    const asked = answer([dune]);
    await searchBooks('978-0-441-01359-3');
    expect(asked).toEqual(['isbn:9780441013593']);
  });

  it('answers a repeated search from memory, but asks again after finding nothing', async () => {
    const asked = answer([dune], [], [], []);
    await searchBooks('9780441013593');
    await searchBooks(' 9780441013593 ');
    expect(asked).toHaveLength(1);
    await searchBooks('9780441172719');
    await searchBooks('9780441172719');
    expect(asked).toHaveLength(3);
  });
});

describe('findBooks', () => {
  afterEach(() => jest.restoreAllMocks());

  it('finds the most read book with that title and author, in the order given', async () => {
    const doc = (n: number, title: string, author: string) => ({ key: `/works/OL${n}W`, title, author_name: [author] });
    const all = [doc(1, 'Summary of The Widow', 'John Grisham'), doc(2, 'The Widow', 'Fiona Barton'), doc(3, 'The Widow: A Novel', 'John Grisham'), doc(4, 'Stolen in Death', 'J.D. Robb'), doc(5, 'The Widow', 'John Grisham')];
    const asked: string[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      asked.push(new URL(String(url)).searchParams.get('q')!);
      return { ok: true, json: async () => ({ docs: all }) } as Response;
    });
    const found = await findBooks([{ title: 'Stolen in Death', author: 'J. D. Robb' }, { title: 'The Widow', author: 'John Grisham' }, { title: 'Not There', author: 'A. Nobody' }]);
    expect(found.map((d) => d.key)).toEqual(['/works/OL4W', '/works/OL3W']);
    expect(asked[1]).toBe('key:(/works/OL4W OR /works/OL3W)');
  });

  it('tells books in a series apart, with or without the series in the title', async () => {
    const doc = (n: number, title: string, subtitle?: string) => ({ key: `/works/OL${n}W`, title, subtitle, author_name: ['Dav Pilkey'] });
    const all = [doc(1, 'Dog Man'), doc(2, 'Dog Man', 'Fetch-22'), doc(3, 'Dog Man: Big Jim Begins'), doc(4, 'Big Jim Believes')];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({ docs: all }) }) as Response);
    const find = async (title: string) => (await findBooks([{ title, author: 'Dav Pilkey' }])).map((d) => d.key);
    expect(await find('Dog Man: Big Jim Begins')).toEqual(['/works/OL3W']);
    expect(await find('Dog Man: Big Jim Believes')).toEqual(['/works/OL4W']);
    expect(await find('Dog Man: Unleashed')).toEqual([]);
    expect(await find('Dog Man')).toEqual(['/works/OL1W']);
  });
});
