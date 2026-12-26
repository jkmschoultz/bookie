import { testApi } from './helpers';

describe('asking to hear about new features', () => {
  const setUp = () => {
    const { db, call } = testApi();
    const notify = async (email: unknown, on: unknown = true) => (await call('POST', '/api/notify', { email, notify: on })).status;
    const emails = () => db.raw.prepare('SELECT email FROM notify_requests').all().map((r) => r.email);
    return { notify, emails };
  };

  it('keeps an address, and removes it with the token it was given', async () => {
    const { db, call } = testApi();
    const post = (body: object) => call('POST', '/api/notify', body);
    const kept = () => db.raw.prepare('SELECT DISTINCT email FROM notify_requests').all().map((r) => r.email);
    const mine = (await post({ email: ' Reader@Example.com ', notify: true })).body.token;
    const other = (await post({ email: 'reader@example.com', notify: true })).body.token;
    expect(kept()).toEqual(['reader@example.com']);
    // Someone who only knows the address can't take it out, and is told nothing.
    for (const token of [undefined, null, 'a guess']) expect((await post({ email: 'reader@example.com', notify: false, token })).body).toEqual({ ok: true });
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM notify_requests').get()).toEqual({ n: 2 });
    // Each token takes out only its own entry.
    await post({ email: 'reader@example.com', notify: false, token: other });
    expect(kept()).toEqual(['reader@example.com']);
    await post({ email: 'reader@example.com', notify: false, token: mine });
    expect(kept()).toEqual([]);
  });

  it('refuses what isn’t an address', async () => {
    const { notify, emails } = setUp();
    for (const bad of ['', 'reader', 'reader@example', 'a b@example.com', `${'a'.repeat(250)}@example.com`, null, 7]) expect(await notify(bad)).toBe(400);
    expect(await notify('reader@example.com', 'yes')).toBe(400);
    expect(emails()).toEqual([]);
  });

  it('is limited per address on the network', async () => {
    const { notify } = setUp();
    for (let i = 0; i < 20; i++) await notify(`reader${i}@example.com`);
    expect(await notify('one-more@example.com')).toBe(429);
  });
});
