import { fromBase64Url, randomBytes, toBase64Url } from './crypto';

/**
 * Web push with WebCrypto: encrypts a message so only the browser it's for can read it (RFC 8291, aes128gcm), and signs
 * the request so the push service (Apple, Google, Mozilla, Microsoft) knows it's from Bookie (VAPID, RFC 8292).
 */

export interface Subscription {
  endpoint: string;
  /** The browser's public key and shared secret, base64url. */
  p256dh: string;
  auth: string;
}

export interface VapidKeys {
  /** An uncompressed P-256 point, base64url: what browsers are given. */
  publicKey: string;
  privateKey: string;
}

/** Push services ask who to contact about the messages. */
const SUBJECT = 'https://mybookie.pages.dev';
const TOKEN_SECONDS = 12 * 60 * 60;
/** How long a message waits for a device that's off or offline. */
const TTL_SECONDS = 3 * 24 * 60 * 60;
const TIMEOUT_MS = 10_000;
const RECORD_SIZE = 4096;

const encoder = new TextEncoder();
const P256 = { name: 'ECDH', namedCurve: 'P-256' };

/** VAPID_KEYS as stored: "<public>.<private>" (scripts/vapid-keys.mjs). Null when it's missing or not that. */
export function vapidKeys(stored: string | undefined): VapidKeys | null {
  const [publicKey, privateKey, extra] = (stored ?? '').trim().split('.');
  if (!publicKey || !privateKey || extra !== undefined) return null;
  return hasBytes(publicKey, 65) && hasBytes(privateKey, 32) ? { publicKey, privateKey } : null;
}

/**
 * The push services browsers use. The API sends requests to whatever address a browser says it has, so anything else is
 * refused: otherwise it could be made to call any site.
 */
const SERVICES = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(endpoint);
    return protocol === 'https:' && !port && !username && SERVICES.some((s) => s.test(hostname));
  } catch {
    return false;
  }
}

export function hasBytes(text: string, length: number): boolean {
  try {
    return /^[A-Za-z0-9_-]+$/.test(text) && fromBase64Url(text).length === length;
  } catch {
    return false;
  }
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function hkdf(salt: Uint8Array<ArrayBuffer>, secret: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, length: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** The body to send: a header with the salt and our one-off public key, then the message as one encrypted record. */
export async function encrypt(
  message: string,
  to: Pick<Subscription, 'p256dh' | 'auth'>,
  /** Fresh for every message; only given by the test, which checks against the example in RFC 8291. */
  { salt = randomBytes(16), pair }: { salt?: Uint8Array<ArrayBuffer>; pair?: CryptoKeyPair } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const ours = pair ?? ((await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair);
  const ourPublic = new Uint8Array((await crypto.subtle.exportKey('raw', ours.publicKey)) as ArrayBuffer);
  const theirPublic = fromBase64Url(to.p256dh);
  const theirs = await crypto.subtle.importKey('raw', theirPublic, P256, false, []);
  // Cloudflare's types call this field $public; the runtime, like everyone else's, reads `public`.
  const agree = { name: 'ECDH', public: theirs } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const shared = new Uint8Array(await crypto.subtle.deriveBits(agree, ours.privateKey, 256));

  const secret = await hkdf(fromBase64Url(to.auth), shared, concat(encoder.encode('WebPush: info\0'), theirPublic, ourPublic), 32);
  const key = await hkdf(salt, secret, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, secret, encoder.encode('Content-Encoding: nonce\0'), 12);

  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
  // A 2 marks the end of the last (here, only) record.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(encoder.encode(message), new Uint8Array([2]))));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, RECORD_SIZE);
  return concat(salt, size, new Uint8Array([ourPublic.length]), ourPublic, sealed);
}

/** The Authorization header for one push service: a signed note of who's sending, to whom, and until when. */
export async function vapidHeader(keys: VapidKeys, endpoint: string, now: number): Promise<string> {
  const point = fromBase64Url(keys.publicKey);
  const jwk = { kty: 'EC', crv: 'P-256', x: toBase64Url(point.slice(1, 33)), y: toBase64Url(point.slice(33)), d: keys.privateKey };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o: object) => toBase64Url(encoder.encode(JSON.stringify(o)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TOKEN_SECONDS, sub: SUBJECT };
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned));
  return `vapid t=${unsigned}.${toBase64Url(new Uint8Array(signature))}, k=${keys.publicKey}`;
}

/**
 * Sends one message. Resolves to the push service's answer: 201 when it took it, 404 or 410 when that browser no longer
 * wants any. `topic` (up to 32 base64url characters) replaces an earlier one still waiting for a device that's off.
 */
export async function sendPush(keys: VapidKeys, to: Subscription, message: string, topic: string, now: number): Promise<number> {
  const [body, authorization] = await Promise.all([encrypt(message, to), vapidHeader(keys, to.endpoint, now)]);
  const res = await fetch(to.endpoint, {
    method: 'POST',
    headers: { authorization, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(TTL_SECONDS), topic },
    body,
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await res.body?.cancel();
  return res.status;
}
