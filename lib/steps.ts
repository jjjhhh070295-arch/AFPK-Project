/**
 * `?step=` 파라미터 ↔ 화면 인덱스.
 *
 * 값은 **화면 인덱스**다 — 0 = 1단계 AI 상담 … 5 = 6단계 내 리포트.
 * `components/portal/ClientEditor.tsx` 가 등록 직후 보내는 `?step=1`(재무정보)과
 * 같은 규약을 유지한다. 범위를 벗어나거나 숫자가 아니면 첫 화면으로 둔다.
 *
 * `PersonaPreview` 와 테스트가 같은 함수를 쓰도록 계산 쪽에 둔다 —
 * React·Next 를 끌어오지 않는 순수 함수다.
 */

import { steps } from '../components/screens/previewData';

export const STEP_COUNT = steps.length;

export function stepFromParam(raw: string | null | undefined): number {
  if (raw === null || raw === undefined || !/^\d+$/.test(raw)) return 0;
  const n = Number(raw);
  return n >= 0 && n < STEP_COUNT ? n : 0;
}
