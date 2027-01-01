import type { NewBook } from '../../src/types';
import { titleWord } from '../routes/clubs';
import { change, testApi } from './helpers';

const DAY = 24 * 60 * 60 * 1000;

/** Ann runs a club; Bob is her friend; Cat knows nobody. */
async function setUp() {
  const api = testApi();
  const [ann, bob, cat] = [await api.signUp('ann'), await api.signUp('bob'), await api.signUp('cat')];
  type Who = { token: string };
  const as = (who: Who) => async (method: string, path: string, body?: unknown) => api.call(method, `/api${path}`, body, { token: who.token });
  const [a, b, c] = [as(ann), as(bob), as(cat)];
  await a('POST', '/friends/requests', { username: 'bob' });
  await b('POST', '/friends/requests', { username: 'ann' });
  const club = (await a('POST', '/clubs', { name: '  Thursday   club ', share: true })).body.id as string;
  // Ann has been in it longest, even if the others join within the same millisecond.
  api.db.raw.prepare('UPDATE club_members SET joined_at = joined_at - 1000 WHERE club_id = ?').run(club);
  const link = async () => (await a('POST', `/clubs/${club}/link`, {})).body.code as string;
  const catJoins = async (share = true) => c('POST', `/clubs/link/${await link()}/join`, { share });
  const suggest = async (title: string, extra: Partial<NewBook> = {}) => (await a('POST', `/clubs/${club}/books`, { book: { ...change({ title }).book, ...extra } })).body.id as string;
  const detail = async () => (await a('GET', `/clubs/${club}`)).body.club;
  return { ...api, ann, bob, cat, a, b, c, club, link, catJoins, suggest, detail };
}

describe('getting into a club', () => {
  it('by a friend’s invitation, which they accept', async () => {
    const { a, b, bob, club, detail } = await setUp();
    expect((await a('POST', `/clubs/${club}/members`, { userId: bob.id })).status).toBe(201);
    expect((await b('GET', '/friends')).body.clubInvites).toBe(1);
    expect((await b('GET', '/clubs')).body).toEqual({ clubs: [], invites: [{ id: club, name: 'Thursday club', members: 1, invitedBy: 'ann' }] });
    // Not a member until they say yes.
    expect((await b('GET', `/clubs/${club}`)).status).toBe(404);
    expect((await detail()).invited).toEqual([{ userId: bob.id, name: 'bob' }]);
    expect((await b('POST', `/clubs/${club}/join`, { share: true })).status).toBe(200);
    expect((await b('GET', '/friends')).body.clubInvites).toBe(0);
    expect((await detail()).members.map((m: { name: string }) => m.name)).toEqual(['ann', 'bob']);
  });

  it('can be declined', async () => {
    const { a, b, bob, club, detail } = await setUp();
    await a('POST', `/clubs/${club}/members`, { userId: bob.id });
    expect((await b('DELETE', `/clubs/${club}/members/${bob.id}`)).status).toBe(200);
    expect((await detail()).invited).toEqual([]);
    expect((await b('POST', `/clubs/${club}/join`, { share: true })).status).toBe(404);
  });

  it('only friends can be invited by name', async () => {
    const { a, cat, club } = await setUp();
    expect((await a('POST', `/clubs/${club}/members`, { userId: cat.id })).status).toBe(404);
  });

  it('by link, for anyone, who can see what it is before signing up', async () => {
    const { call, link, catJoins, detail, c } = await setUp();
    const preview = await call('GET', `/api/clubs/link/${await link()}`);
    expect(preview.body).toEqual({ name: 'Thursday club', members: 1, full: false });
    expect((await call('POST', `/api/clubs/link/${await link()}/join`, { share: true })).status).toBe(401);
    expect((await catJoins()).status).toBe(201);
    expect((await catJoins()).status).toBe(200);
    expect((await detail()).members).toHaveLength(2);
    expect((await c('GET', '/clubs')).body.clubs).toMatchObject([{ name: 'Thursday club', members: 2 }]);
  });

  it('a link also accepts an invitation that’s waiting', async () => {
    const { a, b, bob, club, link, detail } = await setUp();
    await a('POST', `/clubs/${club}/members`, { userId: bob.id });
    await b('POST', `/clubs/link/${await link()}/join`, { share: false });
    expect(await detail()).toMatchObject({ invited: [], members: [{ name: 'ann' }, { name: 'bob' }] });
  });

  it('links run out, and stop when replaced or when someone is removed', async () => {
    const { a, c, cat, db, club, link, catJoins } = await setUp();
    const first = await link();
    expect(await link()).toBe(first);
    const second = (await a('POST', `/clubs/${club}/link`, { reset: true })).body.code;
    expect((await c('POST', `/clubs/link/${first}/join`, { share: true })).status).toBe(404);
    await catJoins();
    await a('DELETE', `/clubs/${club}/members/${cat.id}`);
    expect((await c('GET', `/clubs/${club}`)).status).toBe(404);
    expect((await c('POST', `/clubs/link/${second}/join`, { share: true })).status).toBe(404);
    const third = await link();
    db.raw.exec(`UPDATE clubs SET invite_expires_at = invite_expires_at - ${8 * DAY}`);
    expect((await c('GET', `/clubs/link/${third}`)).status).toBe(404);
    expect((await c('POST', `/clubs/link/${third}/join`, { share: true })).status).toBe(404);
  });

  it('stops at 20 members, however they come', async () => {
    const { a, b, bob, db, club, catJoins } = await setUp();
    await a('POST', `/clubs/${club}/members`, { userId: bob.id });
    for (let i = 0; i < 19; i++) {
      db.raw.exec(`INSERT INTO users (id, username, username_key, created_at) VALUES ('u${i}', 'u${i}', 'u${i}', 0)`);
      db.raw.exec(`INSERT INTO club_members (club_id, user_id, status, created_at, joined_at) VALUES ('${club}', 'u${i}', 'joined', 0, 0)`);
    }
    expect(await catJoins()).toMatchObject({ status: 409, body: { error: 'club_full' } });
    expect(await b('POST', `/clubs/${club}/join`, { share: true })).toMatchObject({ status: 409, body: { error: 'club_full' } });
  });

  it('asks outright whether to share', async () => {
    const { c, link } = await setUp();
    expect((await c('POST', `/clubs/link/${await link()}/join`, {})).status).toBe(400);
  });
});

describe('what a club’s members can do', () => {
  it('outsiders can’t see or change anything', async () => {
    const { c, cat, ann, club, suggest } = await setUp();
    const id = await suggest('Piranesi');
    const tries: [string, string, unknown?][] = [
      ['GET', `/clubs/${club}`],
      ['PATCH', `/clubs/${club}`, { name: 'x' }],
      ['DELETE', `/clubs/${club}`],
      ['POST', `/clubs/${club}/link`, {}],
      ['POST', `/clubs/${club}/join`, { share: true }],
      ['POST', `/clubs/${club}/members`, { userId: ann.id }],
      ['DELETE', `/clubs/${club}/members/${ann.id}`],
      ['DELETE', `/clubs/${club}/members/${cat.id}`],
      ['POST', `/clubs/${club}/books`, { book: change().book }],
      ['DELETE', `/clubs/${club}/books/${id}`],
      ['GET', `/clubs/${club}/books/${id}/progress`],
      ['POST', `/clubs/${club}/current`, { bookId: id }],
    ];
    for (const [method, path, body] of tries) expect([method, path, (await c(method, path, body)).status]).toEqual([method, path, 404]);
  });

  it('members suggest, and take back their own; the rest is for the owner', async () => {
    const { a, c, ann, club, catJoins, suggest, detail } = await setUp();
    await catJoins();
    const anns = await suggest('Piranesi');
    const cats = (await c('POST', `/clubs/${club}/books`, { book: change({ title: 'Circe' }).book })).body.id;
    const refused: [string, string, unknown?][] = [
      ['DELETE', `/clubs/${club}/books/${anns}`],
      ['POST', `/clubs/${club}/current`, { bookId: cats }],
      ['PATCH', `/clubs/${club}`, { name: 'Mine' }],
      ['DELETE', `/clubs/${club}`],
      ['POST', `/clubs/${club}/link`, { reset: true }],
      ['DELETE', `/clubs/${club}/members/${ann.id}`],
    ];
    for (const [method, path, body] of refused) expect([method, path, (await c(method, path, body)).status]).toEqual([method, path, 403]);
    expect((await c('DELETE', `/clubs/${club}/books/${cats}`)).status).toBe(200);
    expect((await a('PATCH', `/clubs/${club}`, { name: 'Friday club' })).status).toBe(200);
    expect(await detail()).toMatchObject({ name: 'Friday club', books: [{ id: anns, state: 'suggested', suggestedBy: ann.id }] });
  });

  it('keeps only what a book is, once, without covers from unknown sites', async () => {
    const { a, club, suggest, detail } = await setUp();
    await suggest('Piranesi', { notes: 'secret', rating: 5, status: 'read', coverUrl: 'https://tracker.example/x.png' });
    const { book } = (await detail()).books[0];
    expect(book).toMatchObject({ title: 'Piranesi', coverUrl: null });
    for (const k of ['notes', 'rating', 'status', 'owned', 'dateAdded']) expect(book).not.toHaveProperty(k);
    expect(await a('POST', `/clubs/${club}/books`, { book: change({ title: 'PIRANESI!' }).book })).toMatchObject({ status: 409, body: { error: 'already_there' } });
  });

  it('reads one book at a time, and keeps the ones before', async () => {
    const { a, club, suggest, detail } = await setUp();
    const [one, two] = [await suggest('One'), await suggest('Two')];
    const current = (body: unknown) => a('POST', `/clubs/${club}/current`, body);
    const states = async () => Object.fromEntries((await detail()).books.map((b: { id: string; state: string; meetOn: string }) => [b.id, [b.state, b.meetOn]]));
    await current({ bookId: one, meetOn: '2027-01-14' });
    await current({ bookId: one, meetOn: '2027-01-21' });
    expect(await states()).toEqual({ [one]: ['current', '2027-01-21'], [two]: ['suggested', null] });
    await current({ bookId: two, meetOn: null });
    expect(await states()).toEqual({ [one]: ['past', '2027-01-21'], [two]: ['current', null] });
    await current({ bookId: null });
    expect(await states()).toEqual({ [one]: ['past', '2027-01-21'], [two]: ['past', null] });
    expect((await current({ bookId: one, meetOn: 'soon' })).status).toBe(400);
  });

  it('meets regularly from book to book, until that’s changed', async () => {
    const { a, b, club, suggest, detail, catJoins, c } = await setUp();
    const [one, two] = [await suggest('One'), await suggest('Two')];
    const current = (body: unknown) => a('POST', `/clubs/${club}/current`, body);
    const weekly = { every: 'weekly', weekday: 3 };
    expect((await detail()).schedule).toBeNull();
    await current({ bookId: one, meetOn: null, schedule: weekly });
    expect((await detail()).schedule).toEqual(weekly);
    expect((await a('GET', '/clubs')).body.clubs[0].schedule).toEqual(weekly);
    await current({ bookId: null });
    await current({ bookId: two, meetOn: null });
    expect((await detail()).schedule).toEqual(weekly);
    // Refused as a whole, so the book doesn't change either.
    expect((await current({ bookId: one, schedule: { every: 'daily' } })).status).toBe(400);
    expect((await detail()).books[0].id).toBe(two);
    await current({ bookId: two, meetOn: '2027-01-14', schedule: null });
    expect((await detail()).schedule).toBeNull();
    // Only whoever runs it can.
    await catJoins();
    expect((await c('POST', `/clubs/${club}/current`, { bookId: two, schedule: weekly })).status).toBe(403);
    expect((await b('POST', `/clubs/${club}/current`, { bookId: two, schedule: weekly })).status).toBe(404);
  });
});

describe('where members stand', () => {
  const shelve = (who: (m: string, p: string, b?: unknown) => Promise<unknown>, title: string, extra: Partial<NewBook>) => {
    const ch = change({ title });
    return who('POST', '/sync', { since: 0, changes: [{ ...ch, book: { ...ch.book!, ...extra } }] });
  };

  it('comes from their own shelf, whatever the edition, with a rating only once finished', async () => {
    const { a, c, ann, cat, club, catJoins, suggest } = await setUp();
    await catJoins();
    const id = await suggest('The Handmaid’s Tale', { authors: ['Margaret Atwood'], isbn13: '9780385490818' });
    const progress = async () => (await a('GET', `/clubs/${club}/books/${id}/progress`)).body.progress;
    expect(await progress()).toEqual([
      { userId: ann.id, state: 'notStarted', rating: null },
      { userId: cat.id, state: 'notStarted', rating: null },
    ]);
    await shelve(a, 'The handmaid\'s tale', { authors: ['Margaret Atwood'], status: 'reading', rating: 2 });
    // Same ISBN, another title.
    await shelve(c, 'Tjänarinnans berättelse', { authors: ['M. Atwood'], isbn13: '9780385490818', status: 'read', rating: 4 });
    // The title but another author isn't the same book.
    await shelve(a, 'The Handmaid’s Tale', { authors: ['Someone Else'], status: 'read', rating: 1 });
    expect(await progress()).toEqual([
      { userId: ann.id, state: 'reading', rating: null },
      { userId: cat.id, state: 'finished', rating: 4 },
    ]);
  });

  it('stays private for those who don’t share it, and can be changed', async () => {
    const { a, c, cat, club, catJoins, suggest } = await setUp();
    await catJoins(false);
    const id = await suggest('Circe');
    await shelve(c, 'Circe', { status: 'read', rating: 4 });
    const cats = async () => (await a('GET', `/clubs/${club}/books/${id}/progress`)).body.progress.find((p: { userId: string }) => p.userId === cat.id);
    expect(await cats()).toEqual({ userId: cat.id, state: 'private', rating: null });
    await c('PATCH', `/clubs/${club}`, { share: true });
    expect(await cats()).toMatchObject({ state: 'finished', rating: 4 });
    // Being in a club together doesn't open anyone's shelf.
    expect((await a('GET', `/friends/${cat.id}/books`)).status).toBe(404);
  });

  it('narrows by a word SQLite can compare', () => {
    expect(titleWord('The Handmaid’s Tale')).toBe('handmaid');
    expect(titleWord('Café Zoë')).toBeNull();
    expect(titleWord('Les Misérables')).toBe('les');
  });
});

describe('leaving', () => {
  it('passes the club on, and the last one out closes it', async () => {
    const { a, c, ann, cat, db, club, catJoins, suggest } = await setUp();
    await catJoins();
    await suggest('Circe');
    expect((await a('DELETE', `/clubs/${club}/members/${ann.id}`)).status).toBe(200);
    expect((await c('GET', `/clubs/${club}`)).body.club).toMatchObject({ ownerId: cat.id, members: [{ name: 'cat' }] });
    await c('DELETE', `/clubs/${club}/members/${cat.id}`);
    for (const table of ['clubs', 'club_members', 'club_books']) expect(db.raw.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
  });

  it('happens on deleting an account too, and clubs are in the export', async () => {
    const { a, c, cat, club, catJoins, suggest } = await setUp();
    await catJoins();
    await suggest('Circe');
    const data = (await a('GET', '/account/export')).body;
    expect(data.clubs).toMatchObject([{ name: 'Thursday club', status: 'joined', runByYou: true, sharesReading: true }]);
    expect(data.clubBooksYouSuggested).toMatchObject([{ club: 'Thursday club', title: 'Circe' }]);
    expect((await a('DELETE', '/account')).status).toBe(200);
    expect((await c('GET', `/clubs/${club}`)).body.club).toMatchObject({ ownerId: cat.id, members: [{ name: 'cat' }], books: [{ suggestedBy: null }] });
  });
});
