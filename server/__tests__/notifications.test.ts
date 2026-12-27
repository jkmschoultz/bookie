import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';

import type { SyncBook } from '../../shared/books';
import { fromBase64Url } from '../crypto';
import { encrypt, isPushEndpoint, vapidKeys } from '../webPush';
import { change, testApi } from './helpers';

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const un64 = (s: string) => Buffer.from(s, 'base64url');

function keyPair() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return ecdh;
}
const server = keyPair();
const VAPID_KEYS = `${b64(server.getPublicKey())}.${b64(Buffer.concat([Buffer.alloc(32), server.getPrivateKey()]).subarray(-32))}`;

/** A browser that has turned notifications on: what it gives the API, and how it reads what it's sent. */
function browser(name: string) {
  const ecdh = keyPair();
  const auth = randomBytes(16);
  const endpoint = `https://fcm.googleapis.com/fcm/send/${name}`;
  const read = (body: Uint8Array) => {
    const b = Buffer.from(body);
    const theirs = b.subarray(21, 86);
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), theirs]);
    const secret = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(theirs), auth, info, 32));
    const derive = (what: string, n: number) => Buffer.from(hkdfSync('sha256', secret, b.subarray(0, 16), `Content-Encoding: ${what}\0`, n));
    const aes = createDecipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12));
    aes.setAuthTag(b.subarray(-16));
    const plain = Buffer.concat([aes.update(b.subarray(86, -16)), aes.final()]);
    return JSON.parse(plain.subarray(0, -1).toString());
  };
  return { endpoint, read, keys: { endpoint, p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) } };
}

const realFetch = globalThis.fetch;
afterEach(() => void (globalThis.fetch = realFetch));

/** Ann and Bob, with notifications on for Ann's phone. */
async function setUp({ friends = true, vapid = true } = {}) {
  const api = testApi();
  if (vapid) api.env.VAPID_KEYS = VAPID_KEYS;
  const ann = await api.signUp('ann');
  const bob = await api.signUp('bob');
  const phone = browser('ann-phone');
  const calls: { url: string; headers: Record<string, string>; body: Uint8Array }[] = [];
  const answer = { status: 201 };
  globalThis.fetch = (async (url: string, init: any) => {
    calls.push({ url, headers: init.headers, body: init.body });
    return new Response(null, { status: answer.status });
  }) as never;
  if (friends) {
    await api.call('POST', '/api/friends/requests', { username: 'bob' }, { token: ann.token });
    await api.call('POST', '/api/friends/requests', { username: 'ann' }, { token: bob.token });
  }
  await api.settled();
  const turnOn = (who: { token: string }, device: ReturnType<typeof browser>) => api.call('POST', '/api/notifications/device', device.keys, { token: who.token });
  expect((await turnOn(ann, phone)).status).toBe(201);
  /** What Ann's phone has been sent since last asked. */
  const received = async () => {
    await api.settled();
    return calls.splice(0).filter((c) => c.url === phone.endpoint).map((c) => phone.read(c.body));
  };
  const sync = (changes: SyncBook[], bulk?: boolean) => api.call('POST', '/api/sync', { since: 0, changes, ...(bulk ? { bulk } : {}) }, { token: bob.token });
  const devices = () => api.db.raw.prepare('SELECT endpoint FROM push_subscriptions').all().length;
  return { ...api, ann, bob, phone, calls, answer, turnOn, received, sync, devices };
}

const withStatus = (c: SyncBook, status: string, updatedAt: number): SyncBook => ({ ...c, updatedAt, book: { ...c.book!, status: status as never } });

describe('web push', () => {
  it('encrypts as the example in RFC 8291 does', async () => {
    const point = un64('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
    const jwk = { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) };
    const alg = { name: 'ECDH', namedCurve: 'P-256' };
    const pair = {
      publicKey: await crypto.subtle.importKey('jwk', jwk, alg, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg, false, ['deriveBits']),
    } as CryptoKeyPair;
    const to = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
    const body = await encrypt('When I grow up, I want to be a watermelon', to, { salt: fromBase64Url('DGv6ra1nlYgDCS1FRnbzlw'), pair });
    expect(b64(body)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('only sends to the push services browsers use', () => {
    for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x'])
      expect(isPushEndpoint(ok)).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://example.com/x', 'https://evilpush.apple.com.example.com/x', 'https://notpush.apple.com.evil/', 'https://xpush.apple.com/', 'https://fcm.googleapis.com:8443/x', 'nonsense'])
      expect(isPushEndpoint(bad)).toBe(false);
  });

  it('reads the stored keys, and nothing else', () => {
    expect(vapidKeys(`${VAPID_KEYS}\n`)?.publicKey).toBe(VAPID_KEYS.split('.')[0]);
    for (const bad of [undefined, '', 'a.b', VAPID_KEYS.split('.')[0], `${VAPID_KEYS}.x`]) expect(vapidKeys(bad)).toBeNull();
  });
});

describe('notifications', () => {
  it('tells someone about a friend request, and the asker when it’s accepted', async () => {
    const { call, ann, bob, received, calls } = await setUp({ friends: false });
    await call('POST', '/api/friends/requests', { username: 'ann' }, { token: bob.token });
    expect(await received()).toEqual([{ title: 'Friend request', body: 'bob wants to be friends.', url: '/friends', tag: `request:${bob.id}` }]);
    // Asking again changes nothing, so it isn't news.
    await call('POST', '/api/friends/requests', { username: 'ann' }, { token: bob.token });
    expect(await received()).toEqual([]);
    await call('DELETE', `/api/friends/${bob.id}`, undefined, { token: ann.token });
    await call('POST', '/api/friends/requests', { username: 'bob' }, { token: ann.token });
    const { incoming } = (await call('GET', '/api/friends', undefined, { token: bob.token })).body;
    await call('POST', `/api/friends/requests/${incoming[0].requestId}/accept`, {}, { token: bob.token });
    expect((await received()).map((m) => [m.body, m.url])).toEqual([['bob accepted your friend request.', `/friends/${bob.id}`]]);
    expect(calls).toEqual([]);
  });

  it('signs each request for the push service it goes to', async () => {
    const { sync, settled, calls } = await setUp();
    await sync([change({ title: 'Dune' })]);
    await settled();
    const [, token, key] = calls[0].headers.authorization.match(/^vapid t=(.+), k=(.+)$/)!;
    expect(key).toBe(VAPID_KEYS.split('.')[0]);
    const [head, claims, signature] = token.split('.');
    expect(JSON.parse(un64(claims).toString())).toMatchObject({ aud: 'https://fcm.googleapis.com', sub: 'https://mybookie.pages.dev' });
    const point = un64(key);
    const publicKey = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) } });
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, un64(signature))).toBe(true);
    expect(calls[0].headers.topic).toMatch(/^[\w-]{32}$/);
  });

  it('tells friends about books started, finished and added, with titles only', async () => {
    const { sync, received, bob } = await setUp();
    const dune = change({ title: 'Dune', notes: 'a secret note' });
    await sync([dune]);
    await sync([withStatus(dune, 'reading', 2000)]);
    await sync([withStatus(dune, 'read', 3000)]);
    const got = await received();
    expect(got.map((m) => [m.title, m.body, m.url]).sort()).toEqual([
      ['bob added a book', 'Dune', `/friends/${bob.id}`],
      ['bob finished a book', 'Dune', `/friends/${bob.id}`],
      ['bob started reading a book', 'Dune', `/friends/${bob.id}`],
    ]);
    expect(JSON.stringify(got)).not.toContain('secret');
    await sync([change({ title: 'Emma' }), change({ title: 'Ulysses' })]);
    expect((await received()).map((m) => [m.title, m.body])).toEqual([['bob added 2 books', 'Emma, Ulysses']]);
  });

  it('says a big import once, and nothing for a first sync or a hidden shelf', async () => {
    const { call, sync, received, bob } = await setUp();
    const some = (n: number) => Array.from({ length: n }, () => change());
    await sync(some(30), true);
    expect(await received()).toEqual([]);
    await sync(some(20));
    await sync(some(20));
    await sync(some(2));
    expect((await received()).map((m) => m.title)).toEqual(['bob added lots of books']);
    await call('PATCH', '/api/account', { shelfVisible: false }, { token: bob.token });
    await sync(some(1));
    expect(await received()).toEqual([]);
  });

  it('tells a friend about a club invitation once', async () => {
    const { call, ann, bob, received } = await setUp();
    const { id } = (await call('POST', '/api/clubs', { name: 'Slow readers', share: true }, { token: bob.token })).body;
    for (let i = 0; i < 2; i++) await call('POST', `/api/clubs/${id}/members`, { userId: ann.id }, { token: bob.token });
    expect((await received()).map((m) => m.body)).toEqual(['bob invites you to Slow readers.']);
  });

  it('leaves out the kinds someone turned off, and only those', async () => {
    const { call, sync, received, ann } = await setUp();
    const set = (kind: string, on: unknown) => call('PATCH', '/api/notifications', { kind, on }, { token: ann.token });
    expect((await set('added', false)).body.off).toEqual(['added']);
    expect((await set('added', false)).body.off).toEqual(['added']);
    await sync([change()]);
    expect(await received()).toEqual([]);
    await sync([withStatus(change(), 'reading', 1000)]);
    expect(await received()).toHaveLength(1);
    expect((await set('clubs', false)).body.off).toEqual(['added', 'clubs']);
    expect((await set('added', true)).body.off).toEqual(['clubs']);
    await sync([change()]);
    expect(await received()).toHaveLength(1);
    expect((await set('everything', false)).status).toBe(400);
    expect((await set('added', 'no')).status).toBe(400);
  });

  it('stops when a device turns them off, signs out, or its browser no longer wants them', async () => {
    const { call, turnOn, sync, received, devices, answer, ann, phone } = await setUp();
    await call('DELETE', '/api/notifications/device', undefined, { token: ann.token });
    await sync([change()]);
    expect(await received()).toEqual([]);

    await turnOn(ann, phone);
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    answer.status = 500;
    await sync([change()]);
    await received();
    expect(devices()).toBe(1);
    expect(log).toHaveBeenCalledWith('fcm.googleapis.com refused a notification: 500');
    log.mockRestore();
    answer.status = 410;
    await sync([change()]);
    await received();
    expect(devices()).toBe(0);

    await turnOn(ann, phone);
    await call('POST', '/api/auth/signout', { refreshToken: ann.refreshToken });
    expect(devices()).toBe(0);
  });

  it('gives a browser to whoever is signed in on it now', async () => {
    const { turnOn, bob, phone, db, call } = await setUp();
    await turnOn(bob, phone);
    expect(db.raw.prepare('SELECT user_id FROM push_subscriptions').all().map((r) => r.user_id)).toEqual([bob.id]);
    await call('DELETE', '/api/account', undefined, { token: bob.token });
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get()).toEqual({ n: 0 });
  });

  it('refuses devices it can’t safely send to', async () => {
    const { call, ann, phone } = await setUp();
    const add = async (patch: object) => (await call('POST', '/api/notifications/device', { ...phone.keys, ...patch }, { token: ann.token })).status;
    expect(await add({ endpoint: 'https://example.com/hook' })).toBe(400);
    expect(await add({ p256dh: 'short' })).toBe(400);
    expect(await add({ auth: '' })).toBe(400);
  });

  it('never gets in the way: without keys, or when the push service can’t be reached', async () => {
    const off = await setUp({ vapid: false });
    expect((await off.call('GET', '/api/notifications', undefined, { token: off.ann.token })).body).toEqual({ publicKey: null, off: [] });
    await off.sync([change()]);
    await off.settled();
    expect(off.calls).toEqual([]);

    const on = await setUp();
    globalThis.fetch = (async () => {
      throw new Error('offline');
    }) as never;
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect((await on.sync([change()])).status).toBe(200);
    await on.settled();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('is in the data someone downloads', async () => {
    const { call, ann, phone } = await setUp();
    const { notifications } = (await call('GET', '/api/account/export', undefined, { token: ann.token })).body;
    expect(notifications).toMatchObject({ turnedOff: [], devices: [{ address: phone.endpoint }] });
  });
});
