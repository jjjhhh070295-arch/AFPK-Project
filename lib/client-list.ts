/**
 * 고객 목록의 요약·정렬 (로드맵 C2·C3 · 10쪽).
 *
 * 화면이 아니라 여기서 계산한다 — 정렬은 **원본 숫자**로 하고, 반올림은 표시 단계에서만
 * 한다. 미입력은 0 이 아니라 「미입력」이다.
 */

import type { ClientRecord } from './plan';
import { 금융자산합계, 순자산, 총자산, 구성원수, 솔로인가 } from './household/types';
import { goalLabel, selectedGoals } from './goals';

export type 고객요약 = {
  client: ClientRecord;
  id: string;
  이름: string;
  /** 1인 / 부부 */
  가구: string;
  /** 선택한 목표 요약 */
  목표: string;
  /**
   * 총자산·순자산·금융자산 (원). 등록한 자산이 없으면 **null = 미입력**이다.
   * 0 으로 바꾸지 않는다 — 「자산이 없다」와 「아직 입력하지 않았다」는 다르다.
   */
  총자산: number | null;
  순자산: number | null;
  금융자산: number | null;
  /** 실제 상담일. 기록이 없으면 null (수정일로 대신 쓰지 않는다) */
  상담일: string | null;
  수정일: string;
  isExample: boolean;
  submissionCase: boolean;
  /** 자산 항목을 몇 건 등록했는지 — 「입력된 금융자산」처럼 범위를 밝히는 데 쓴다 */
  자산건수: number;
};

export function 고객요약만들기(client: ClientRecord): 고객요약 {
  const h = client.household;
  const 자산있음 = h.assets.length > 0;
  const 선택 = selectedGoals(client.goals);
  const 앞 = 선택.slice(0, 3).map(goalLabel).join(' · ');
  const 나머지 = 선택.length - 3;
  return {
    client,
    id: client.id,
    이름: client.name,
    가구: 솔로인가(h) ? '1인' : `${구성원수(h)}인`,
    목표: 선택.length === 0 ? '선택한 목표 없음' : 나머지 > 0 ? `${앞} +${나머지}` : 앞,
    총자산: 자산있음 ? 총자산(h) : null,
    순자산: 자산있음 || h.liabilities.length > 0 ? 순자산(h) : null,
    금융자산: 자산있음 ? 금융자산합계(h) : null,
    상담일: client.lastConsultedAt,
    수정일: client.updatedAt,
    isExample: client.isExample,
    submissionCase: client.submissionCase,
    자산건수: h.assets.length,
  };
}

export type 정렬키 = '가나다' | '총자산내림' | '총자산오름' | '순자산내림' | '순자산오름' | '상담일';

export const 정렬라벨: Record<정렬키, string> = {
  가나다: '가나다 순',
  총자산내림: '총자산 많은 순',
  총자산오름: '총자산 적은 순',
  순자산내림: '순자산 많은 순',
  순자산오름: '순자산 적은 순',
  상담일: '최근 상담일 순',
};

/** 한국어 정렬 — `localeCompare('ko')` 를 쓴다. 코드포인트 순서가 아니다. */
const 한국어 = (a: string, b: string) => a.localeCompare(b, 'ko-KR');

/** 미입력(null)은 어느 방향으로 정렬하든 **뒤로** 보낸다. 0 으로 취급하지 않는다. */
function 숫자비교(a: number | null, b: number | null, 내림: boolean): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return 내림 ? b - a : a - b;
}

function 날짜비교(a: string | null, b: string | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  // 실제 날짜값으로 비교한다 — 문자열 사전순이 아니다.
  return new Date(b).getTime() - new Date(a).getTime();
}

export function 고객정렬(목록: 고객요약[], 키: 정렬키): 고객요약[] {
  const out = [...목록];
  switch (키) {
    case '가나다':
      return out.sort((a, b) => 한국어(a.이름, b.이름));
    case '총자산내림':
      return out.sort((a, b) => 숫자비교(a.총자산, b.총자산, true) || 한국어(a.이름, b.이름));
    case '총자산오름':
      return out.sort((a, b) => 숫자비교(a.총자산, b.총자산, false) || 한국어(a.이름, b.이름));
    case '순자산내림':
      return out.sort((a, b) => 숫자비교(a.순자산, b.순자산, true) || 한국어(a.이름, b.이름));
    case '순자산오름':
      return out.sort((a, b) => 숫자비교(a.순자산, b.순자산, false) || 한국어(a.이름, b.이름));
    case '상담일':
      return out.sort((a, b) => 날짜비교(a.상담일, b.상담일) || 한국어(a.이름, b.이름));
  }
}

/** 검색 — 이름·고객번호·메모·목표를 본다. */
export function 고객검색(목록: 고객요약[], query: string): 고객요약[] {
  const q = query.trim().toLowerCase();
  if (q === '') return 목록;
  return 목록.filter(r => `${r.이름} ${r.id} ${r.client.notes} ${r.목표}`.toLowerCase().includes(q));
}

/**
 * 제출 사례 고정 카드와 일반 목록을 나눈다.
 *
 * 고정 카드는 검색·정렬과 **분리**해서 유지하고, 목록에서는 **중복 제거**한다
 * (로드맵 C2 완료 조건).
 */
export function 목록나누기(목록: 고객요약[]): { 고정: 고객요약 | null; 나머지: 고객요약[] } {
  const 고정 = 목록.find(r => r.submissionCase) ?? null;
  return { 고정, 나머지: 고정 ? 목록.filter(r => r.id !== 고정.id) : 목록 };
}

/** 만원 단위 표시. 미입력은 「미입력」이다. */
export function 만원칸(원: number | null): string {
  if (원 === null) return '미입력';
  return `${Math.round(원 / 10_000).toLocaleString('ko-KR')}만원`;
}

/** 날짜 표시. 기록이 없으면 「기록 없음」. */
export function 날짜칸(iso: string | null): string {
  if (!iso) return '기록 없음';
  return new Date(iso).toLocaleDateString('ko-KR');
}

/**
 * 금융자산 라벨 — 등록한 항목이 부족하면 범위를 정확히 밝힌다 (10쪽).
 * 예: 「입력된 금융자산 2건」.
 */
export function 금융자산라벨(요약: 고객요약): string {
  if (요약.금융자산 === null) return '금융자산 미입력';
  return `입력된 금융자산 ${요약.자산건수}건`;
}
