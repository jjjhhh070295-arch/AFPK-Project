/**
 * 세션 서명 키 정책 — `LIFEPLAN_SESSION_SECRET`.
 *
 * 없거나 빈 문자열이거나 32자 미만이면
 * - 개발 모드: 임시 임의 키 + 콘솔 경고
 * - 운영(production): 로그인을 막고 「서버 설정 필요」 안내
 *
 * `lib/auth.ts` 의 `getSession`·`createSession` 은 `next/headers` 의 `cookies()` 를
 * 쓰므로 여기서는 쿠키를 타지 않는 순수 함수(`checkSessionSecret`·`resolveSecret`·
 * `sessionSetupError`)만 검사한다. 세 함수가 정책 전부를 결정한다.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  MIN_SESSION_SECRET_LENGTH,
  SESSION_SECRET_ENV,
  SESSION_SETUP_MESSAGE,
  checkSessionSecret,
  resolveSecret,
  secretWarning,
  sessionSetupError,
} from '../auth';

const 정상키 = 'a'.repeat(64);
const 딱32자 = 'b'.repeat(MIN_SESSION_SECRET_LENGTH);
const 짧은키 = 'c'.repeat(MIN_SESSION_SECRET_LENGTH - 1);

type Runtime = typeof globalThis & { lifeplanSessionKey?: string; lifeplanSessionWarned?: boolean };
const runtime = globalThis as Runtime;

const 환경 = process.env as Record<string, string | undefined>;
let 원본키: string | undefined;
let 원본모드: string | undefined;

beforeEach(() => {
  원본키 = 환경[SESSION_SECRET_ENV];
  원본모드 = 환경.NODE_ENV;
  // 개발 모드 임시 키와 "한 번만 경고" 플래그를 테스트마다 초기화한다.
  delete runtime.lifeplanSessionKey;
  delete runtime.lifeplanSessionWarned;
});

afterEach(() => {
  if (원본키 === undefined) delete 환경[SESSION_SECRET_ENV];
  else 환경[SESSION_SECRET_ENV] = 원본키;
  if (원본모드 === undefined) delete 환경.NODE_ENV;
  else 환경.NODE_ENV = 원본모드;
  vi.restoreAllMocks();
});

describe('checkSessionSecret — 값 판정', () => {
  it('없으면 missing', () => {
    expect(checkSessionSecret(undefined)).toEqual({ ok: false, reason: 'missing', length: 0 });
    expect(checkSessionSecret(null)).toEqual({ ok: false, reason: 'missing', length: 0 });
  });

  it('빈 문자열과 공백만 있는 값도 missing', () => {
    expect(checkSessionSecret('')).toEqual({ ok: false, reason: 'missing', length: 0 });
    expect(checkSessionSecret('   ')).toEqual({ ok: false, reason: 'missing', length: 0 });
    expect(checkSessionSecret('\n\t ')).toEqual({ ok: false, reason: 'missing', length: 0 });
  });

  it('32자 미만이면 short — 길이를 함께 알려준다', () => {
    expect(checkSessionSecret(짧은키)).toEqual({ ok: false, reason: 'short', length: 31 });
    expect(checkSessionSecret('short')).toEqual({ ok: false, reason: 'short', length: 5 });
  });

  it('공백을 떼고 길이를 센다 — 줄바꿈으로 길이를 채울 수 없다', () => {
    expect(checkSessionSecret(`  ${짧은키}  \n`)).toEqual({ ok: false, reason: 'short', length: 31 });
  });

  it('딱 32자는 통과한다 (경계값)', () => {
    expect(checkSessionSecret(딱32자)).toEqual({ ok: true, key: 딱32자 });
  });

  it('통과한 값은 공백을 뗀 문자열이다', () => {
    expect(checkSessionSecret(` ${정상키}\n`)).toEqual({ ok: true, key: 정상키 });
  });
});

describe('resolveSecret — 개발 모드', () => {
  it('키가 없으면 임시 임의 키를 쓰고 콘솔에 경고한다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const state = resolveSecret(undefined, false);
    expect(state).toMatchObject({ usable: true, temporary: true });
    expect(state.usable && state.key).toMatch(/^[a-f0-9]{64}$/);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain(SESSION_SECRET_ENV);
  });

  it('32자 미만도 임시 키로 바꾸고 짧다는 사실을 경고에 담는다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveSecret(짧은키, false)).toMatchObject({ usable: true, temporary: true });
    expect(warn.mock.calls[0]![0]).toContain('31자');
  });

  it('임시 키는 프로세스 안에서 같은 값을 유지한다 — 호출마다 세션이 깨지지 않게', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const a = resolveSecret(undefined, false);
    const b = resolveSecret(undefined, false);
    expect(a.usable && b.usable && a.key).toBe(b.usable && b.key);
  });

  it('경고는 한 번만 띄운다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    resolveSecret(undefined, false);
    resolveSecret(undefined, false);
    resolveSecret(짧은키, false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('정상 키가 있으면 경고하지 않고 그 값을 쓴다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveSecret(정상키, false)).toEqual({ usable: true, key: 정상키, temporary: false });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('resolveSecret — 운영(production)', () => {
  it('키가 없으면 쓸 수 없는 상태 — 임시 키를 만들지 않는다', () => {
    expect(resolveSecret(undefined, true)).toEqual({ usable: false, reason: 'missing' });
    expect(resolveSecret('', true)).toEqual({ usable: false, reason: 'missing' });
    expect(resolveSecret('   ', true)).toEqual({ usable: false, reason: 'missing' });
    expect(runtime.lifeplanSessionKey).toBeUndefined();
  });

  it('32자 미만이면 쓸 수 없는 상태', () => {
    expect(resolveSecret(짧은키, true)).toEqual({ usable: false, reason: 'short' });
  });

  it('32자 이상이면 그 키로 서명한다', () => {
    expect(resolveSecret(딱32자, true)).toEqual({ usable: true, key: 딱32자, temporary: false });
    expect(resolveSecret(정상키, true)).toEqual({ usable: true, key: 정상키, temporary: false });
  });
});

describe('sessionSetupError — 로그인 화면에 띄우는 안내', () => {
  it('운영에서 키가 없으면 「서버 설정 필요」 안내를 돌려준다', () => {
    환경.NODE_ENV = 'production';
    delete 환경[SESSION_SECRET_ENV];
    expect(sessionSetupError()).toBe(SESSION_SETUP_MESSAGE);
    expect(SESSION_SETUP_MESSAGE).toContain('서버 설정 필요');
    // 화면 문구에는 설정 이름·명령을 적지 않는다 (개발자용 문구 금지 귀칙).
    // 운영자용 기술 안내는 서버 콘솔 경고가 단는다.
    expect(SESSION_SETUP_MESSAGE).not.toContain(SESSION_SECRET_ENV);
    expect(SESSION_SETUP_MESSAGE).not.toContain('환경변수');
    expect(secretWarning({ ok: false, reason: 'missing', length: 0 })).toContain(SESSION_SECRET_ENV);
  });

  it('운영에서 키가 짧아도 같은 안내', () => {
    환경.NODE_ENV = 'production';
    환경[SESSION_SECRET_ENV] = 짧은키;
    expect(sessionSetupError()).toBe(SESSION_SETUP_MESSAGE);
  });

  it('운영에서 정상 키가 있으면 null', () => {
    환경.NODE_ENV = 'production';
    환경[SESSION_SECRET_ENV] = 정상키;
    expect(sessionSetupError()).toBeNull();
  });

  it('개발 모드는 키가 없어도 null — 로컬 미리보기는 계속 된다', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    환경.NODE_ENV = 'development';
    delete 환경[SESSION_SECRET_ENV];
    expect(sessionSetupError()).toBeNull();
  });
});

describe('secretWarning — 경고 문구', () => {
  it('없을 때와 짧을 때를 구분해 적는다', () => {
    expect(secretWarning({ ok: false, reason: 'missing', length: 0 })).toContain('설정되지 않았습니다');
    expect(secretWarning({ ok: false, reason: 'short', length: 10 })).toContain('10자');
  });

  it('운영에서는 로그인이 막힌다는 사실을 함께 알린다', () => {
    expect(secretWarning({ ok: false, reason: 'missing', length: 0 })).toContain('로그인이 막힙니다');
  });
});
