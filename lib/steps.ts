/**
 * `?step=` 파라미터 ↔ 화면 인덱스.
 *
 * ---------------------------------------------------------------------------
 * 기존 링크를 깨지 않는다
 * ---------------------------------------------------------------------------
 * `?step=` 값은 **옛 화면 순서**(AI 상담 0 … 내 리포트 5)를 그대로 쓴다.
 * 3차에서 「자산배분」 화면이 실행·점검과 내 리포트 **사이에** 들어갔지만,
 * `?step=5` 는 여전히 내 리포트를 열어야 한다. 그래서 파라미터는 화면 배열의
 * 인덱스가 아니라 `레거시순서` 의 자리로 읽고, 새 화면에는 뒤 번호(6)를 준다.
 *
 * `components/portal/ClientEditor.tsx` 가 등록 직후 보내는 `?step=1`(재무정보)도
 * 같은 규약이다. 범위를 벗어나거나 숫자가 아니면 첫 화면으로 둔다.
 *
 * `PersonaPreview` 와 테스트가 같은 함수를 쓰도록 계산 쪽에 둔다 —
 * React·Next 를 끌어오지 않는 순수 함수다.
 */

import { steps, type ScreenKey } from '../components/screens/previewData';

/** 화면 배열(= 메뉴·사이드바 표시 순서)의 길이 */
export const STEP_COUNT = steps.length;

/** `?step=` 번호 순서. **바꾸면 기존 링크가 다른 화면을 연다.** */
export const 레거시순서: readonly ScreenKey[] = [
  'chat',       // 0
  'info',       // 1
  'dashboard',  // 2
  'compare',    // 3
  'execution',  // 4
  'report',     // 5 — 자산배분이 끼어들어도 그대로 리포트다
  'allocation', // 6 — 3차에서 추가된 화면
];

/** 화면 키 → 표시 순서 인덱스 */
export function indexOfKey(key: ScreenKey): number {
  const i = steps.findIndex(s => s.키 === key);
  return i < 0 ? 0 : i;
}

/** `?step=` → 표시 순서 인덱스 */
export function stepFromParam(raw: string | null | undefined): number {
  if (raw === null || raw === undefined || !/^\d+$/.test(raw)) return 0;
  const n = Number(raw);
  const key = 레거시순서[n];
  return key ? indexOfKey(key) : 0;
}

/** 표시 순서 인덱스 → `?step=` 번호. 링크를 만들 때 쓴다. */
export function paramForStep(index: number): number {
  const meta = steps[index];
  if (!meta) return 0;
  const n = 레거시순서.indexOf(meta.키);
  return n < 0 ? 0 : n;
}
