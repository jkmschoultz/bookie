import { AHEAD, fetchAhead, withDetails } from '../details';
import type { OLSearchDoc } from '../openLibrary';
import { Recent } from '../recent';

let n = 0;
const docs = (count: number): OLSearchDoc[] => Array.from({ length: count }, () => ({ key: `/works/OL${++n}W`, title: `Book ${n}` }));

/** Answers with full details for whichever works are asked for, unless aborted first. */
function answer(): string[][] {
  const asked: string[][] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
    const keys = new URL(String(url)).searchParams.get('q')!.match(/\/works\/OL\d+W/g)!;
    asked.push(keys);
    return new Promise((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      setTimeout(() => resolve({ ok: true, json: () => Promise.resolve({ docs: keys.map((key) => ({ key, title: 'Full', subject: ['Fantasy'] })) }) } as Response), 5);
    });
  });
  return asked;
}

describe('details of search results', () => {
  afterEach(() => jest.restoreAllMocks());

  it('gets the first few in one request, and never the same ones twice', async () => {
    const asked = answer();
    const results = docs(20);
    const { signal } = new AbortController();
    await fetchAhead(results, signal);
    await fetchAhead(results, signal);
    expect(asked).toEqual([results.slice(0, AHEAD).map((d) => d.key)]);
    expect((await withDetails(results[0])).subject).toEqual(['Fantasy']);
    expect(asked).toHaveLength(1);
  });

  it('waits for details already on their way when a book is tapped', async () => {
    const asked = answer();
    const results = docs(5);
    fetchAhead(results, new AbortController().signal);
    expect((await withDetails(results[1])).title).toBe('Full');
    expect(asked).toHaveLength(1);
  });

  it('asks for a book by itself when it was not fetched ahead, or that was called off', async () => {
    const asked = answer();
    const results = docs(8);
    const ctrl = new AbortController();
    fetchAhead(results, ctrl.signal);
    ctrl.abort();
    expect((await withDetails(results[0])).title).toBe('Full');
    expect((await withDetails(results[7])).title).toBe('Full');
    expect(asked.slice(1)).toEqual([[results[0].key], [results[7].key]]);
  });

  it('falls back to the search result when details can’t be had', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const [doc] = docs(1);
    expect(await withDetails(doc)).toBe(doc);
  });
});

describe('Recent', () => {
  it('drops what was used longest ago', () => {
    const r = new Recent<number>(2);
    r.set('a', 1);
    r.set('b', 2);
    r.get('a');
    r.set('c', 3);
    expect([r.get('a'), r.get('b'), r.get('c')]).toEqual([1, undefined, 3]);
  });
});
