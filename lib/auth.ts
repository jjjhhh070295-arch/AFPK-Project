import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

// Local preview account. A production deployment must replace this with an identity provider.
export const DEMO_USERNAME = '1234';
export const DEMO_PASSWORD = '1234';
const COOKIE = 'lifeplan_session';
const runtime = globalThis as typeof globalThis & { lifeplanSessionKey?: string };
const key = process.env.LIFEPLAN_SESSION_SECRET ?? (runtime.lifeplanSessionKey ??= randomBytes(32).toString('hex'));
const sign = (value: string) => createHmac('sha256', key).update(value).digest('hex');

export async function getSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [expires, signature] = token.split('.');
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return null;
  const expected = sign(expires);
  if (!/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  return { name: '데모 플래너', username: DEMO_USERNAME };
}

export async function createSession() {
  const expires = String(Date.now() + 8 * 60 * 60 * 1000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 8 * 60 * 60,
    secure: process.env.NODE_ENV === 'production',
  });
}

export async function clearSession() { (await cookies()).delete(COOKIE); }
