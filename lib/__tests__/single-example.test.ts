/**
 * 독신 예시 고객 이도현.
 *
 * 김OO 부부의 엑셀 대조 현금흐름은 그대로여야 하고, 독신 고객은 1인·무자녀·
 * 선택 목표 4개로 같은 계산 경로를 탄다.
 */

import { describe, expect, it } from 'vitest';

import { 현금흐름, 연양육비 } from '../calc/cashflow';
import { 아내세전정상 } from '../calc/income';
import { 결혼시점자기자금 } from '../calc/equity';
import { selectedGoals } from '../goals';
import { calculateHouseholdPlan } from '../household/plan-result';
import { 독신예시고객, 독신예시고객ID, 독신예시없으면추가 } from '../household/single-example';
import { 솔로인가, 월부채상환, 총자산, 가구월생활비 } from '../household/types';
import { validateInput } from '../client-fields';
import { 주거안배지 } from '../household/feasibility';
import { 부족한입력 } from '../household/validate';
import { 상담범위, 상담범위목록 } from '../data/checklist';
import { EXAMPLE_CLIENT_ID, migrateStored, serialize } from '../client-migrate';
import { sampleClient } from '../plan';
import type { ScenarioKey } from '../calc/housing';

describe('독신 예시 고객', () => {
  const 고객 = 독신예시고객();
  const input = 고객.input;

  it('제출 사례가 아니고, 부부 예시 ID 와 겹치지 않는다', () => {
    expect(고객.id).toBe('LP-2026-0007');
    expect(고객.id).not.toBe(EXAMPLE_CLIENT_ID);
    expect(고객.name).toBe('이도현 (가명)');
    expect(고객.isExample).toBe(true);
    expect(고객.submissionCase).toBe(false);
    expect(sampleClient().submissionCase).toBe(true);
    expect(sampleClient().id).toBe(EXAMPLE_CLIENT_ID);
  });

  it('본인 1명, 자녀 0명, 선택 목표 4개다', () => {
    expect(솔로인가(고객.household)).toBe(true);
    expect(고객.household.members).toHaveLength(1);
    expect(고객.household.members[0]?.관계).toBe('본인');
    expect(고객.household.members.some(m => m.관계 === '배우자')).toBe(false);
    expect(고객.household.children).toHaveLength(0);
    expect(고객.household.marriage).toBeNull();
    expect(input.가구인원).toBe(1);
    expect(input.자녀수).toBe(0);
    expect(input.남편나이).toBe(38);
    const 선택 = selectedGoals(고객.goals).map(g => g.type).sort();
    expect(선택).toEqual(['debt', 'emergency', 'housing', 'retirement']);
    expect(상담범위목록(고객.goals).join(' ')).not.toMatch(/결혼|신혼|자녀|첫째|둘째/);
    expect(상담범위목록(고객.goals)).toContain('현금흐름');
    expect(상담범위목록(sampleClient().goals)).toEqual([...상담범위.범위]);
  });

  it('소득은 직접 입력 가정값이고 교원 수당을 타지 않는다', () => {
    expect(input.남편소득모드).toBe('직접입력');
    expect(input.남편직접세전연액).toBe(72_000_000);
    expect(input.남편직접세후연액).toBe(57_600_000);
    expect(input.아내소득모드).toBe('직접입력');
    expect(input.육아휴직적용).toBe(0);
    expect(input.담임수당).toBe(0);
    expect(아내세전정상(input, 2026)).toBe(0);
    expect(input.결혼비용).toBe(0);
    expect(input.축의금).toBe(0);
    expect(input.양가증여).toBe(0);
    expect(연양육비(input, 2030)).toBe(0);
  });

  it('월세·생활비·대출 상환을 한 칸에 겹쳐 넣지 않는다', () => {
    expect(가구월생활비(고객.household)).toBe(1_900_000);
    expect(input.월생활비).toBe(1_900_000);
    expect(고객.household.housing.월세).toBe(850_000);
    expect(고객.household.householdExpenses.reduce((n, e) => n + (e.월금액 ?? 0), 0)).toBe(1_900_000);
    expect(고객.household.householdExpenses.some(e => /월세|학자금|상환/.test(e.비목))).toBe(false);
    expect(월부채상환(고객.household)).toBe(200_000);
    expect(고객.household.liabilities[0]?.balance).toBe(8_000_000);
    expect(고객.household.liabilities[0]?.이자율).toBeNull();
  });

  it('보증금 반환채권과 비상자금 유보를 현금에 다시 더하지 않는다', () => {
    expect(총자산(고객.household)).toBe(120_000_000);
    expect(input.비상자금).toBe(10_000_000);
    const 자금 = 결혼시점자기자금(input);
    expect(자금.현재금융자산).toBe(90_000_000);
    expect(자금.합계).toBe(70_000_000);
    const 채권 = 고객.household.assets.find(a => a.assetId === 'solo-deposit-claim');
    expect(채권?.주거투입가능).toBe(false);
    expect(채권?.balance).toBe(30_000_000);
  });

  it('내 집 마련은 수동 예산이고, 연금은 미확인이며, 매수 부족을 숨기지 않는다', () => {
    const 주택 = 고객.goals.find(g => g.type === 'housing');
    expect(주택?.targetDate).toBe('2034');
    expect(주택?.targetAmount).toBe(450_000_000);
    expect(주택?.source.label).toContain('수동 입력');
    expect(input.희망매매가).toBe(450_000_000);
    const 연금 = 고객.household.members[0]?.pensions.find(p => p.kind === '국민연금');
    expect(연금?.월수령액).toBeNull();
    expect(연금?.확인방법).toBe('미확인');

    const plan = calculateHouseholdPlan({
      clientId: 고객.id,
      household: 고객.household,
      goals: 고객.goals,
      settings: 고객.settings,
      allocation: 고객.allocation,
      등록시희망매매가: 고객.initialInput.희망매매가,
    });
    expect(plan.warnings.some(w => w.code === 'retirement.pension_unknown')).toBe(true);
    expect(plan.feasibility.시나리오.매수.A.부족액).toBeGreaterThan(0);
    expect(plan.allocation.보기.달성).not.toBe('모두달성');
  });

  it('저장했다가 다시 읽어도 1인·자녀 0명·목표 4개가 남고 제출 사례는 부부다', () => {
    expect(validateInput(고객.input)).toBeNull();
    expect(validateInput(고객.initialInput)).toBeNull();
    const 읽음 = migrateStored(serialize([sampleClient(), 고객]));
    const 다시 = 읽음.clients.find(c => c.id === 독신예시고객ID);
    expect(읽음.error).toBeNull();
    expect(다시?.household.members).toHaveLength(1);
    expect(다시?.household.children).toHaveLength(0);
    expect(다시?.input.자녀수).toBe(0);
    expect(다시?.input.시작연도).toBe(2026);
    expect(다시?.input.남편직접세전연액).toBe(72_000_000);
    expect(다시?.submissionCase).toBe(false);
    expect(selectedGoals(다시?.goals ?? []).map(g => g.type).sort()).toEqual(['debt', 'emergency', 'housing', 'retirement']);
    const 부부 = 읽음.clients.find(c => c.id === EXAMPLE_CLIENT_ID);
    expect(부부?.submissionCase).toBe(true);
    expect(부부?.name).toBe('김OO 부부');
  });

  it('같은 버튼을 다시 눌러도 고객이 늘지 않고 기존 고객을 지우지 않는다', () => {
    const 부부 = sampleClient();
    const 한번 = 독신예시없으면추가([부부]);
    expect(한번.추가됨).toBe(true);
    expect(한번.clients.map(c => c.id)).toEqual([부부.id, 독신예시고객ID]);
    const 두번 = 독신예시없으면추가(한번.clients);
    expect(두번.추가됨).toBe(false);
    expect(두번.clients).toHaveLength(1 + 1);
    expect(두번.clients[0]).toBe(부부);
  });

  it('김OO 부부 반전세 첫해 월 여유는 엑셀 대조값 그대로다', () => {
    const cf = 현금흐름(sampleClient().input);
    expect(cf.시나리오.반전세.첫해월여유).toBe(1495996.3455203753);
  });

  it('연금 미확인만으로 주거안 네 개를 입력 필요로 막지 않는다', () => {
    const plan = 계획(고객);
    const 연금 = 고객.household.members[0]?.pensions.find(p => p.kind === '국민연금');
    expect(연금?.월수령액).toBeNull();
    expect(연금?.확인방법).toBe('미확인');
    expect(plan.feasibility.선택).toBe('월세');
    expect(주거안배지('월세', plan.feasibility.선택)).toBe('선택한 주거안');
    for (const key of ['전세', '반전세', '매수'] as ScenarioKey[]) {
      expect(주거안배지(key, plan.feasibility.선택)).toBe('비교안');
    }
    for (const key of ['전세', '반전세', '월세', '매수'] as ScenarioKey[]) {
      const v = plan.feasibility.시나리오[key];
      expect(v.종합, key).not.toBe('입력필요');
      expect(v.부족항목.join(' '), key).not.toMatch(/연금/);
    }
    expect(plan.feasibility.시나리오.월세.C?.노후.조건부).toBe(true);
    expect(plan.feasibility.시나리오.월세.C?.노후.충족).toBe(false);
    expect(plan.feasibility.시나리오.월세.C?.노후.근거).toContain('조건부');
    expect(plan.feasibility.시나리오.매수.종합).toBe('자금부족');
    const 요약 = ['전세', '반전세', '월세', '매수'].map(k => `${k}:${plan.feasibility.시나리오[k as ScenarioKey].종합}`).join(' ');
    expect(요약).toBe('전세:유지가능 반전세:유지가능 월세:유지가능 매수:자금부족');
    expect(plan.feasibility.시나리오.매수.A.부족액).toBeGreaterThan(0);
    expect(plan.warnings.some(w => w.code === 'retirement.pension_unknown')).toBe(true);
    expect(plan.allocation.보기.달성).not.toBe('모두달성');
    const 부족 = 부족한입력(고객.household);
    expect(부족.map(v => v.항목)).toEqual(['이도현 연금액']);
    expect(부족[0]?.영향).toEqual(['노후']);
    expect(부족.map(v => `${v.항목} ${v.이유}`).join(' ')).not.toMatch(/배우자|자녀|첫째|둘째/);
  });

  it('생활비가 없으면 임대안만 입력 필요이고 매수 부족액은 남는다', () => {
    const household = { ...고객.household, householdExpenses: [], 월생활비직접: null };
    const plan = 계획({ ...고객, household });
    for (const key of ['전세', '반전세', '월세'] as const) {
      expect(plan.feasibility.시나리오[key].종합, key).toBe('입력필요');
      expect(plan.feasibility.시나리오[key].부족항목, key).toContain('가구 월 생활비');
    }
    expect(plan.feasibility.시나리오.매수.종합).not.toBe('입력필요');
    expect(plan.feasibility.시나리오.매수.A.부족액).toBeGreaterThan(0);
    expect(plan.feasibility.시나리오.매수.부족항목).not.toContain('가구 월 생활비');
  });

  it('소득이 없으면 그 안이 쓰는 항목만 입력 필요로 적는다', () => {
    const household = {
      ...고객.household,
      members: 고객.household.members.map(m => ({
        ...m,
        incomes: m.incomes.map(e => ({ ...e, net: null, gross: null })),
      })),
    };
    const plan = 계획({ ...고객, household });
    for (const key of ['전세', '반전세', '월세'] as const) {
      expect(plan.feasibility.시나리오[key].종합, key).toBe('입력필요');
      expect(plan.feasibility.시나리오[key].부족항목.join(' '), key).toContain('실수령 소득');
    }
    expect(plan.feasibility.시나리오.매수.종합).toBe('입력필요');
    expect(plan.feasibility.시나리오.매수.부족항목.join(' ')).toContain('세전 소득');
    expect(plan.feasibility.시나리오.매수.부족항목.join(' ')).not.toContain('실수령');
    expect(plan.feasibility.시나리오.월세.이유.join(' ')).toContain('값을 만들어 채우지 않습니다');
  });

  it('희망 주택 가격이 없어도 직접 입력한 월세·반전세는 막지 않는다', () => {
    const household = {
      ...고객.household,
      housing: { ...고객.household.housing, 희망매매가: null },
    };
    const goals = 고객.goals.map(g => (g.type === 'housing' ? { ...g, targetAmount: null } : g));
    const plan = 계획({ ...고객, household, goals });
    expect(plan.feasibility.시나리오.매수.종합).toBe('입력필요');
    expect(plan.feasibility.시나리오.매수.부족항목).toContain('희망 주택 가격');
    expect(plan.feasibility.시나리오.전세.종합).toBe('입력필요');
    expect(plan.feasibility.시나리오.전세.부족항목).toContain('전세 보증금');
    expect(plan.feasibility.시나리오.월세.종합).not.toBe('입력필요');
    expect(plan.feasibility.시나리오.반전세.종합).not.toBe('입력필요');
    expect(plan.feasibility.시나리오.월세.부족항목).not.toContain('희망 주택 가격');
  });

  it('부부 제출 사례의 선택안과 현금흐름 숫자는 그대로다', () => {
    const 부부 = sampleClient();
    const plan = 계획(부부);
    expect(plan.feasibility.선택).toBe('반전세');
    expect(plan.feasibility.시나리오.반전세.종합).not.toBe('입력필요');
    expect(plan.cashflow.첫해월여유).toBe(1_495_996);
    expect(plan.cashflow.최저월여유).toBe(-624_919);
    expect(plan.warnings.some(w => w.code === 'retirement.pension_unknown')).toBe(false);
    expect(plan.retirement.사건.some(e => e.연금확인 === '추정')).toBe(true);
  });
});

function 계획(고객레코드: ReturnType<typeof 독신예시고객>) {
  return calculateHouseholdPlan({
    clientId: 고객레코드.id,
    household: 고객레코드.household,
    goals: 고객레코드.goals,
    settings: 고객레코드.settings,
    allocation: 고객레코드.allocation,
    등록시희망매매가: 고객레코드.initialInput.희망매매가,
  });
}
