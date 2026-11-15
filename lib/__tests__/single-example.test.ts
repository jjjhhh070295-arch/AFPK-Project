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
import { 상담범위, 상담범위목록 } from '../data/checklist';
import { EXAMPLE_CLIENT_ID, migrateStored, serialize } from '../client-migrate';
import { sampleClient } from '../plan';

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
});
