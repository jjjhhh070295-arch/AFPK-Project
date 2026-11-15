/**
 * 매수 주택의 설계 가격.
 *
 * 실거래 적용, 목표 금액 수정, 희망 주택 가격 수정은 같은 주택의 가격이다.
 * 활성 매수 목표의 `targetAmount` 와 `household.housing.희망매매가` 를 같은 값으로 맞춘다.
 * 목표 금액은 주택 전체 가격이다. 전세·월세 목표 금액과 반전세 보증금은 매매가가 아니다.
 */

import type { HouseholdPlanInput } from './household/types';
import { manualSource, type FinancialGoal } from './goals';

export type 주택가격충돌 = {
  목표금액: number;
  가구가격: number;
};

function 가격(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * 이 목표에 **아파트 매매 실거래가를 적용할 수 있는가.**
 *
 * 매매 실거래가는 주택 전체 가격이다. 전세·월세 목표의 금액(보증금·월세)과는 단위가
 * 다르고, `활성매수목표` 가 아니라서 희망 주택 가격으로도 전달되지 않는다. 전에는
 * 거래유형과 무관하게 조회 UI 가 열려 있어서, 전세 목표에 69억을 적용하면 **아무
 * 경고 없이** 목표 금액만 69억이 되고 계산은 예전 매매가로 돌아갔다.
 */
export function 실거래적용가능(goal: FinancialGoal): boolean {
  return goal.type === 'housing' && (goal.details.거래유형 ?? '매매') === '매매';
}

/** 선택된 매매 목표. 전세·월세는 매매 설계 가격에 연결하지 않는다. */
export function 활성매수목표(goals: FinancialGoal[]): (FinancialGoal & { type: 'housing' }) | undefined {
  return goals.find((g): g is FinancialGoal & { type: 'housing' } =>
    g.type === 'housing' && g.selected && (g.details.거래유형 ?? '매매') === '매매');
}

/**
 * 조회 스냅샷 금액과 설계 가격이 다르면 출처를 직접 수정으로 바꾼다.
 * 스냅샷(단지·주소·거래일·조회 가격)은 남겨, 수정된 금액을 실거래가처럼 보이지 않게 한다.
 */
export function 설계가격출처(goal: FinancialGoal, 금액: number | null): FinancialGoal {
  if (goal.type !== 'housing') {
    if (goal.targetAmount === 금액) return goal;
    return { ...goal, targetAmount: 금액 };
  }
  const 조회 = 가격(goal.details.조회스냅샷?.금액);
  const 직접 = 조회 !== null && 금액 !== 조회;
  const source = 직접
    ? (goal.source.kind === 'manual' && goal.source.label === '직접 수정한 설계 가격' ? goal.source : manualSource('직접 수정한 설계 가격'))
    : goal.source;
  if (goal.targetAmount === 금액 && source === goal.source) return goal;
  return { ...goal, targetAmount: 금액, source };
}

function 목표정리(goals: FinancialGoal[], goal: FinancialGoal & { type: 'housing' }): FinancialGoal[] {
  const next = 설계가격출처(goal, goal.targetAmount);
  if (next === goal) return goals;
  return goals.map(g => (g.id === goal.id ? next : g));
}

function 가구에(household: HouseholdPlanInput, 금액: number | null): HouseholdPlanInput {
  if (household.housing.희망매매가 === 금액) return household;
  return { ...household, housing: { ...household.housing, 희망매매가: 금액 } };
}

/**
 * 매수 목표 금액이 바뀐 편집만 희망 주택 가격에 옮긴다.
 * 거래유형을 바꾸거나 메모만 고친 경우에는 가격을 덮지 않는다.
 */
export function 목표금액이바뀌면가구에(
  이전: FinancialGoal[],
  다음: FinancialGoal[],
  household: HouseholdPlanInput,
): HouseholdPlanInput {
  const now = 활성매수목표(다음);
  if (!now) return household;
  const was = 이전.find(g => g.id === now.id);
  if (!was || was.type !== 'housing') return household;
  if ((was.details.거래유형 ?? '매매') !== '매매') return household;
  if (was.targetAmount === now.targetAmount) return household;
  return 가구에(household, now.targetAmount);
}

/** 희망 주택 가격 편집을 활성 매수 목표 금액에 옮긴다. */
export function 가구가격이바뀌면목표에(goals: FinancialGoal[], 금액: number | null): FinancialGoal[] {
  const goal = 활성매수목표(goals);
  if (!goal) return goals;
  const next = 설계가격출처(goal, 금액);
  if (next === goal) return goals;
  return goals.map(g => (g.id === goal.id ? next : g));
}

/**
 * 충돌을 **사용자가 고른 금액으로** 맞춘다 (목표 금액 = 희망 주택 가격).
 *
 * 조용히 한쪽을 고르지 않기 위해 화면이 선택을 받아 이 함수를 부른다.
 */
export function 매매가맞추기(
  household: HouseholdPlanInput,
  goals: FinancialGoal[],
  금액: number,
): { household: HouseholdPlanInput; goals: FinancialGoal[] } {
  return { household: 가구에(household, 금액), goals: 가구가격이바뀌면목표에(goals, 금액) };
}

/**
 * 저장된 불일치를 근거가 있을 때만 맞춘다.
 *
 * - 조회 스냅샷 금액과 목표 금액이 같으면, 그 적용이 현재 설계 가격이다.
 *   희망 주택 가격이 등록 시점 값 그대로면 적용이 가구 칸까지 전달되지 않은 것이다.
 * - 등록 시점 값과 한쪽만 다르면, 바뀐 쪽이 이후 편집이다.
 * - 양쪽이 등록 시점과도 서로와도 다르면 어느 값이 의도인지 알 수 없다. 값을 고르지 않는다.
 *
 * `등록시희망매매가` 는 과거 기록과의 비교에만 쓴다. 현재 설계값을 그 금액으로 되돌리지 않는다.
 */
export function 매매가복구(
  household: HouseholdPlanInput,
  goals: FinancialGoal[],
  등록시희망매매가?: number | null,
): { household: HouseholdPlanInput; goals: FinancialGoal[]; 충돌: 주택가격충돌 | null } {
  const goal = 활성매수목표(goals);
  if (!goal) return { household, goals, 충돌: null };

  const 목표 = 가격(goal.targetAmount);
  const 가구 = 가격(household.housing.희망매매가);
  const 조회 = 가격(goal.details.조회스냅샷?.금액);
  const 등록 = 가격(등록시희망매매가);
  const 정리 = () => 목표정리(goals, goal);
  const 적용됨 = goal.source.kind === 'market-lookup' || (조회 !== null && 조회 === 목표);

  if (목표 === 가구) return { household, goals: 정리(), 충돌: null };

  // 조회 스냅샷 또는 실거래 출처가 목표 금액을 가리키면 그 금액이 설계 가격이다.
  // 등록 때 입력만 맞추고 가구 칸은 예전 값으로 남은 경우도 여기 해당한다.
  if (적용됨 && 목표 !== null) {
    const 세값이다다름 = 가구 !== null && 등록 !== null && 가구 !== 등록 && 등록 !== 목표 && 가구 !== 목표;
    if (!세값이다다름) return { household: 가구에(household, 목표), goals: 정리(), 충돌: null };
    return { household, goals, 충돌: { 목표금액: 목표, 가구가격: 가구 } };
  }

  if (목표 !== null && 가구 === null) return { household: 가구에(household, 목표), goals: 정리(), 충돌: null };
  if (가구 !== null && 목표 === null) return { household, goals: 가구가격이바뀌면목표에(goals, 가구), 충돌: null };

  if (목표 !== null && 가구 !== null) {
    if (등록 !== null && 가구 === 등록) return { household: 가구에(household, 목표), goals: 정리(), 충돌: null };
    if (등록 !== null && 목표 === 등록) return { household, goals: 가구가격이바뀌면목표에(goals, 가구), 충돌: null };
    return { household, goals, 충돌: { 목표금액: 목표, 가구가격: 가구 } };
  }

  return { household, goals, 충돌: null };
}

export function 매매가충돌(
  household: HouseholdPlanInput,
  goals: FinancialGoal[],
  등록시희망매매가?: number | null,
): 주택가격충돌 | null {
  return 매매가복구(household, goals, 등록시희망매매가).충돌;
}
