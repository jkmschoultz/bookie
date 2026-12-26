import { testApi } from './helpers';

describe('liking an idea', () => {
  const setUp = () => {
    const { db, call } = testApi();
    const like = async (idea: string, on: unknown, ip?: string) => (await call('POST', `/api/ideas/${idea}/like`, { like: on }, { ip })).status;
    const likes = () => db.raw.prepare('SELECT idea, likes FROM idea_likes ORDER BY idea').all().map((r) => ({ ...r }));
    return { db, like, likes };
  };

  it('counts without an account, and can be taken back, never below zero', async () => {
    const { like, likes } = setUp();
    expect(await like('calendar', true)).toBe(200);
    expect(await like('calendar', true)).toBe(200);
    expect(await like('media', true)).toBe(200);
    for (let i = 0; i < 2; i++) await like('media', false);
    expect(likes()).toEqual([{ idea: 'calendar', likes: 2 }, { idea: 'media', likes: 0 }]);
  });

  it('takes only ideas there are, said clearly', async () => {
    const { like, likes } = setUp();
    expect(await like('nonsense', true)).toBe(404);
    expect(await like('media', 'yes')).toBe(400);
    expect(likes()).toEqual([]);
  });

  it('is limited per address', async () => {
    const { like } = setUp();
    for (let i = 0; i < 40; i++) expect(await like('media', true)).toBe(200);
    expect(await like('media', true)).toBe(429);
    expect(await like('media', true, '203.0.113.10')).toBe(200);
  });
});
