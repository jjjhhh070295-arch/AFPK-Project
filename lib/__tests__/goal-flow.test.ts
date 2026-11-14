/**
 * 통합본 7장 검증 목록 중 아직 다른 파일에서 덮지 않은 항목.
 *
 * 화면 렌더링 없이, `ClientEditor` 가 저장할 때 거치는 순서와 같은 순서로
 * 데이터 계층을 호출해 확인한다: 목표 선택 → 목표 검증 → 입력값 동기화 →
 * 입력값 검증 → 레코드 저장 → 다시 읽기.
 */

import { describe, expect, it } from 'vitest';

import { DEMO_PASSWORD, DEMO_USERNAME } from '../auth';
import { 기본배분설정 } from '../allocation/allocation';
import { defaultInput, type PersonaInput } from '../data/persona';
import { defaultSettings, sampleClient, 새고객만들기, type ClientRecord } from '../plan';
import { householdFromPersona } from '../household/project';
import { validateInput } from '../client-fields';
import { migrateStored, serialize } from '../client-migrate';
import {
  addCustomGoal,
  applyGoalsToInput,
  applyMarriageAverage,
  defaultGoals,
  findGoal,
  selectedGoals,
  updateGoal,
  validateGoalSelection,
  결혼서비스참고값,
  type FinancialGoal,
} from '../goals';

/** ClientEditor.submit 과 같은 순서로 신규 고객을 만든다. */
function 신규고객저장(name: string, goals: FinancialGoal[], draft: PersonaInput = defaultInput): { 레코드: ClientRecord } | { 오류: string } {
  const goalIssue = validateGoalSelection(goals);
  if (goalIssue) return { 오류: goalIssue };
  const input = applyGoalsToInput(draft, goals);
  const issue = validateInput(input);
  if (issue) return { 오류: issue };
  const now = '2026-11-09T02:00:00.000Z';
  // 등록 화면과 같은 순서: 가구 모델 → 목표 → 엔진 입력 투영.
  const 레코드 = 새고객만들기({
    id: 'LP-2026-abcd1234',
    name,
    household: householdFromPersona(draft),
    goals,
    now,
  });
  // 이 테스트는 목표 → 입력 동기화만 보므로 투영 전 입력값을 그대로 쓴다.
  return { 레코드: { ...레코드, input, initialInput: { ...input } } };
}

function 목표고르기(goals: FinancialGoal[], types: FinancialGoal['type'][]): FinancialGoal[] {
  return goals.map(go => (types.includes(go.type) ? { ...go, selected: true } : go));
}

describe('신규 고객 — 목표 선택과 저장', () => {
  it('결혼·자녀·주택·자동차·기타 목표를 선택하고 저장할 수 있다', () => {
    let goals = 목표고르기(defaultGoals(), ['marriage', 'childcare', 'housing', 'vehicle']);
    goals = addCustomGoal(goals);
    const custom = goals.find(go => go.type === 'custom')!;
    goals = updateGoal(goals, custom.id, go => ({ ...go, title: '대학원 학비', targetDate: '2032', targetAmount: 24_000_000 }));

    goals = updateGoal(goals, 'goal-marriage', go => ({
      ...go, targetDate: '2029-04',
      details: { 결혼서비스비용: 21_390_000, 혼수예물: 12_000_000, 신혼여행: 5_000_000, 기타비용: 1_610_000 },
    } as FinancialGoal));
    goals = updateGoal(goals, 'goal-marriage', go => ({ ...go, targetAmount: 40_000_000 }));
    goals = updateGoal(goals, 'goal-childcare', go => ({
      ...go, details: { 자녀수: 1, 출산예정연도: [2031], 월양육비직접설정: false, 월양육비: null },
    } as FinancialGoal));
    goals = updateGoal(goals, 'goal-housing', go => ({ ...go, targetAmount: 820_000_000 }));
    goals = updateGoal(goals, 'goal-vehicle', go => ({
      ...go, targetAmount: 18_500_000,
      details: { 구분: '중고차', 제조사: '현대', 대표차명: '아반떼', 모델: '모던', 연식: 2022, 예상가격: 18_500_000 },
    } as FinancialGoal));

    const 결과 = 신규고객저장('박OO · 이OO 부부', goals);
    expect('레코드' in 결과).toBe(true);
    if (!('레코드' in 결과)) return;
    const c = 결과.레코드;
    expect(selectedGoals(c.goals).map(go => go.type).sort()).toEqual(['childcare', 'custom', 'housing', 'marriage', 'vehicle']);
    // 결혼 상세 합계와 주택 목표가 입력값에 반영된다
    expect(c.input.결혼비용).toBe(40_000_000);
    expect(c.input.희망매매가).toBe(820_000_000);
    expect(c.input.자녀수).toBe(1);
    expect(c.input.첫째출생연도).toBe(2031);
    expect(validateInput(c.input)).toBeNull();
  });

  it('목표를 하나도 고르지 않으면 저장되지 않는다', () => {
    const 결과 = 신규고객저장('최OO 부부', defaultGoals());
    expect('오류' in 결과).toBe(true);
    if ('오류' in 결과) expect(결과.오류).toContain('최소 1개');
  });

  it('선택하지 않은 목표의 상세값이 저장을 막지 않는다', () => {
    let goals = 목표고르기(defaultGoals(), ['marriage']);
    // 자동차·기타는 고르지 않은 채 값만 넣어 둔다
    goals = updateGoal(goals, 'goal-vehicle', go => ({ ...go, targetAmount: 30_000_000, targetDate: '2030' }));
    goals = updateGoal(goals, 'goal-travel', go => ({ ...go, targetAmount: 5_000_000 }));
    const 결과 = 신규고객저장('정OO 부부', goals);
    expect('레코드' in 결과).toBe(true);
  });

  it('기타 목표 이름이 비어 있으면 저장되지 않는다', () => {
    const goals = addCustomGoal(목표고르기(defaultGoals(), ['marriage']));
    const 결과 = 신규고객저장('한OO 부부', goals);
    expect('오류' in 결과).toBe(true);
    if ('오류' in 결과) expect(결과.오류).toContain('기타 목표의 이름');
  });

  it('평균값 적용 버튼이 21,390,000원을 넣고 사용자 값은 지키며, 그 결과가 저장된다', () => {
    let goals = 목표고르기(defaultGoals(), ['marriage']);
    goals = updateGoal(goals, 'goal-marriage', go => applyMarriageAverage(go));
    const 적용 = findGoal(goals, 'marriage') as FinancialGoal & { type: 'marriage' };
    expect(적용.details.결혼서비스비용).toBe(결혼서비스참고값.금액);
    expect(적용.targetAmount).toBe(21_390_000);

    // 사용자가 값을 고친 뒤 다시 눌러도 덮어쓰지 않는다
    goals = updateGoal(goals, 'goal-marriage', go => {
      if (go.type !== 'marriage') return go;
      return { ...go, details: { ...go.details, 결혼서비스비용: 25_000_000 } };
    });
    goals = updateGoal(goals, 'goal-marriage', go => applyMarriageAverage(go));
    const 이후 = findGoal(goals, 'marriage') as FinancialGoal & { type: 'marriage' };
    expect(이후.details.결혼서비스비용).toBe(25_000_000);

    const 결과 = 신규고객저장('오OO 부부', goals);
    expect('레코드' in 결과 && 결과.레코드.input.결혼비용).toBe(25_000_000);
  });
});

describe('새로고침 후 유지', () => {
  it('목표와 출처 메타데이터가 저장·재읽기를 지나도 그대로다', () => {
    let goals = 목표고르기(defaultGoals(), ['housing', 'vehicle']);
    goals = updateGoal(goals, 'goal-housing', go => ({
      ...go,
      targetAmount: 1_320_000_000,
      source: {
        kind: 'market-lookup' as const,
        label: '국토교통부 아파트 매매 실거래가 · 중간값 · 2025-11 ~ 2026-10 · 5건',
        url: 'https://www.data.go.kr/data/15126469/openapi.do',
        referenceDate: '2025-11 ~ 2026-10',
        checkedAt: '2026-11-09T01:33:09.513Z',
      },
    }));
    goals = updateGoal(goals, 'goal-vehicle', go => ({
      ...go,
      targetAmount: 18_500_000,
      source: { kind: 'manual' as const, label: '직접 입력 (자동차365 확인 후)', checkedAt: '2026-11-09T01:40:00.000Z' },
      details: { 구분: '중고차', 제조사: '현대', 대표차명: '아반떼', 모델: '모던', 연식: 2022, 예상가격: 18_500_000 },
    } as FinancialGoal));

    const 저장 = 신규고객저장('윤OO 부부', goals);
    expect('레코드' in 저장).toBe(true);
    if (!('레코드' in 저장)) return;

    const 다시 = migrateStored(serialize([저장.레코드]), null, null, null, null);
    expect(다시.clients).toHaveLength(1);
    const c = 다시.clients[0]!;
    expect(c.goals).toEqual(저장.레코드.goals);
    expect(findGoal(c.goals, 'housing')!.source.checkedAt).toBe('2026-11-09T01:33:09.513Z');
    expect(findGoal(c.goals, 'housing')!.source.referenceDate).toBe('2025-11 ~ 2026-10');
    expect(findGoal(c.goals, 'vehicle')!.source.label).toContain('자동차365');
    const v = findGoal(c.goals, 'vehicle') as FinancialGoal & { type: 'vehicle' };
    expect(v.details.연식).toBe(2022);
  });

  it('여러 고객을 함께 저장해도 목표가 섞이지 않는다', () => {
    const a = 신규고객저장('가OO 부부', 목표고르기(defaultGoals(), ['marriage']));
    const b = 신규고객저장('나OO 부부', 목표고르기(defaultGoals(), ['housing', 'retirement']));
    expect('레코드' in a && '레코드' in b).toBe(true);
    if (!('레코드' in a) || !('레코드' in b)) return;
    const 저장 = serialize([sampleClient(), a.레코드, { ...b.레코드, id: 'LP-2026-zzzz9999' }]);
    const 다시 = migrateStored(저장, null, null, null, null);
    expect(다시.clients).toHaveLength(3);
    expect(selectedGoals(다시.clients[1]!.goals).map(g => g.type)).toEqual(['marriage']);
    expect(selectedGoals(다시.clients[2]!.goals).map(g => g.type).sort()).toEqual(['housing', 'retirement']);
    expect(selectedGoals(다시.clients[0]!.goals).map(g => g.type).sort()).toEqual(['childcare', 'housing', 'marriage', 'retirement']);
  });
});

describe('기존 로그인과 보호 라우트', () => {
  it('데모 계정 아이디·비밀번호가 1234 로 유지된다', () => {
    expect(DEMO_USERNAME).toBe('1234');
    expect(DEMO_PASSWORD).toBe('1234');
  });
});
