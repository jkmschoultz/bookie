// Prints a new key pair for sending notifications, as VAPID_KEYS expects it: "<public>.<private>" (see "Notifications" in
// the README). Pipe it straight into `wrangler pages secret put`, so the private half isn't shown anywhere.
import { generateKeyPairSync } from 'node:crypto';

const { x, y, d } = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
const point = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]);
console.log(`${point.toString('base64url')}.${d}`);
