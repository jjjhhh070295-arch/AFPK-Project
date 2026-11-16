/**
 * 홈 화면의 **「나의 재무설계 시작하기」가 고객 목록으로 간다** — 재발 방지.
 *
 * 전에는 로그인 상태에서 `/clients/new`(빈 등록 폼)로 보냈다. 이미 등록한 고객이
 * 있어도 등록 화면이 먼저 떠서, 이어서 하려면 뒤로 가야 했다.
 *
 * 규칙은 셋이다.
 *
 * 1. 로그인 상태 → `/clients`
 * 2. 로그인 전 → `/login`, 로그인 뒤에는 `app/actions.ts` 의 `login` 이 이미
 *    `/clients` 로 보내므로 같은 자리로 돌아온다.
 * 3. 「예시 고객 살펴보기」(`/demo`)는 로그인과 무관하게 그대로다.
 *
 * 테스트 환경에 DOM 이 없어 렌더 대신 소스에서 확인한다 —
 * `helpers/screen-text.ts` 머리말과 같은 이유다.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DEMO_PATH } from '../demo';
import { 루트, 주석뗀소스 } from './helpers/screen-text';

const 읽기 = (상대: string) => 주석뗀소스(readFileSync(resolve(루트, 상대), 'utf8'));

const 홈 = 읽기('app/page.tsx');
const 액션 = 읽기('app/actions.ts');
const 헤더 = 읽기('components/portal/Header.tsx');

/** `<Link …>글자</Link>` 하나를 글자로 찾아 그 태그를 통째로 돌려준다. */
function 링크(소스: string, 글자: string): string {
  const 끝 = 소스.indexOf(글자);
  expect(끝, `「${글자}」 를 찾지 못했습니다`).toBeGreaterThan(-1);
  const 시작 = 소스.lastIndexOf('<Link', 끝);
  expect(시작).toBeGreaterThan(-1);
  return 소스.slice(시작, 끝 + 글자.length);
}

describe('홈 「나의 재무설계 시작하기」', () => {
  const 버튼 = 링크(홈, '나의 재무설계 시작하기');

  it('로그인 상태면 고객 목록으로 간다', () => {
    expect(버튼).toContain("'/clients'");
  });

  it('신규 등록 화면으로 보내지 않는다', () => {
    expect(버튼).not.toContain('/clients/new');
  });

  it('로그인 전에는 로그인 화면으로 보낸다', () => {
    expect(버튼).toContain("'/login'");
    expect(버튼).toContain('session');
  });

  it('로그인 뒤 이동 경로가 고객 목록이라 같은 자리로 돌아온다', () => {
    expect(액션).toContain("redirect('/clients')");
  });
});

describe('같은 화면의 다른 이동 경로', () => {
  it('「예시 고객 살펴보기」는 그대로 예시 고객 화면이다', () => {
    expect(링크(홈, '예시 고객 살펴보기')).toContain('DEMO_PATH');
    expect(DEMO_PATH).toBe('/demo');
  });

  it('아래쪽 「고객 목록 열기」도 고객 목록으로 간다', () => {
    expect(홈).toContain("session ? '/clients' : DEMO_PATH");
  });

  it('머리말 메뉴의 「고객 목록」도 같은 경로다', () => {
    expect(링크(헤더, '고객 목록')).toContain('"/clients"');
  });

  it('홈 화면 어디에도 등록 화면으로 바로 보내는 링크가 없다', () => {
    expect(홈).not.toContain('/clients/new');
  });
});
