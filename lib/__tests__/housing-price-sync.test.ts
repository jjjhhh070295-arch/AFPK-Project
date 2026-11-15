/**
 * 매수 설계 가격이 목표·가구·계산에서 같은 값인지.
 * 91억은 시나리오 입력이다. 기대 취득비용은 가격 × (1 + 취득세율)로 따로 계산한다.
 */
import { describe, expect, it } from 'vitest';

import { 주택목표읽기 } from '../allocation/allocation';
import { 현금흐름 } from '../calc/cashflow';
import { 주거조달 } from '../calc/housing';
import { normalizeClient } from '../client-migrate';
import { defaultInput, type PersonaInput } from '../data/persona';
import { updateGoal, type FinancialGoal, type HousingLookupSnapshot } from '../goals';
import {
  가구가격이바뀌면목표에,
  매매가복구,
  목표금액이바뀌면가구에,
} from '../housing-price';
import { calculateHouseholdPlan } from '../household/plan-result';
import { personaFromHousehold } from '../household/project';
import { 만원파싱 } from '../money';
import { sampleClient, type ClientRecord } from '../plan';

const 가격14 = 1_400_000_000;
const 가격91 = 9_100_000_000;
const 가격22 = 2_200_000_000;
const 가격7 = 700_000_000;

function 스냅(금액: number, 단지 = '래미안퍼스티지', 거래일 = '2026-08-12'): HousingLookupSnapshot {
  return {
    지역코드: '11650',
    지역: '서울 서초구',
    단지,
    주소: '서울 서초구 반포동 18',
    법정동: '반포동',
    지번: '18',
    전용면적: 84.99,
    금액,
    기준: `선택 거래 ${거래일} ${단지}`,
    tier: 'T1',
    등급: '실거래',
    거래기간: '2025-11~2026-10',
    표본수: 4,
    조회시각: '2026-11-15T00:00:00.000Z',
    보정기준월: null,
    거래일,
  };
}

function 주택(goals: FinancialGoal[], update: (goal: FinancialGoal) => FinancialGoal): FinancialGoal[] {
  return updateGoal(goals, 'goal-housing', update);
}

function 계산(고객: ClientRecord) {
  return calculateHouseholdPlan({
    clientId: 고객.id,
    household: 고객.household,
    goals: 고객.goals,
    settings: 고객.settings,
    등록시희망매매가: 고객.initialInput.희망매매가,
  });
}

function 가격만(input: PersonaInput, 희망매매가: number): PersonaInput {
  return { ...input, 희망매매가 };
}

describe('매수 설계 가격 동기화', () => {
  it('A. 적용·저장한 가격으로 취득비용·대출·부족액·현금흐름이 다시 계산된다', () => {
    const 원본 = sampleClient();
    const 이전 = 계산(원본);
    const goals = 주택(원본.goals, g => (
      g.type === 'housing'
        ? {
          ...g,
          targetAmount: 가격91,
          targetDate: null,
          source: { kind: 'market-lookup', label: '국토교통부 아파트 매매 실거래가' },
          details: { ...g.details, 단지: '래미안퍼스티지', 조회스냅샷: 스냅(가격91) },
        }
        : g
    ));
    const 저장 = normalizeClient({ ...원본, goals })!;
    const 다시 = normalizeClient(저장)!;
    const plan = 계산(다시);
    const 기준 = 가격만(이전.input, 가격91);
    const 기대조달 = 주거조달(기준);

    expect(저장.household.housing.희망매매가).toBe(가격91);
    expect(저장.goals.find(g => g.type === 'housing')!.targetAmount).toBe(가격91);
    expect(다시.household.housing.희망매매가).toBe(가격91);
    expect(다시.initialInput.희망매매가).toBe(가격14);
    expect(plan.input.희망매매가).toBe(가격91);
    expect(plan.housing.조달.매수.필요액).toBe(가격91 * (1 + 기준.취득세율));
    expect(plan.housing.조달.매수.주대출한도).toBe(기대조달.매수.주대출한도);
    expect(plan.housing.조달.매수.미해결부족분).toBe(기대조달.매수.미해결부족분);
    expect(plan.housing.조달.매수.월주거비합계).toBe(기대조달.매수.월주거비합계);
    expect(plan.housing.조달.매수.필요액).not.toBe(이전.housing.조달.매수.필요액);
    expect(plan.housing.조달.매수.미해결부족분).not.toBe(이전.housing.조달.매수.미해결부족분);
    expect(plan.input.남편세전연봉).toBe(이전.input.남편세전연봉);
    expect(plan.input.아내월봉급).toBe(이전.input.아내월봉급);
    expect(plan.cashflow.누적10년).toBe(Math.round(현금흐름(기준).시나리오.반전세.최종누적여유));
    expect(plan.cashflow.누적10년).not.toBe(이전.cashflow.누적10년);
  });

  it('B. 다른 수동 가격으로 바꿔도 특정 단지나 이전 가격에 묶이지 않는다', () => {
    const 원본 = sampleClient();
    const 적용 = 주택(원본.goals, g => (
      g.type === 'housing'
        ? { ...g, targetAmount: 가격91, source: { kind: 'market-lookup', label: '국토교통부 아파트 매매 실거래가' }, details: { ...g.details, 조회스냅샷: 스냅(가격91) } }
        : g
    ));
    const 수동목표 = 가구가격이바뀌면목표에(적용, 가격22);
    const 주택목표 = 수동목표.find(g => g.type === 'housing')!;
    const household = { ...원본.household, housing: { ...원본.household.housing, 희망매매가: 가격22 } };
    const plan = 계산({ ...원본, household, goals: 수동목표 });

    expect(주택목표.targetAmount).toBe(가격22);
    expect(주택목표.source.kind).toBe('manual');
    expect(주택목표.type === 'housing' && 주택목표.details.조회스냅샷?.금액).toBe(가격91);
    expect(plan.input.희망매매가).toBe(가격22);
    expect(plan.housing.조달.매수.필요액).toBe(가격22 * (1 + plan.input.취득세율));
    expect(plan.input.희망매매가).not.toBe(가격91);
  });

  it('C. 희망 주택 가격을 직접 고치면 활성 매수 목표와 계산 입력이 같은 값이 된다', () => {
    const 원본 = sampleClient();
    const goals = 가구가격이바뀌면목표에(원본.goals, 가격22);
    const household = 목표금액이바뀌면가구에(원본.goals, goals, 원본.household);
    const plan = 계산({ ...원본, household, goals });
    expect(household.housing.희망매매가).toBe(가격22);
    expect(goals.find(g => g.type === 'housing')!.targetAmount).toBe(가격22);
    expect(plan.input.희망매매가).toBe(가격22);
    expect(매매가복구(household, goals, 원본.initialInput.희망매매가).충돌).toBeNull();
  });

  it('D. 저장 후 다시 읽어도 가격과 등록 당시 가격이 유지된다', () => {
    const 원본 = sampleClient();
    const goals = 가구가격이바뀌면목표에(원본.goals, 가격22);
    const household = { ...원본.household, housing: { ...원본.household.housing, 희망매매가: 가격22 } };
    const 한번 = normalizeClient({ ...원본, household, goals })!;
    const 두번 = normalizeClient(한번)!;
    expect(두번.household.housing.희망매매가).toBe(가격22);
    expect(두번.input.희망매매가).toBe(가격22);
    expect(두번.initialInput.희망매매가).toBe(가격14);
    expect(두번).toEqual(한번);
  });

  it('E. 한 고객의 가격 수정이 다른 고객으로 번지지 않는다', () => {
    const a = sampleClient();
    const b원본 = sampleClient();
    const b = {
      ...b원본,
      id: 'LP-2026-0008',
      isExample: false,
      household: { ...b원본.household, housing: { ...b원본.household.housing, 희망매매가: 가격7 } },
      goals: 주택(b원본.goals, g => (g.type === 'housing' ? { ...g, targetAmount: 가격7 } : g)),
      input: { ...b원본.input, 희망매매가: 가격7 },
      initialInput: { ...b원본.initialInput, 희망매매가: 가격7 },
    };
    const a저장 = normalizeClient({
      ...a,
      goals: 주택(a.goals, g => (
        g.type === 'housing'
          ? { ...g, targetAmount: 가격91, source: { kind: 'market-lookup', label: '국토교통부 아파트 매매 실거래가' }, details: { ...g.details, 조회스냅샷: 스냅(가격91) } }
          : g
      )),
    })!;
    const b저장 = normalizeClient(b)!;
    expect(계산(a저장).input.희망매매가).toBe(가격91);
    expect(b저장.household.housing.희망매매가).toBe(가격7);
    expect(계산(b저장).input.희망매매가).toBe(가격7);
    expect(계산(b저장).housing.조달.매수.필요액).not.toBe(계산(a저장).housing.조달.매수.필요액);
  });

  it('F. 목표만 바뀐 불일치는 복구되고, 양쪽이 따로 바뀐 경우는 고르지 않는다', () => {
    const 원본 = sampleClient();
    const 불일치 = normalizeClient({
      ...원본,
      goals: 주택(원본.goals, g => (
        g.type === 'housing'
          ? { ...g, targetAmount: 가격91, source: { kind: 'market-lookup', label: '국토교통부 아파트 매매 실거래가' }, details: { ...g.details, 조회스냅샷: 스냅(가격91, '래미안퍼스티지') } }
          : g
      )),
    })!;
    expect(불일치.household.housing.희망매매가).toBe(가격91);
    expect(normalizeClient(불일치)!.household.housing.희망매매가).toBe(가격91);
    expect(계산(불일치).input.희망매매가).toBe(가격91);

    const 충돌원본 = {
      ...원본,
      id: 'LP-2026-0091',
      household: { ...원본.household, housing: { ...원본.household.housing, 희망매매가: 가격22 } },
      goals: 주택(원본.goals, g => (g.type === 'housing' ? { ...g, targetAmount: 3_000_000_000, source: { kind: 'manual', label: '직접 입력' } } : g)),
    };
    const 충돌 = normalizeClient(충돌원본)!;
    expect(충돌.household.housing.희망매매가).toBe(가격22);
    expect(충돌.goals.find(g => g.type === 'housing')!.targetAmount).toBe(3_000_000_000);
    expect(계산(충돌).input.희망매매가).toBe(가격22);
    expect(계산(충돌).input.희망매매가).not.toBe(가격14);
    expect(normalizeClient(충돌)!.household.housing.희망매매가).toBe(가격22);
  });

  it('G. 목표 시점이 없어도 매매가는 새 가격이고 월 적립만 시점이 필요하다', () => {
    const 원본 = sampleClient();
    const goals = 주택(원본.goals, g => (g.type === 'housing' ? { ...g, targetAmount: 가격22, targetDate: null } : g));
    const household = { ...원본.household, housing: { ...원본.household.housing, 희망매매가: 가격22 } };
    const plan = 계산({ ...원본, household, goals });
    expect(주택목표읽기(goals, plan.input).상태).toBe('시점필요');
    expect(plan.input.희망매매가).toBe(가격22);
    expect(plan.housing.조달.매수.필요액).toBe(가격22 * (1 + plan.input.취득세율));
    expect(plan.allocation.보기.주택상태).toBe('시점필요');
    expect(plan.allocation.보기.주의.join(' ')).toContain('주택 가격은 주거 비교와 재무진단에 반영됩니다');
  });

  it('H. 적용하지 않은 상태에서는 저장된 가격이 바뀌지 않는다', () => {
    const 원본 = sampleClient();
    const 그대로 = 매매가복구(원본.household, 원본.goals, 원본.initialInput.희망매매가);
    expect(그대로.household.housing.희망매매가).toBe(가격14);
    expect(그대로.goals.find(g => g.type === 'housing')!.targetAmount).toBe(가격14);
    expect(목표금액이바뀌면가구에(원본.goals, 원본.goals, 원본.household)).toBe(원본.household);
    expect(계산(원본).input.희망매매가).toBe(가격14);
  });

  it('전세 목표 금액은 희망 매매가를 바꾸지 않는다', () => {
    const 원본 = sampleClient();
    const goals = 주택(원본.goals, g => (
      g.type === 'housing' ? { ...g, targetAmount: 500_000_000, details: { ...g.details, 거래유형: '전세' } } : g
    ));
    const 결과 = 매매가복구(원본.household, goals, 가격14);
    expect(결과.household.housing.희망매매가).toBe(가격14);
    expect(계산({ ...원본, goals }).input.희망매매가).toBe(가격14);
  });

  it('엔진보정에 남은 예전 매매가가 현재 가구 가격을 덮지 않는다', () => {
    const 원본 = sampleClient();
    const household = {
      ...원본.household,
      housing: { ...원본.household.housing, 희망매매가: 가격22 },
      엔진보정: { ...(원본.household.엔진보정 ?? {}), 희망매매가: 가격14 },
    };
    expect(personaFromHousehold(household).희망매매가).toBe(가격22);
  });

  it('91억원은 910000만원이고 32비트 정수로 잘리지 않는다', () => {
    const 파싱 = 만원파싱('910000');
    expect(파싱).toEqual({ 상태: '정상', 값: 가격91 });
    expect(만원파싱('140000')).toEqual({ 상태: '정상', 값: 가격14 });
    expect(가격91 | 0).not.toBe(가격91);
    expect(가격91).toBe(9_100_000_000);
  });
});
