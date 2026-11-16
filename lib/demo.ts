/**
 * 공개 예시 경로 — 심사위원 동선.
 *
 * 로그인 없이 예시 고객(김OO 부부, `LP-2026-0004`)의 재무설계 6단계를 **읽기 전용**으로 연다.
 * 저장은 하지 않는다: 단계 이동·슬라이더·노후 패널·재무목표 표시·인쇄는 모두 되지만
 * 변경은 메모리에만 남고 새로고침하면 초기값으로 돌아온다.
 *
 * - 고객 목록(`/clients`)·등록·수정, 시세 조회 API 는 로그인을 그대로 유지한다.
 * - `localStorage` 를 읽지도 쓰지도 않는다. 플래너가 저장해 둔 자료와 섞이지 않는다.
 */

import { EXAMPLE_CLIENT_ID } from './client-migrate';

/** 공개 예시 경로. `/clients/*` 밖에 있어야 로그인 게이트를 타지 않는다. */
export const DEMO_PATH = '/demo';
export const DEMO_CLIENT_ID = EXAMPLE_CLIENT_ID;
export const DEMO_BADGE = '예시 고객 · 읽기 전용 데모';
export const DEMO_NOTE =
  '로그인 없이 보는 예시 고객 화면입니다. 값을 바꿔 결과를 확인할 수 있지만 저장되지 않습니다 — 새로고침하면 초기값으로 돌아옵니다. 예비부부와 독신 사례를 바꿔 볼 수 있고, 그 전환은 저장된 고객 자료를 읽거나 바꾸지 않습니다.';
