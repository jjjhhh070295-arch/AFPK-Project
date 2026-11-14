/**
 * 은퇴 설계 계약 (로드맵 8쪽).
 *
 * 왜 따로 두는가: `lib/calc/retirement.ts` 는 엑셀 v4 의 뒤를 이어 「남편 은퇴 → 90세」
 * 한 줄기를 연 단위로 굴리는 시뮬레이터다. 로드맵 8쪽은 그와 별개로
 *
 *   각 월 순지출   = 생활비 + 별도 주거·부채·목표 비용 − 근로·연금·기타 유입
 *   각 월 금융자산 = 직전 월 금융자산 × (1 + 월 수익률) − 순지출
 *   필요 시작자금  = 기간 중 자산이 음수가 되지 않는 **최소** 초기 금융자산
 *   부족액         = max(0, 필요 시작자금 − 은퇴시점 사용 가능한 금융자산)
 *
 * 를 요구한다. 이 파일이 그 계약을 **월 단위로** 구현하고, 구성원별 은퇴·연금 개시를
 * 각각 사건으로 처리한다.
 *
 * 명목/실질을 섞지 않는다: 이 모듈은 **전부 명목**으로 계산하고, 실질 환산은
 * 돌려주는 값에 따로 담는다.
 */

import { 만나이계산, type HouseholdPlanInput, type Member, type PensionEntry } from './types';
import { policyProfile } from './policy';

export type 구성원사건 = {
  memberId: string;
  표시명: string;
  /** 기준일의 만 나이. 없으면 null — 「입력 필요」 */
  만나이: number | null;
  은퇴나이: number | null;
  /** 은퇴 연도. 나이가 없으면 null */
  은퇴연도: number | null;
  /** 기준일보다 앞선 은퇴 연도 — 이미 은퇴한 고객 */
  이미은퇴: boolean;
  /** 공적연금 개시 나이·연도 (가장 이른 것) */
  연금개시나이: number | null;
  연금개시연도: number | null;
  /** 은퇴 ~ 연금 개시 사이 소득 공백(년). 공백이 없으면 0 */
  공백연수: number | null;
  /** 연금 월 수령액 합계 (확인된 값만). 하나도 없으면 null = 「연금 미확인」 */
  연금월액: number | null;
  연금확인: '확인' | '일부확인' | '미확인';
  /** 계산할 수 없는 이유 */
  입력필요: string[];
};

const 공적연금: PensionEntry['kind'][] = ['국민연금', '공무원연금', '사학연금', '군인연금'];

function 공적연금개시(m: Member): { 나이: number | null; 항목: PensionEntry[] } {
  const 항목 = m.pensions.filter(p => 공적연금.includes(p.kind));
  const 나이들 = 항목.map(p => p.개시나이).filter((v): v is number => v !== null);
  return { 나이: 나이들.length === 0 ? null : Math.min(...나이들), 항목 };
}

/** 구성원별 은퇴·연금 개시를 각각 사건으로 만든다. */
export function 구성원사건만들기(h: HouseholdPlanInput): 구성원사건[] {
  const 기준연도 = Number(h.asOfDate.slice(0, 4));
  return h.members.map(m => {
    const 나이 = 만나이계산(m, h.asOfDate);
    const { 나이: 개시나이, 항목 } = 공적연금개시(m);
    const 은퇴연도 = 나이 !== null && m.은퇴나이 !== null ? 기준연도 + (m.은퇴나이 - 나이) : null;
    const 개시연도 = 나이 !== null && 개시나이 !== null ? 기준연도 + (개시나이 - 나이) : null;
    const 확인된 = 항목.filter(p => p.월수령액 !== null);
    const 입력필요: string[] = [];
    if (나이 === null) 입력필요.push('생년월 또는 만 나이');
    if (m.은퇴나이 === null) 입력필요.push('은퇴 나이');
    if (개시나이 === null) 입력필요.push('연금 개시 나이');
    return {
      memberId: m.memberId,
      표시명: m.표시명,
      만나이: 나이,
      은퇴나이: m.은퇴나이,
      은퇴연도,
      이미은퇴: 은퇴연도 !== null && 은퇴연도 <= 기준연도,
      연금개시나이: 개시나이,
      연금개시연도: 개시연도,
      공백연수: 은퇴연도 !== null && 개시연도 !== null ? Math.max(0, 개시연도 - 은퇴연도) : null,
      연금월액: 확인된.length === 0 ? null : 확인된.reduce((n, p) => n + (p.월수령액 ?? 0), 0),
      연금확인: 확인된.length === 0 ? '미확인' : 확인된.length === 항목.length ? '확인' : '일부확인',
      입력필요,
    };
  });
}

/** 가구 전체의 은퇴 시작 시점 — 가장 먼저 은퇴하는 구성원 기준. */
export function 가구은퇴시작(사건들: 구성원사건[]): number | null {
  const 연도들 = 사건들.map(e => e.은퇴연도).filter((v): v is number => v !== null);
  return 연도들.length === 0 ? null : Math.min(...연도들);
}

/** 가구 전체의 연금 공백 — 모든 구성원의 연금이 개시될 때까지. */
export function 가구연금공백(사건들: 구성원사건[]): { 시작: number; 끝: number; 연수: number } | null {
  const 은퇴 = 가구은퇴시작(사건들);
  const 개시들 = 사건들.map(e => e.연금개시연도);
  if (은퇴 === null || 개시들.some(v => v === null)) return null;
  const 마지막개시 = Math.max(...(개시들 as number[]));
  return { 시작: 은퇴, 끝: 마지막개시, 연수: Math.max(0, 마지막개시 - 은퇴) };
}

// ---------------------------------------------------------------------------
// 월 단위 계약
// ---------------------------------------------------------------------------

export type 월흐름 = {
  /** 기준일로부터의 월 번호 (0 = 시작 달) */
  월: number;
  연도: number;
  /** 생활비 + 별도 주거·부채·목표 비용 */
  지출: number;
  /** 근로 + 연금 + 기타 유입 */
  유입: number;
  /** 순지출 = 지출 − 유입. 음수면 그 달에 남는다 */
  순지출: number;
};

export type 시작자금결과 = {
  /** 기간 중 자산이 음수가 되지 않는 최소 초기 금융자산 (명목) */
  필요시작자금: number;
  /** 필요액을 결정한 달 (가장 빡빡한 시점) */
  결정월: number;
  /** 월 수익률 */
  월수익률: number;
  /** 월별 누적 현재가치 — 검산용 */
  누적현가: number[];
};

/**
 * 필요 시작자금 — 기간 중 자산이 **한 번도** 음수가 되지 않는 최소 초기 금융자산.
 *
 * `자산추이` 의 점화식과 **같은 시점 규칙**을 쓴다: 그 달 수익을 먼저 얹고 순지출을 뺀다.
 *   자산_t = A(1+r)^(t+1) − Σ_{k≤t} 순지출_k (1+r)^(t−k) ≥ 0
 *   ⟺ A ≥ Σ_{k≤t} 순지출_k / (1+r)^(k+1)   (모든 t)
 *   ⟺ A = max_t ( 순지출의 누적 현재가치 )
 *
 * 이분탐색이 아니라 닫힌 형태다 — 같은 결과를 더 정확하게 준다. 할인 지수를 점화식과
 * 맞추지 않으면 필요액이 한 달치만큼 과대·과소해진다.
 */
export function 필요시작자금(흐름: 월흐름[], 연수익률: number): 시작자금결과 {
  const r = 연수익률 / 12;
  let 누적 = 0;
  let 최대 = 0;
  let 결정월 = 0;
  const 누적현가: number[] = [];
  흐름.forEach((m, i) => {
    누적 += m.순지출 / Math.pow(1 + r, i + 1);
    누적현가.push(누적);
    if (누적 > 최대) {
      최대 = 누적;
      결정월 = i;
    }
  });
  return { 필요시작자금: Math.max(0, 최대), 결정월, 월수익률: r, 누적현가 };
}

/** 부족액 = max(0, 필요 시작자금 − 은퇴시점 사용 가능한 금융자산) */
export function 부족액계산(필요: number, 가용금융자산: number): number {
  return Math.max(0, 필요 - 가용금융자산);
}

/**
 * 월 금융자산 추이 — 계약 그대로 굴린다.
 * `자산_t = 자산_{t−1} × (1 + 월수익률) − 순지출_t`
 */
export function 자산추이(초기자산: number, 흐름: 월흐름[], 연수익률: number): { 월: number; 연도: number; 기말: number }[] {
  const r = 연수익률 / 12;
  let 잔액 = 초기자산;
  return 흐름.map(m => {
    잔액 = 잔액 * (1 + r) - m.순지출;
    return { 월: m.월, 연도: m.연도, 기말: 잔액 };
  });
}

/** 자산이 처음으로 음수가 되는 달. 끝까지 버티면 null. */
export function 소진월(추이: { 월: number; 기말: number }[]): number | null {
  const 첫 = 추이.find(r => r.기말 < 0);
  return 첫 ? 첫.월 : null;
}

// ---------------------------------------------------------------------------
// 가구 월 흐름 만들기
// ---------------------------------------------------------------------------

export type 흐름가정 = {
  /** 은퇴 후 월 생활비 (시작 시점 명목) */
  월생활비: number;
  /** 은퇴 후에도 계속 나가는 월 주거비 (시작 시점 명목) */
  월주거비: number;
  /** 월 부채 상환 */
  월부채: number;
  /** 물가상승률 (연) */
  물가상승률: number;
  /** 시뮬레이션 종료 나이 기준 개월 수 */
  개월수: number;
  /** 시작 연도 */
  시작연도: number;
  /** 구성원별 근로소득 — 은퇴 전까지 */
  근로: { memberId: string; 월액: number; 종료연도: number | null }[];
  /** 구성원별 연금 — 개시 연도부터 */
  연금: { memberId: string; 월액: number; 개시연도: number | null }[];
};

/**
 * 은퇴 설계용 월 흐름을 만든다.
 *
 * - 생활비·주거비는 물가로 늘린다 (명목).
 * - 연금은 개시 연도부터 들어오고, 개시 후 물가만큼 오른다고 본다 (실질 유지).
 * - 근로소득은 해당 구성원의 은퇴 연도까지만 남는다 — **한 명이 먼저 은퇴해도
 *   다른 구성원의 소득은 그 사람의 은퇴까지 유지된다.**
 */
export function 월흐름만들기(가정: 흐름가정): 월흐름[] {
  const 월물가 = Math.pow(1 + 가정.물가상승률, 1 / 12) - 1;
  const out: 월흐름[] = [];
  for (let i = 0; i < 가정.개월수; i++) {
    const 연도 = 가정.시작연도 + Math.floor(i / 12);
    const 배수 = Math.pow(1 + 월물가, i);
    const 지출 = (가정.월생활비 + 가정.월주거비 + 가정.월부채) * 배수;
    const 근로 = 가정.근로
      .filter(w => w.종료연도 === null || 연도 < w.종료연도)
      .reduce((n, w) => n + w.월액 * 배수, 0);
    const 연금 = 가정.연금
      .filter(p => p.개시연도 !== null && 연도 >= p.개시연도)
      .reduce((n, p) => n + p.월액 * 배수, 0);
    const 유입 = 근로 + 연금;
    out.push({ 월: i, 연도, 지출, 유입, 순지출: 지출 - 유입 });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 한 번에 — 가구 모델에서 은퇴 결과 만들기
// ---------------------------------------------------------------------------

export type 가구은퇴결과 = {
  사건: 구성원사건[];
  은퇴시작연도: number | null;
  연금공백: { 시작: number; 끝: number; 연수: number } | null;
  필요시작자금: number | null;
  부족액: number | null;
  소진연도: number | null;
  상태: '계산완료' | '입력필요';
  입력필요: string[];
  /** 「연금 미확인」 조건부 결과인지 */
  연금미확인: boolean;
};

export type 가구은퇴입력 = {
  /** 은퇴 후 월 생활비 (명목, 은퇴 시작 시점) */
  월생활비: number | null;
  월주거비: number;
  월부채: number;
  /** 은퇴 시점에 쓸 수 있는 금융자산 (명목) */
  가용금융자산: number | null;
  /** 명목 수익률 */
  수익률: number;
  /** 은퇴 전 구성원별 월 실수령 근로소득 */
  근로: { memberId: string; 월액: number }[];
};

export function 가구은퇴계산(h: HouseholdPlanInput, 입력: 가구은퇴입력): 가구은퇴결과 {
  const profile = policyProfile(h.policyProfileId);
  const 물가 = profile.가정.물가상승률?.값 ?? 0.02;
  const 종료나이 = profile.가정.시뮬레이션종료나이?.값 ?? 90;
  const 사건 = 구성원사건만들기(h);
  const 은퇴시작 = 가구은퇴시작(사건);
  const 공백 = 가구연금공백(사건);

  const 부족입력 = [
    ...사건.flatMap(e => e.입력필요.map(v => `${e.표시명} ${v}`)),
    ...(입력.월생활비 === null ? ['은퇴 후 월 생활비'] : []),
    ...(입력.가용금융자산 === null ? ['은퇴 시점 금융자산'] : []),
  ];
  const 연금미확인 = 사건.some(e => e.연금확인 === '미확인');

  if (은퇴시작 === null || 입력.월생활비 === null || 입력.가용금융자산 === null) {
    return {
      사건,
      은퇴시작연도: 은퇴시작,
      연금공백: 공백,
      필요시작자금: null,
      부족액: null,
      소진연도: null,
      상태: '입력필요',
      입력필요: 부족입력,
      연금미확인,
    };
  }

  // 종료 시점: 가장 어린 구성원이 종료 나이에 닿을 때까지 본다 (솔로는 본인).
  const 남은개월 = Math.max(
    ...사건.map(e => {
      const 나이 = e.만나이;
      if (나이 === null || e.은퇴연도 === null) return 0;
      // 은퇴 시작 연도부터 종료 나이까지
      const 종료연도 = Number(h.asOfDate.slice(0, 4)) + (종료나이 - 나이);
      return Math.max(0, (종료연도 - 은퇴시작) * 12);
    }),
    12,
  );

  const 흐름 = 월흐름만들기({
    월생활비: 입력.월생활비,
    월주거비: 입력.월주거비,
    월부채: 입력.월부채,
    물가상승률: 물가,
    개월수: 남은개월,
    시작연도: 은퇴시작,
    근로: 입력.근로.map(w => {
      const e = 사건.find(x => x.memberId === w.memberId);
      return { memberId: w.memberId, 월액: w.월액, 종료연도: e?.은퇴연도 ?? null };
    }),
    연금: 사건.map(e => ({ memberId: e.memberId, 월액: e.연금월액 ?? 0, 개시연도: e.연금개시연도 })),
  });

  const 필요 = 필요시작자금(흐름, 입력.수익률);
  const 추이 = 자산추이(입력.가용금융자산, 흐름, 입력.수익률);
  const 소진 = 소진월(추이);

  return {
    사건,
    은퇴시작연도: 은퇴시작,
    연금공백: 공백,
    필요시작자금: Math.round(필요.필요시작자금),
    부족액: Math.round(부족액계산(필요.필요시작자금, 입력.가용금융자산)),
    소진연도: 소진 === null ? null : 은퇴시작 + Math.floor(소진 / 12),
    상태: '계산완료',
    입력필요: 부족입력,
    연금미확인,
  };
}
