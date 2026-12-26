import { testApi } from './helpers';

describe('asking to hear about new features', () => {
  const setUp = () => {
    const { db, call } = testApi();
    const notify = async (email: unknown, on: unknown = true) => (await call('POST', '/api/notify', { email, notify: on })).status;
    const emails = () => db.raw.prepare('SELECT email FROM notify_emails').all().map((r) => r.email);
    return { notify, emails };
  };

  it('keeps an address once, and removes it when asked', async () => {
    const { notify, emails } = setUp();
    expect(await notify(' Reader@Example.com ')).toBe(200);
    expect(await notify('reader@example.com')).toBe(200);
    expect(emails()).toEqual(['reader@example.com']);
    expect(await notify('reader@example.com', false)).toBe(200);
    expect(emails()).toEqual([]);
    // The same answer for an address that was never there.
    expect(await notify('nobody@example.com', false)).toBe(200);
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
