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

export const SESSION_SETUP_MESSAGE =
  `서버 설정 필요 — 세션 서명 키(${SESSION_SECRET_ENV})가 등록되지 않았거나 ${MIN_SESSION_SECRET_LENGTH}자 미만입니다. ` +
  '배포 환경변수에 32바이트 이상의 임의 문자열을 등록한 뒤 다시 시도해 주세요. ' +
  '만드는 방법: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"';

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

export async function getSession() {
  // 쿠키를 먼저 읽는다 — 서명 키 상태와 무관하게 `cookies()` 를 거쳐야 이 페이지가
  // 동적 렌더로 남는다. 키를 먼저 보고 빠져나가면 빌드 시점에 정적으로 굳어
  // 런타임에 키를 넣어도 반영되지 않는다.
  const token = (await cookies()).get(COOKIE)?.value;
  const secret = resolveSecret();
  if (!secret.usable) return null;
  if (!token) return null;
  const [expires, signature] = token.split('.');
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return null;
  const expected = sign(expires, secret.key);
  if (!/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  return { name: '데모 플래너', username: DEMO_USERNAME };
}

/** 세션 쿠키를 발급한다. 서명 키를 쓸 수 없으면 발급하지 않고 false 를 돌려준다. */
export async function createSession(): Promise<boolean> {
  const secret = resolveSecret();
  if (!secret.usable) return false;
  const expires = String(Date.now() + 8 * 60 * 60 * 1000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires, secret.key)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 8 * 60 * 60,
    secure: process.env.NODE_ENV === 'production',
  });
  return true;
}

export async function clearSession() { (await cookies()).delete(COOKIE); }
