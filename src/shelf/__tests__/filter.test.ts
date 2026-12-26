import { makeBook } from '@/test/makeBook';

import { filterBooks } from '../filter';

describe('filterBooks', () => {
  const books = [
    makeBook({ title: 'Read, owned', status: 'read', owned: true }),
    makeBook({ title: 'Read, borrowed', status: 'read', owned: false }),
    makeBook({ title: 'Wanted', status: 'want', owned: false }),
    makeBook({ title: 'Reading, owned', status: 'reading', owned: true }),
  ];
  const titles = (list: { title: string }[]) => list.map((b) => b.title);

  it('shows everything with no filters', () => {
    expect(filterBooks(books, { statuses: [], owned: null })).toHaveLength(4);
  });

  it('filters by whether you own the book', () => {
    expect(titles(filterBooks(books, { statuses: [], owned: true }))).toEqual(['Read, owned', 'Reading, owned']);
    expect(titles(filterBooks(books, { statuses: [], owned: false }))).toEqual(['Read, borrowed', 'Wanted']);
  });

  it('combines status and ownership, so a borrowed read book is findable', () => {
    expect(titles(filterBooks(books, { statuses: ['read'], owned: false }))).toEqual(['Read, borrowed']);
    expect(titles(filterBooks(books, { statuses: ['read', 'reading'], owned: true }))).toEqual(['Read, owned', 'Reading, owned']);
    expect(filterBooks(books, { statuses: ['want'], owned: true })).toEqual([]);
  });
});

describe('searching a shelf', () => {
  const books = [
    makeBook({ title: 'The Fellowship of the Ring', authors: ['J.R.R. Tolkien'], series: 'The Lord of the Rings' }),
    makeBook({ title: 'Piranesi', authors: ['Susanna Clarke'], isbn13: '9781635575637' }),
    makeBook({ title: 'Män som hatar kvinnor', authors: ['Stieg Larsson'], status: 'read' }),
    makeBook({ title: 'Война и мир', authors: ['Лев Толстой'] }),
  ];
  const found = (search: string) => filterBooks(books, { statuses: [], owned: null, search }).map((b) => b.title);

  it('shows everything for an empty search', () => {
    expect(found('  ')).toHaveLength(4);
  });

  it('finds words from the title, author and series together, in any order', () => {
    expect(found('tolkien fellowship')).toEqual(['The Fellowship of the Ring']);
    expect(found('lord rings')).toEqual(['The Fellowship of the Ring']);
    expect(found('clarke dune')).toEqual([]);
  });

  it('allows typing errors, accents left out, and words not finished yet', () => {
    expect(found('pirnaesi')).toEqual(['Piranesi']);
    expect(found('susana clark')).toEqual(['Piranesi']);
    expect(found('man som larson')).toEqual(['Män som hatar kvinnor']);
    expect(found('felows')).toEqual(['The Fellowship of the Ring']);
  });

  it('finds initials however they are typed, ISBNs, and other alphabets', () => {
    for (const q of ['jrr tolkien', 'J.R.R. Tolkien', 'j r r tolkien']) expect(found(q)).toEqual(['The Fellowship of the Ring']);
    expect(found('978-1-63557-563-7')).toEqual(['Piranesi']);
    expect(found('толстой')).toEqual(['Война и мир']);
  });

  it('combines with the status filter', () => {
    expect(filterBooks(books, { statuses: ['read'], owned: null, search: 'clarke' })).toEqual([]);
  });
});
