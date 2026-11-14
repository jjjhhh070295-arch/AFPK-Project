/**
 * 로그인 세션 — HMAC-SHA256 으로 서명한 쿠키 `lifeplan_session`.
 *
 * 서명 키는 `LIFEPLAN_SESSION_SECRET` 환경변수에서 읽는다. 키가 없거나 너무 짧으면
 * 서명이 사실상 무의미해지고, Vercel 처럼 인스턴스가 여러 개인 환경에서는 인스턴스마다
 * 다른 임의 키를 쓰게 되어 사용자가 임의로 로그아웃된다. 그래서
 *
 * - 개발 모드: 임시 임의 키를 만들고 콘솔에 한 번 경고한다 (로컬 미리보기는 계속 된다).
 * - 운영(production): 로그인을 막고 「서버 설정 필요」를 안내한다. 추측 가능한 키로
 *   세션을 발급하는 것보다 로그인을 막는 쪽이 안전하다.
 *
 * 공개 예시 경로(`/demo`)는 세션을 쓰지 않으므로 이 상태와 무관하게 열린다.
 *
 * ---------------------------------------------------------------------------
 * 계정 확인 — DB 가 있으면 DB, 없으면 데모 계정
 * ---------------------------------------------------------------------------
 * `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY` 가 있으면 `users` 테이블을 조회해
 * scrypt 해시를 비교한다. 없으면 **기존 데모 계정(1234/1234)** 방식을 그대로 쓴다.
 * 어느 쪽이든 세션 쿠키는 같은 HMAC 서명 방식이고 Supabase Auth 는 쓰지 않는다.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

// Local preview account. A production deployment must replace this with an identity provider.
export const DEMO_USERNAME = '1234';
export const DEMO_PASSWORD = '1234';
const COOKIE = 'lifeplan_session';

export const SESSION_SECRET_ENV = 'LIFEPLAN_SESSION_SECRET';
/** 서명 키 최소 길이. 32바이트(hex 64자) 권장이며 32자 미만은 거부한다. */
export const MIN_SESSION_SECRET_LENGTH = 32;

/**
 * 로그인 화면에 띄우는 문구. 고객·플래너가 읽는 글이므로 설정 이름이나 명령을 적지
 * 않는다. 운영자가 볼 기술 안내는 `secretWarning()`(서버 콘솔)과 README·.env.example
 * 에 있다 — 필요한 것은 32바이트 이상의 임의 문자열 한 개다.
 */
export const SESSION_SETUP_MESSAGE =
  '서버 설정 필요 — 지금은 로그인할 수 없습니다. 서버 보안 설정이 아직 끝나지 않았습니다. ' +
  '관리자에게 문의해 주세요. 계정 없이 볼 수 있는 예시 화면은 그대로 열립니다.';

export type SecretCheck =
  | { ok: true; key: string }
  | { ok: false; reason: 'missing' | 'short'; length: number };

/**
 * 환경변수 값 하나를 판정하는 순수 함수. 테스트가 이 함수를 직접 부른다.
 *
 * 앞뒤 공백은 떼고 길이를 센다 — 복사·붙여넣기로 들어간 줄바꿈이 길이를 채우지 못하게.
 */
export function checkSessionSecret(raw: string | undefined | null): SecretCheck {
  const value = (raw ?? '').trim();
  if (value.length === 0) return { ok: false, reason: 'missing', length: 0 };
  if (value.length < MIN_SESSION_SECRET_LENGTH) return { ok: false, reason: 'short', length: value.length };
  return { ok: true, key: value };
}

export type SecretState =
  /** 쓸 수 있는 키 — 환경변수 값이거나, 개발 모드의 임시 키 */
  | { usable: true; key: string; temporary: boolean }
  /** 운영에서 키가 없거나 짧다 → 세션을 발급·검증하지 않는다 */
  | { usable: false; reason: 'missing' | 'short' };

type Runtime = typeof globalThis & { lifeplanSessionKey?: string; lifeplanSessionWarned?: boolean };
const runtime = globalThis as Runtime;

export function secretWarning(check: Exclude<SecretCheck, { ok: true }>): string {
  const 상태 = check.reason === 'missing'
    ? `${SESSION_SECRET_ENV} 가 설정되지 않았습니다`
    : `${SESSION_SECRET_ENV} 가 ${check.length}자로 최소 ${MIN_SESSION_SECRET_LENGTH}자보다 짧습니다`;
  return `[lifeplan] ${상태}. 개발 모드이므로 프로세스별 임시 임의 키를 사용합니다 — 서버를 재시작하면 로그인이 풀립니다. 운영 배포에서는 로그인이 막힙니다.`;
}

/**
 * 지금 서명에 쓸 키를 정한다. 환경변수를 매 호출마다 읽으므로 테스트가 env 를 바꿔
 * 바로 확인할 수 있다.
 */
export function resolveSecret(
  raw: string | undefined | null = process.env[SESSION_SECRET_ENV],
  production: boolean = process.env.NODE_ENV === 'production',
): SecretState {
  const check = checkSessionSecret(raw);
  if (check.ok) return { usable: true, key: check.key, temporary: false };
  if (production) return { usable: false, reason: check.reason };

  if (!runtime.lifeplanSessionWarned) {
    runtime.lifeplanSessionWarned = true;
    console.warn(secretWarning(check));
  }
  return { usable: true, key: (runtime.lifeplanSessionKey ??= randomBytes(32).toString('hex')), temporary: true };
}

/** 로그인을 막아야 하는 상태면 안내 문구, 쓸 수 있으면 null. 로그인 화면이 이 값을 띄운다. */
export function sessionSetupError(): string | null {
  return resolveSecret().usable ? null : SESSION_SETUP_MESSAGE;
}

const sign = (value: string, key: string) => createHmac('sha256', key).update(value).digest('hex');

export type Session = {
  name: string;
  username: string;
  /** DB 를 쓸 때의 `users.id`. 데모 계정(로컬 저장) 모드에서는 undefined. */
  userId?: string;
};

export async function getSession(): Promise<Session | null> {
  // 쿠키를 먼저 읽는다 — 서명 키 상태와 무관하게 `cookies()` 를 거쳐야 이 페이지가
  // 동적 렌더로 남는다. 키를 먼저 보고 빠져나가면 빌드 시점에 정적으로 굳어
  // 런타임에 키를 넣어도 반영되지 않는다.
  const token = (await cookies()).get(COOKIE)?.value;
  const secret = resolveSecret();
  if (!secret.usable) return null;
  if (!token) return null;

  // 쿠키 모양: `<expires>.<username>.<userId>.<signature>`
  // 예전 모양(`<expires>.<signature>`)도 받아들인다 — 이미 로그인한 사람이
  // 배포 직후 튕기지 않게 한다.
  const 조각 = token.split('.');
  if (조각.length === 2) {
    const [expires, signature] = 조각;
    if (!유효한만료(expires) || !서명일치(expires!, signature, secret.key)) return null;
    return { name: '데모 플래너', username: DEMO_USERNAME };
  }
  if (조각.length !== 4) return null;
  const [expires, username, userId, signature] = 조각;
  if (!유효한만료(expires)) return null;
  const 본문 = `${expires}.${username}.${userId}`;
  if (!서명일치(본문, signature, secret.key)) return null;
  const 이름 = decodeURIComponent(username ?? '');
  return {
    name: 이름 === DEMO_USERNAME ? '데모 플래너' : 이름,
    username: 이름,
    ...(userId ? { userId: decodeURIComponent(userId) } : {}),
  };
}

function 유효한만료(expires: string | undefined): boolean {
  return !!expires && /^\d+$/.test(expires) && Number(expires) >= Date.now();
}

function 서명일치(본문: string, signature: string | undefined, key: string): boolean {
  if (!signature || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const expected = sign(본문, key);
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

/**
 * 세션 쿠키를 발급한다. 서명 키를 쓸 수 없으면 발급하지 않고 false 를 돌려준다.
 *
 * @param username 로그인한 계정 이름. 생략하면 데모 계정.
 * @param userId DB 를 쓸 때의 `users.id`. 로컬 저장 모드에서는 생략한다.
 */
export async function createSession(username: string = DEMO_USERNAME, userId?: string): Promise<boolean> {
  const secret = resolveSecret();
  if (!secret.usable) return false;
  const expires = String(Date.now() + 8 * 60 * 60 * 1000);
  const 본문 = `${expires}.${encodeURIComponent(username)}.${encodeURIComponent(userId ?? '')}`;
  (await cookies()).set(COOKIE, `${본문}.${sign(본문, secret.key)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 8 * 60 * 60,
    secure: process.env.NODE_ENV === 'production',
  });
  return true;
}

export async function clearSession() { (await cookies()).delete(COOKIE); }
