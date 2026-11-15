/**
 * 실거래가로 적용한 매매가가 **계산·모든 화면**에 반영되는지.
 *
 * 보고된 버그: 서초구 래미안퍼스티지 135.92㎡ 중간값 **69억**을 적용했는데 주거안
 * 비교의 전세·매수 카드가 14억 기준 값 그대로였다.
 *
 * 코드로 재현한 원인은 세 가지다.
 *
 * 1. **가정값 슬라이더(`setInput`)가 희망 주택 가격만 바꾸고 목표 금액을 따라가지
 *    않았다.** 그러면 목표 69억 · 가구 20억 · 등록 14억 세 값이 달라지고,
 *    `매매가복구` 는 「어느 값이 의도인지 알 수 없다」며 **조용히 가구 가격으로**
 *    계산했다.
 * 2. **거래유형이 「매매」가 아닌 주택 목표에도 실거래가 조회가 열려 있었다.**
 *    전세·월세 목표에 적용한 금액은 `활성매수목표` 가 아니어서 가구 칸에 전달되지
 *    않았고, 충돌 경고조차 뜨지 않았다.
 * 3. 충돌 상태에서 화면은 문장 하나만 보여 주고 **어느 값을 쓸지 고를 수 없었다.**
 *
 * 이 파일이 69억 적용 → 전세 보증금 추정·매수 필요자금·부족액이 69억 기준으로
 * 바뀌는 것과, 위 세 경로를 고정한다. 김OO 기본값(14억)은 그대로 유지한다.
 */

import { describe, expect, it } from 'vitest';

import { defaultSettings, sampleClient, 입력만들기 } from '../plan';
import { calculateHouseholdPlan } from '../household/plan-result';
import {
  가구가격이바뀌면목표에,
  매매가복구,
  목표금액이바뀌면가구에,
  실거래적용가능,
  활성매수목표,
} from '../housing-price';
import { 가구반영 } from '../household/sync';
import type { FinancialGoal, GoalAmountSource, HousingDetails } from '../goals';
import type { HouseholdPlanInput } from '../household/types';

const 적용가 = 6_900_000_000;
const 기본가 = 1_400_000_000;
const 고객 = sampleClient();
const 오늘 = new Date('2026-11-15T00:00:00Z');

const 조회출처: GoalAmountSource = {
  kind: 'market-lookup',
  label: '국토교통부 아파트 매매 실거래가 · 중간값 · 2025-12 ~ 2026-11 · 3건',
  url: 'https://www.data.go.kr/data/15126469/openapi.do',
  referenceDate: '2025-12 ~ 2026-11',
  checkedAt: '2026-11-15T10:00:00.000Z',
};

/** 「중간값 적용」이 목표에 쓰는 값 — GoalPicker 의 onApply 와 같은 모양 */
function 조회적용(goals: FinancialGoal[], 금액 = 적용가, 거래유형: HousingDetails['거래유형'] = '매매'): FinancialGoal[] {
  return goals.map(g => {
    if (g.type !== 'housing') return g;
    const d = g.details;
    return {
      ...g,
      targetAmount: 금액,
      source: 조회출처,
      details: {
        ...d,
        거래유형,
        지역: '서울특별시 서초구',
        단지: '래미안퍼스티지',
        전용면적: 135.92,
        조회스냅샷: {
          금액,
          지역: '서울특별시 서초구',
          단지: '래미안퍼스티지',
          전용면적: 135.92,
          주소: '서울특별시 서초구 반포동 18-1',
          개월수: 12,
          직거래포함: false,
          기준: '중간값 · 3건',
          조회시각: 조회출처.checkedAt,
        },
      },
    } as FinancialGoal;
  });
}

function 계산(household: HouseholdPlanInput, goals: FinancialGoal[], 등록시?: number | null) {
  return calculateHouseholdPlan({
    clientId: 고객.id,
    household,
    goals,
    settings: { ...defaultSettings(), selected: '반전세' },
    등록시희망매매가: 등록시 ?? 고객.initialInput.희망매매가,
    오늘,
  });
}

// ---------------------------------------------------------------------------
// 1. 69억 적용이 계산까지 내려간다
// ---------------------------------------------------------------------------

describe('69억 적용 → 계산·주거안', () => {
  const goals = 조회적용(고객.goals);
  const household = 목표금액이바뀌면가구에(고객.goals, goals, 고객.household);
  const 복구 = 매매가복구(household, goals, 고객.initialInput.희망매매가);
  const plan = 계산(복구.household, 복구.goals);

  it('목표·가구·계산 입력이 모두 69억이다', () => {
    expect(활성매수목표(복구.goals)!.targetAmount).toBe(적용가);
    expect(복구.household.housing.희망매매가).toBe(적용가);
    expect(plan.input.희망매매가).toBe(적용가);
    expect(복구.충돌).toBeNull();
  });

  it('전세 보증금 추정이 69억 기준으로 바뀐다', () => {
    // 전세가 = 매매가 × 전세가율(0.5092)
    expect(Math.round(plan.housing.조달.전세.필요액)).toBe(Math.round(적용가 * plan.input.전세가율));
    expect(Math.round(plan.housing.조달.전세.필요액)).toBe(3_513_480_000);
    // 14억 기준(7억 1,288만)이 아니다
    expect(Math.round(plan.housing.조달.전세.필요액)).not.toBe(712_880_000);
  });

  it('매수 필요자금과 부족액이 69억 기준으로 바뀐다', () => {
    expect(Math.round(plan.housing.조달.매수.필요액)).toBe(7_127_700_000);
    expect(Math.round(plan.housing.조달.매수.미해결부족분)).toBe(6_542_396_889);
    expect(plan.feasibility.시나리오['매수'].A.부족액).toBe(6_542_396_889);
  });

  it('판정도 함께 바뀐다 — 전세는 초기자금이 모자라 자금 부족이다', () => {
    expect(plan.feasibility.시나리오['전세'].종합).toBe('자금부족');
    expect(plan.feasibility.시나리오['매수'].종합).toBe('자금부족');
  });

  it('카드·리포트가 읽는 지표도 69억 기준이다', () => {
    const 매수필요 = plan.metrics.find(m => m.metricId === 'housing.required_amount' && m.scenarioId === '매수');
    expect(매수필요!.값).toBe(7_127_700_000);
  });
});

// ---------------------------------------------------------------------------
// 2. 원인 1 — 가정값 슬라이더가 목표를 따라가지 않던 문제
// ---------------------------------------------------------------------------

describe('희망 주택 가격만 바꾸면 목표도 같이 바뀐다', () => {
  it('가구 가격 변경이 활성 매수 목표에 전달된다', () => {
    const goals = 가구가격이바뀌면목표에(고객.goals, 2_000_000_000);
    expect(활성매수목표(goals)!.targetAmount).toBe(2_000_000_000);
    // 조회로 적용한 값이 아니면 출처를 「직접 수정」으로 바꾼다
    expect(활성매수목표(goals)!.source.kind).toBe('manual');
  });

  it('동기화하면 세 값이 어긋나지 않아 충돌이 생기지 않는다', () => {
    // 69억 적용 뒤 슬라이더로 20억으로 내린 상황
    const 적용 = 조회적용(고객.goals);
    const 적용가구 = 목표금액이바뀌면가구에(고객.goals, 적용, 고객.household);
    const 바뀐가구 = 가구반영(적용가구, { 희망매매가: 2_000_000_000 });
    const 동기화된목표 = 가구가격이바뀌면목표에(적용, 2_000_000_000);
    const 복구 = 매매가복구(바뀐가구, 동기화된목표, 고객.initialInput.희망매매가);
    expect(복구.충돌).toBeNull();
    expect(계산(복구.household, 복구.goals).input.희망매매가).toBe(2_000_000_000);
  });

  it('동기화하지 않으면 세 값이 달라 충돌로 남는다 — 조용히 계산하지 않기 위한 전제', () => {
    const 적용 = 조회적용(고객.goals);
    const 적용가구 = 목표금액이바뀌면가구에(고객.goals, 적용, 고객.household);
    const 바뀐가구 = 가구반영(적용가구, { 희망매매가: 2_000_000_000 });
    const 복구 = 매매가복구(바뀐가구, 적용, 고객.initialInput.희망매매가);
    expect(복구.충돌).toEqual({ 목표금액: 적용가, 가구가격: 2_000_000_000 });
  });
});

// ---------------------------------------------------------------------------
// 3. 원인 2 — 매매가 아닌 목표에는 실거래가 조회를 열지 않는다
// ---------------------------------------------------------------------------

describe('거래유형이 매매가 아닌 목표', () => {
  it('실거래가(매매) 조회를 쓸 수 없다', () => {
    const 전세목표 = 조회적용(고객.goals, 적용가, '전세').find(g => g.type === 'housing')!;
    expect(실거래적용가능(전세목표)).toBe(false);
    const 매매목표 = 조회적용(고객.goals, 적용가, '매매').find(g => g.type === 'housing')!;
    expect(실거래적용가능(매매목표)).toBe(true);
  });

  it('전세 목표에 적용한 금액은 희망 주택 가격으로 옮기지 않는다 (매매가가 아니다)', () => {
    const 전세적용 = 조회적용(고객.goals, 적용가, '전세');
    const household = 목표금액이바뀌면가구에(고객.goals, 전세적용, 고객.household);
    expect(household.housing.희망매매가).toBe(기본가);
    // 활성 매수 목표가 없으므로 계산도 14억 그대로다 — 이 상태를 조회 UI 로 만들지 않는다
    expect(입력만들기(household, 전세적용, 기본가).희망매매가).toBe(기본가);
  });
});

// ---------------------------------------------------------------------------
// 4. 김OO 기본값은 그대로
// ---------------------------------------------------------------------------

describe('김OO 기본값 14억은 그대로', () => {
  it('아무것도 적용하지 않으면 14억으로 계산한다', () => {
    const plan = 계산(고객.household, 고객.goals);
    expect(plan.input.희망매매가).toBe(기본가);
    expect(Math.round(plan.housing.조달.전세.필요액)).toBe(712_880_000);
    expect(Math.round(plan.housing.조달.매수.미해결부족분)).toBe(860_896_889);
  });
});

// ---------------------------------------------------------------------------
// 5. 저장 → 다시 읽기 round trip 에서도 69억이 살아남는다
// ---------------------------------------------------------------------------

describe('저장하고 다시 읽어도 69억이다', () => {
  it('브라우저 저장 모양으로 직렬화했다가 읽어도 값이 유지된다', async () => {
    const { normalizeClient } = await import('../client-migrate');
    const goals = 조회적용(고객.goals);
    const household = 목표금액이바뀌면가구에(고객.goals, goals, 고객.household);
    const 저장할것 = {
      ...고객,
      household,
      goals,
      // 수정 화면의 저장 경로와 같다 — 목표 → 입력 동기화는 입력만들기 한 곳에서만 한다
      input: 입력만들기(household, goals),
      updatedAt: '2026-11-15T10:05:00.000Z',
    };
    const 읽은것 = normalizeClient(JSON.parse(JSON.stringify(저장할것)))!;
    expect(읽은것.household.housing.희망매매가).toBe(적용가);
    expect(활성매수목표(읽은것.goals)!.targetAmount).toBe(적용가);
    expect(읽은것.input.희망매매가).toBe(적용가);
    const plan = 계산(읽은것.household, 읽은것.goals, 읽은것.initialInput.희망매매가);
    expect(plan.input.희망매매가).toBe(적용가);
    expect(Math.round(plan.housing.조달.매수.필요액)).toBe(7_127_700_000);
  });
});
