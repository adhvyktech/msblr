import crypto from 'node:crypto';

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;
const SALT_LEN = 16;

const scrypt = (pw: string, salt: Buffer, n: number, r: number, p: number, keylen: number) =>
  new Promise<Buffer>((resolve, reject) =>
    crypto.scrypt(pw.normalize('NFKC'), salt, keylen, { N: n, r, p, maxmem: 128 * n * r * 2 }, (err, key) => (err ? reject(err) : resolve(key))),
  );

/** Returns `scrypt$N$r$p$saltB64$hashB64`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_LEN);
  const key = await scrypt(password, salt, N, R, P, KEYLEN);
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts as [string, string, string, string, string, string];
  const nn = Number(n), rr = Number(r), pp = Number(p);
  if (!Number.isInteger(nn) || !Number.isInteger(rr) || !Number.isInteger(pp) || nn > 1 << 20 || nn < 2 || rr > 32 || pp > 4) return false;
  const expected = Buffer.from(hashB64, 'base64');
  if (!expected.length) return false;
  try {
    const key = await scrypt(password, Buffer.from(saltB64, 'base64'), nn, rr, pp, expected.length);
    return crypto.timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

/** Spends the same time as a real verification so unknown accounts are not distinguishable by timing. */
let dummy: Promise<string> | undefined;
export async function burnPasswordTime(password: string) {
  dummy ??= hashPassword('dummy-password-for-timing-1');
  await verifyPassword(password, await dummy);
}

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
/** Returns an error message, or null if the password meets policy. */
export function passwordPolicyError(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Password must be at least ${PASSWORD_MIN} characters.`;
  if (pw.length > PASSWORD_MAX) return `Password must be at most ${PASSWORD_MAX} characters.`;
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain at least one letter and one digit.';
  return null;
}

export function generatePassword(len = 20): string {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const D = '23456789';
  const S = '!@#$%^&*-_=+?';
  const all = L + D + S;
  const pick = (set: string) => set[crypto.randomInt(set.length)]!;
  const chars = [pick(L), pick(L), pick(D), pick(D), pick(S)];
  while (chars.length < len) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}
