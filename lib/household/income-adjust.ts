/**
 * 연봉 조정 (로드맵 A5 · 7쪽).
 *
 * - 솔로 가구는 **본인 기준**, 부부는 **합산이 기본**이다.
 * - 합산을 바꾸면 **기존 각자 세전 비율로** 변경분을 배분한다.
 * - 한 명이 0 이면 **0 을 유지한다** — 0 소득 배우자에게 급여를 임의로 만들지 않는다.
 * - 합산이 0 이면 배분할 비율이 없다. 「소득을 먼저 입력해 주세요」로 막는다.
 * - 세후는 기존 세후/세전 비율로 근사하고 **「비례 추정」**으로 표시한다.
 *   고객이 세후를 직접 고치면 추정 표시를 뗀다.
 * - 세전액이 없으면 **슬라이더를 만들지 않는다.**
 */

import { 아내세후, 남편세후 } from '../calc/income';
import { personaFromHousehold } from './project';
import { 구성원연세전, 구성원연실수령, 배우자, 본인, 솔로인가, type HouseholdPlanInput, type Member } from './types';

/** 화면에 보이는 소득이 어디서 왔는지. 근거 없는 금액은 만들지 않는다. */
export type 소득출처 = '직접입력' | '추정' | '미입력' | '영';

export type 소득칸 = {
  memberId: string;
  표시명: string;
  관계: Member['관계'];
  /** 연 세전. null = 미입력 */
  세전: number | null;
  /** 연 실수령. null = 미입력 */
  세후: number | null;
  /** 세후를 세전 비율로 근사했는지 */
  비례추정: boolean;
  출처: 소득출처;
  /** 추정일 때 계산 근거. 없으면 null */
  근거: string | null;
  /** false면 호봉표처럼 이 화면에서 금액을 덮어쓰지 않는다 */
  저장: boolean;
};

export type 소득조정상태 =
  | { 상태: '슬라이더없음'; 사유: string; 칸: 소득칸[] }
  | { 상태: '합산0'; 사유: string; 칸: 소득칸[] }
  | {
      상태: '가능';
      합산세전: number;
      합산세후: number | null;
      칸: 소득칸[];
      모드: '본인' | '합산';
      /** 교사 호봉 추정처럼 한 사람의 산식이 고정이면 합산 슬라이더를 움직이지 않는다. */
      합산슬라이더: boolean;
      슬라이더안내: string | null;
    };

function 칸기본(
  m: Member,
  세전: number | null,
  세후: number | null,
  출처: 소득출처,
  근거: string | null,
  비례추정: boolean,
  저장 = true,
): 소득칸 {
  return {
    memberId: m.memberId,
    표시명: m.표시명,
    관계: m.관계,
    세전,
    세후,
    비례추정,
    출처,
    근거,
    저장,
  };
}

export function 소득칸만들기(h: HouseholdPlanInput, 연도 = h.설계시작연도): 소득칸[] {
  const 엔진 = personaFromHousehold(h);
  const 본인세후 = 남편세후(엔진, 연도);
  const 배우자세후 = 솔로인가(h) ? null : 아내세후(엔진, 연도);

  return h.members.map(m => {
    const 교원 = m.교원상세;
    const 교원근거 = 교원 && 교원.호봉 !== null && 교원.임용연도 !== null;
    if (m.관계 === '배우자' && 교원근거 && 배우자세후) {
      return 칸기본(
        m,
        Math.round(배우자세후.세전),
        Math.round(배우자세후.세후),
        '추정',
        `교원 ${교원!.호봉}호봉·수당표로 추정한 소득입니다. 확정 급여가 아닙니다.`,
        false,
        false,
      );
    }
    if (m.관계 === '본인' && m.임금곡선) {
      return 칸기본(
        m,
        Math.round(본인세후.세전),
        Math.round(본인세후.세후),
        '추정',
        '입력한 세전 연봉에 임금 통계 곡선을 적용하고 세후는 과세 가정으로 계산했습니다. 확정 실수령이 아닙니다.',
        false,
        true,
      );
    }
    const 세전 = 구성원연세전(m, 연도);
    const 세후 = 구성원연실수령(m, 연도);
    if (세전 === null && 세후 === null) return 칸기본(m, null, null, '미입력', null, false);
    if ((세전 ?? 0) === 0 && (세후 ?? 0) === 0) return 칸기본(m, 0, 세후 ?? 0, '영', null, false);
    return 칸기본(m, 세전, 세후, '직접입력', null, m.incomes.some(e => e.비례추정));
  });
}

/** 조정 화면의 상태를 판단한다. */
export function 소득조정읽기(h: HouseholdPlanInput, 연도 = h.설계시작연도): 소득조정상태 {
  const 칸 = 소득칸만들기(h, 연도);
  const 세전들 = 칸.map(c => c.세전);
  if (세전들.every(v => v === null)) {
    return { 상태: '슬라이더없음', 사유: '세전 금액이 없어 연봉 슬라이더를 만들지 않습니다. 「정보 수정」에서 세전 금액을 입력해 주세요.', 칸 };
  }
  const 합산세전 = 세전들.reduce<number>((s, v) => s + (v ?? 0), 0);
  if (합산세전 <= 0) {
    return { 상태: '합산0', 사유: '세전 소득 합산이 0원이라 변경분을 배분할 비율이 없습니다. 먼저 각자 소득을 입력해 주세요.', 칸 };
  }
  const 세후들 = 칸.map(c => c.세후);
  return {
    상태: '가능',
    합산세전,
    합산세후: 세후들.every(v => v === null) ? null : 세후들.reduce<number>((s, v) => s + (v ?? 0), 0),
    칸,
    모드: 솔로인가(h) ? '본인' : '합산',
    합산슬라이더: !칸.some(c => c.저장 === false),
    슬라이더안내: 칸.some(c => c.저장 === false)
      ? '배우자 소득은 교원 호봉·수당 추정이라 합산 슬라이더로 나누지 않습니다. 합산 금액은 화면에 보인 두 사람의 합입니다. 본인 연봉은 각자 조정하고, 교사 소득은 호봉을 바꿔 주세요.'
      : null,
  };
}

export type 배분결과 = {
  칸: 소득칸[];
  /** 화면에 그대로 적는 배분 규칙 설명 */
  설명: string;
  주의: string[];
};

/**
 * 합산 세전을 새 값으로 바꾸고 기존 비율대로 각자에게 배분한다.
 *
 * 세후는 각자의 기존 세후/세전 비율을 그대로 적용한 **근사**다 (비례 추정).
 */
export function 합산배분(칸: 소득칸[], 새합산: number): 배분결과 {
  if (칸.some(c => c.저장 === false)) {
    return {
      칸,
      설명: '호봉·수당으로 추정한 소득이 있어 합산을 비율로 다시 나누지 않았습니다.',
      주의: ['각자 소득을 조정해 주세요. 교사 소득은 호봉을 바꾸면 함께 바뀝니다.'],
    };
  }
  const 현재합산 = 칸.reduce((s, c) => s + (c.세전 ?? 0), 0);
  const 주의: string[] = [];
  if (현재합산 <= 0) {
    return { 칸, 설명: '세전 합산이 0원이라 배분할 수 없습니다.', 주의: ['먼저 각자 소득을 입력해 주세요.'] };
  }
  const 목표 = Math.max(0, Math.round(새합산));

  // 0 인 사람은 0 을 유지한다. 나머지에게 기존 비율대로 나눈다.
  const 받는사람 = 칸.filter(c => (c.세전 ?? 0) > 0);
  let 남은 = 목표;
  const 새칸 = 칸.map(c => {
    const 세전 = c.세전 ?? 0;
    if (세전 <= 0) {
      if (c.세전 === 0) 주의.push(`${c.표시명}은 소득이 0원이라 그대로 두었습니다.`);
      return c;
    }
    const 마지막 = 받는사람[받는사람.length - 1]?.memberId === c.memberId;
    const 새세전 = 마지막 ? 남은 : Math.round((세전 / 현재합산) * 목표);
    남은 -= 새세전;
    // 세후는 기존 비율로 근사한다. 비율을 모르면(세후 미입력) 건드리지 않는다.
    const 비율 = c.세후 !== null && 세전 > 0 ? c.세후 / 세전 : null;
    return {
      ...c,
      세전: 새세전,
      세후: 비율 === null ? c.세후 : Math.round(새세전 * 비율),
      비례추정: 비율 !== null ? true : c.비례추정,
    };
  });

  const 비율설명 = 칸
    .filter(c => (c.세전 ?? 0) > 0)
    .map(c => `${c.표시명} ${(((c.세전 ?? 0) / 현재합산) * 100).toFixed(1)}%`)
    .join(' · ');

  if (새칸.some(c => c.비례추정)) {
    주의.push('세후 금액은 기존 세후/세전 비율로 근사한 「비례 추정」입니다. 실제 실수령액을 직접 고칠 수 있습니다.');
  }

  return { 칸: 새칸, 설명: `기존 세전 비율로 배분했습니다 — ${비율설명}`, 주의 };
}

/** 한 사람의 세전만 바꾼다 (각자 상세 조정). */
export function 개별조정(칸: 소득칸[], memberId: string, 새세전: number): 배분결과 {
  const 주의: string[] = [];
  const 대상 = 칸.find(c => c.memberId === memberId);
  if (대상 && 대상.저장 === false) {
    return { 칸, 설명: '호봉·수당 추정 소득은 이 슬라이더로 바꾸지 않습니다.', 주의: ['정보 수정에서 호봉을 바꿔 주세요.'] };
  }
  const 새칸 = 칸.map(c => {
    if (c.memberId !== memberId) return c;
    const 세전 = Math.max(0, Math.round(새세전));
    const 비율 = c.세후 !== null && (c.세전 ?? 0) > 0 ? c.세후 / (c.세전 ?? 1) : null;
    return { ...c, 세전, 세후: 비율 === null ? c.세후 : Math.round(세전 * 비율), 비례추정: 비율 !== null ? true : c.비례추정 };
  });
  if (새칸.some(c => c.memberId === memberId && c.비례추정)) {
    주의.push('세후 금액은 기존 비율로 근사한 「비례 추정」입니다.');
  }
  return { 칸: 새칸, 설명: '이 구성원의 세전 금액만 바꿨습니다.', 주의 };
}

/** 세후를 직접 고친다 — 추정 표시를 뗀다. */
export function 세후직접수정(칸: 소득칸[], memberId: string, 새세후: number | null): 배분결과 {
  return {
    칸: 칸.map(c => (c.memberId === memberId ? { ...c, 세후: 새세후 === null ? null : Math.max(0, Math.round(새세후)), 비례추정: false } : c)),
    설명: '실제 실수령액으로 바꿨습니다. 비례 추정 표시를 뗐습니다.',
    주의: [],
  };
}

/** 조정 결과를 가구 모델에 반영한다. 첫 소득 줄의 금액을 바꾼다. */
export function 가구에반영(h: HouseholdPlanInput, 칸: 소득칸[]): HouseholdPlanInput {
  return {
    ...h,
    members: h.members.map(m => {
      const c = 칸.find(x => x.memberId === m.memberId);
      if (!c || c.저장 === false) return m;
      const 첫줄 = m.incomes[0];
      if (!첫줄) return m;
      // 저장은 그 줄의 기간 단위를 따른다.
      const 나눔 = 첫줄.period === '월' ? 12 : 1;
      return {
        ...m,
        incomes: [
          {
            ...첫줄,
            gross: c.세전 === null ? null : c.세전 / 나눔,
            net: c.세후 === null ? null : c.세후 / 나눔,
            비례추정: c.비례추정,
          },
          ...m.incomes.slice(1),
        ],
      };
    }),
  };
}

/** 본인·배우자 표시명 — 화면 라벨에 쓴다. 솔로면 배우자는 없다. */
export function 라벨들(h: HouseholdPlanInput): { 본인: string; 배우자: string | null } {
  return { 본인: 본인(h)?.표시명 ?? '본인', 배우자: 배우자(h)?.표시명 ?? null };
}
