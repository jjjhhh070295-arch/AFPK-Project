import { describe, expect, it } from 'vitest';

import { 기본배분설정 } from '../allocation/allocation';
import { defaultInput, type PersonaInput } from '../data/persona';
import { defaultSettings, sampleClient, type ClientRecord } from '../plan';
import { validateInput } from '../client-fields';
import {
  EXAMPLE_CLIENT_ID,
  LEGACY_CHECKLIST_KEY,
  STORAGE_KEY,
  STORAGE_KEY_V1,
  STORAGE_KEY_V2,
  STORAGE_VERSION,
  ensureGoalCatalog,
  migrateStored,
  normalizeClient,
  serialize,
  type LegacyClientRecord,
} from '../client-migrate';
import {
  addCustomGoal,
  applyChildcareAverage,
  applyGoalsToInput,
  applyMarriageAverage,
  canApplyMarriageAverage,
  defaultGoals,
  findGoal,
  goalCatalog,
  goalLabel,
  marriageTotal,
  removeGoal,
  resizeBirthYears,
  sampleGoals,
  selectedGoals,
  updateGoal,
  validateGoalSelection,
  validateGoals,
  결혼서비스참고값,
  물가환산,
  영유아월양육비참고값,
  반영전,
  type FinancialGoal,
} from '../goals';

/** v1 고객 레코드 (goals 없음) */
function v1Client(patch: Partial<Omit<LegacyClientRecord, 'goals'>> = {}): Omit<LegacyClientRecord, 'goals'> {
  return {
    id: 'LP-2026-9001',
    name: '박OO · 이OO 부부',
    notes: '결혼 자금과 첫 집',
    isExample: false,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    allocation: 기본배분설정(),
    input: { ...defaultInput, 결혼비용: 62_000_000, 희망매매가: 900_000_000 },
    initialInput: { ...defaultInput, 결혼비용: 62_000_000, 희망매매가: 900_000_000 },
    settings: { ...defaultSettings(), selected: '월세', 투자수익률: 0.045 },
    checklist: { T2: true },
    informationChecks: { C03: true },
    ...patch,
  };
}

function storedV1(clients: Omit<LegacyClientRecord, 'goals'>[]): string {
  return JSON.stringify({ version: 1, clients });
}

describe('재무목표 데이터 모델', () => {
  it('기본 목표 10개를 모두 선택 안 함 상태로 만든다', () => {
    const goals = defaultGoals();
    expect(goals).toHaveLength(10);
    expect(goals.every(g => !g.selected)).toBe(true);
    expect(goals.map(g => g.type)).toEqual(goalCatalog.map(d => d.type));
    // 상세값은 빈칸에서 시작한다
    expect(findGoal(goals, 'marriage')).toMatchObject({ targetAmount: null, targetDate: null });
    expect(marriageTotal((findGoal(goals, 'marriage') as FinancialGoal & { type: 'marriage' }).details)).toBeNull();
  });

  it('예시 고객은 결혼·자녀·내 집 마련·노후가 선택된 상태이고 기존 입력값을 유지한다', () => {
    const goals = sampleGoals(defaultInput);
    expect(selectedGoals(goals).map(g => g.type).sort()).toEqual(['childcare', 'housing', 'marriage', 'retirement']);
    expect(findGoal(goals, 'marriage')!.targetAmount).toBe(50_000_000);
    expect(findGoal(goals, 'housing')!.targetAmount).toBe(1_400_000_000);
    const childcare = findGoal(goals, 'childcare') as FinancialGoal & { type: 'childcare' };
    expect(childcare.details.자녀수).toBe(2);
    expect(childcare.details.출산예정연도).toEqual([defaultInput.첫째출생연도, defaultInput.둘째출생연도]);
  });

  it('자동차·여행·창업 등은 현금흐름 반영 전으로 표시된다', () => {
    const goals = defaultGoals();
    for (const type of ['vehicle', 'travel', 'startup', 'education', 'emergency', 'debt'] as const) {
      expect(반영전(findGoal(goals, type)!)).toBe(true);
    }
    for (const type of ['marriage', 'childcare', 'housing', 'retirement'] as const) {
      expect(반영전(findGoal(goals, type)!)).toBe(false);
    }
  });

  it('최소 1개 목표를 선택해야 저장할 수 있고, 선택하지 않은 목표의 상세값은 저장을 막지 않는다', () => {
    const goals = defaultGoals();
    expect(validateGoalSelection(goals)).not.toBeNull();

    // 선택하지 않은 자동차 목표에 값만 넣어도 여전히 저장 불가 (선택 0개)
    const 값만 = updateGoal(goals, 'goal-vehicle', g => ({ ...g, targetAmount: 30_000_000 }));
    expect(validateGoalSelection(값만)).not.toBeNull();

    // 결혼만 선택하면 저장 가능. 자동차 상세값은 문제되지 않는다.
    const 선택 = updateGoal(값만, 'goal-marriage', g => ({ ...g, selected: true }));
    expect(validateGoalSelection(선택)).toBeNull();
  });

  it('기타 목표를 여러 개 추가·삭제할 수 있고 이름이 없으면 저장을 막는다', () => {
    let goals = defaultGoals();
    goals = addCustomGoal(goals);
    goals = addCustomGoal(goals);
    const customs = goals.filter(g => g.type === 'custom');
    expect(customs).toHaveLength(2);
    expect(new Set(customs.map(g => g.id)).size).toBe(2);
    expect(validateGoalSelection(goals)).toBe('기타 목표의 이름을 입력해 주세요.');

    goals = updateGoal(goals, customs[0]!.id, g => ({ ...g, title: '대학원 학비' }));
    goals = removeGoal(goals, customs[1]!.id);
    expect(goals.filter(g => g.type === 'custom')).toHaveLength(1);
    expect(validateGoalSelection(goals)).toBeNull();
    expect(goalLabel(goals.find(g => g.type === 'custom')!)).toBe('대학원 학비');
  });

  it('기본 목표는 삭제되지 않는다', () => {
    const goals = defaultGoals();
    expect(removeGoal(goals, 'goal-marriage')).toHaveLength(10);
  });
});

describe('결혼·양육비 참고값', () => {
  it('평균 적용 버튼이 21,390,000원을 넣는다', () => {
    const goal = findGoal(defaultGoals(), 'marriage')!;
    expect(canApplyMarriageAverage(goal)).toBe(true);
    const applied = applyMarriageAverage(goal) as FinancialGoal & { type: 'marriage' };
    expect(applied.details.결혼서비스비용).toBe(21_390_000);
    expect(결혼서비스참고값.금액).toBe(21_390_000);
    // 합계가 목표금액으로 반영된다
    expect(applied.targetAmount).toBe(21_390_000);
    expect(applied.source.kind).toBe('official-average');
    expect(applied.source.referenceDate).toBe('2026-02');
  });

  it('사용자가 이미 넣은 값을 평균값이 덮어쓰지 않는다', () => {
    const goal = findGoal(defaultGoals(), 'marriage') as FinancialGoal & { type: 'marriage' };
    const 사용자값 = { ...goal, details: { ...goal.details, 결혼서비스비용: 18_000_000 } } as FinancialGoal;
    expect(canApplyMarriageAverage(사용자값)).toBe(false);
    const 적용 = applyMarriageAverage(사용자값) as FinancialGoal & { type: 'marriage' };
    expect(적용.details.결혼서비스비용).toBe(18_000_000);
    expect(적용).toEqual(사용자값);
  });

  it('결혼 상세 합계가 목표금액이 된다', () => {
    let goal = findGoal(defaultGoals(), 'marriage') as FinancialGoal & { type: 'marriage' };
    goal = { ...goal, details: { 결혼서비스비용: 21_390_000, 혼수예물: 15_000_000, 신혼여행: 6_000_000, 기타비용: 2_000_000 } };
    expect(marriageTotal(goal.details)).toBe(44_390_000);
  });

  it('양육비 평균은 80.7만 원이고 직접 설정을 켤 때만 계산에 쓰인다', () => {
    const goal = findGoal(defaultGoals(), 'childcare') as FinancialGoal & { type: 'childcare' };
    expect(영유아월양육비참고값.금액).toBe(807_000);
    const applied = applyChildcareAverage(goal) as FinancialGoal & { type: 'childcare' };
    expect(applied.details.월양육비).toBe(807_000);
    // 평균을 넣어도 직접 설정은 꺼진 상태 → 기존 연령별 표를 계속 쓴다
    expect(applied.details.월양육비직접설정).toBe(false);
  });

  it('기준연도 금액과 물가 환산액을 구분한다', () => {
    expect(물가환산(807_000, 2023, 2023, 0.02)).toBe(807_000);
    expect(물가환산(807_000, 2023, 2027, 0.02)).toBe(Math.round(807_000 * Math.pow(1.02, 4)));
    expect(물가환산(807_000, 2023, 2027, 0.02)).toBeGreaterThan(807_000);
  });

  it('자녀 수를 바꾸면 출산예정연도 칸이 따라온다', () => {
    const goal = findGoal(defaultGoals(), 'childcare') as FinancialGoal & { type: 'childcare' };
    expect(resizeBirthYears(goal.details, 2).출산예정연도).toEqual([null, null]);
    const 둘 = resizeBirthYears({ ...goal.details, 출산예정연도: [2029, 2031] }, 1);
    expect(둘.출산예정연도).toEqual([2029]);
    expect(resizeBirthYears(goal.details, 0).출산예정연도).toEqual([]);
    expect(resizeBirthYears(goal.details, null).자녀수).toBeNull();
  });
});

describe('목표 → 입력값 동기화', () => {
  it('선택한 결혼·주택·자녀 목표만 입력값에 반영한다', () => {
    let goals = sampleGoals(defaultInput);
    goals = updateGoal(goals, 'goal-marriage', g => ({ ...g, targetAmount: 70_000_000, details: { 결혼서비스비용: 70_000_000, 혼수예물: null, 신혼여행: null, 기타비용: null } } as FinancialGoal));
    goals = updateGoal(goals, 'goal-housing', g => ({ ...g, targetAmount: 1_100_000_000 }));
    const out = applyGoalsToInput(defaultInput, goals);
    expect(out.결혼비용).toBe(70_000_000);
    expect(out.희망매매가).toBe(1_100_000_000);
    expect(validateInput(out)).toBeNull();
  });

  it('선택하지 않은 목표의 값은 입력값에 들어가지 않는다', () => {
    let goals = defaultGoals(); // 전부 선택 안 함
    goals = updateGoal(goals, 'goal-marriage', g => ({ ...g, targetAmount: 999_000_000, details: { 결혼서비스비용: 999_000_000, 혼수예물: null, 신혼여행: null, 기타비용: null } } as FinancialGoal));
    goals = updateGoal(goals, 'goal-housing', g => ({ ...g, targetAmount: 1 }));
    const out = applyGoalsToInput(defaultInput, goals);
    expect(out.결혼비용).toBe(defaultInput.결혼비용);
    expect(out.희망매매가).toBe(defaultInput.희망매매가);
    // 자녀 목표를 고르지 않았으면 숨은 자녀 기본값도 현금흐름에 들어가지 않는다
    expect(out.자녀수).toBe(0);
  });

  it('금액 목표를 모두 고르지 않으면 입력값 객체를 그대로 돌려준다', () => {
    // 자녀 목표만 기존 계획대로 선택 → 바뀔 값이 없다
    const goals = updateGoal(defaultGoals(), 'goal-childcare', g => ({
      ...g, selected: true,
      details: { 자녀수: defaultInput.자녀수, 출산예정연도: [defaultInput.첫째출생연도, defaultInput.둘째출생연도], 월양육비직접설정: false, 월양육비: null },
    } as FinancialGoal));
    expect(applyGoalsToInput(defaultInput, goals)).toBe(defaultInput);
  });

  it('값이 비어 있으면 기존 입력값을 그대로 둔다', () => {
    const goals = updateGoal(defaultGoals(), 'goal-housing', g => ({ ...g, selected: true, targetAmount: null }));
    expect(applyGoalsToInput(defaultInput, goals).희망매매가).toBe(defaultInput.희망매매가);
  });

  it('결혼비용은 가산이 아니라 대입이다 — 두 번 차감하지 않는다', () => {
    const goals = updateGoal(defaultGoals(), 'goal-marriage', g => ({ ...g, selected: true, details: { 결혼서비스비용: 30_000_000, 혼수예물: null, 신혼여행: null, 기타비용: null } } as FinancialGoal));
    const once = applyGoalsToInput(defaultInput, goals);
    const twice = applyGoalsToInput(once, goals);
    expect(once.결혼비용).toBe(30_000_000);
    expect(twice.결혼비용).toBe(30_000_000);
  });

  it('자녀 출산 예정 연도를 입력값에 반영한다', () => {
    const goals = updateGoal(defaultGoals(), 'goal-childcare', g => ({
      ...g, selected: true,
      details: { 자녀수: 2, 출산예정연도: [2030, 2033], 월양육비직접설정: false, 월양육비: null },
    } as FinancialGoal));
    const out = applyGoalsToInput(defaultInput, goals);
    expect(out.첫째출생연도).toBe(2030);
    expect(out.둘째출생연도).toBe(2033);
    expect(validateInput(out)).toBeNull();
  });
});

describe('v1 → v2 마이그레이션', () => {
  it('키 이름이 바뀌었다', () => {
    expect(STORAGE_KEY).toBe('lifeplan.clients.v4');
    expect(STORAGE_KEY_V2).toBe('lifeplan.clients.v2');
    expect(STORAGE_KEY_V1).toBe('lifeplan.clients.v1');
    expect(LEGACY_CHECKLIST_KEY).toBe('lifeplan.checklist.v1');
    expect(STORAGE_VERSION).toBe(4);
  });

  it('v1 고객의 입력값·설정·체크리스트를 보존하고 목표를 추가한다', () => {
    const before = v1Client();
    const result = migrateStored(null, null, null, storedV1([before]), null);
    expect(result.migrated).toBe(true);
    expect(result.error).toBeNull();
    expect(result.clients).toHaveLength(1);
    const after = result.clients[0]!;
    expect(after.id).toBe(before.id);
    expect(after.input).toEqual(before.input);
    expect(after.settings).toEqual(before.settings);
    expect(after.checklist).toEqual(before.checklist);
    expect(after.informationChecks).toEqual(before.informationChecks);
    expect(after.goals).toHaveLength(10);
    // 직접 등록한 고객은 결혼·내 집 마련이 선택되고 금액은 기존 입력값에서 온다.
    // 입력값에 자녀 계획이 있으면 자녀 목표도 함께 옮긴다.
    expect(selectedGoals(after.goals).map(g => g.type).sort()).toEqual(['childcare', 'housing', 'marriage']);
    expect(findGoal(after.goals, 'marriage')!.targetAmount).toBe(62_000_000);
    expect(findGoal(after.goals, 'housing')!.targetAmount).toBe(900_000_000);
    const childcare = findGoal(after.goals, 'childcare') as FinancialGoal & { type: 'childcare' };
    expect(childcare.details.자녀수).toBe(2);
    expect(childcare.details.출산예정연도).toEqual([before.input.첫째출생연도, before.input.둘째출생연도]);
  });

  it('자녀 계획이 없는 v1 고객은 자녀 목표를 선택하지 않은 상태로 둔다', () => {
    const 무자녀 = v1Client({
      id: 'LP-2026-9009',
      input: { ...defaultInput, 자녀수: 0 },
      initialInput: { ...defaultInput, 자녀수: 0 },
    });
    const result = migrateStored(null, null, null, storedV1([무자녀]), null);
    const goals = result.clients[0]!.goals;
    expect(selectedGoals(goals).map(g => g.type).sort()).toEqual(['housing', 'marriage']);
    expect(findGoal(goals, 'childcare')!.selected).toBe(false);
  });

  it('기존 김OO 부부는 결혼·자녀·내 집 마련·노후가 선택된 상태로 변환되고 금액이 유지된다', () => {
    const { goals: _drop, ...example } = sampleClient();
    const result = migrateStored(null, null, null, storedV1([example]), null);
    const after = result.clients.find(c => c.id === EXAMPLE_CLIENT_ID)!;
    expect(selectedGoals(after.goals).map(g => g.type).sort()).toEqual(['childcare', 'housing', 'marriage', 'retirement']);
    expect(findGoal(after.goals, 'marriage')!.targetAmount).toBe(50_000_000);
    expect(findGoal(after.goals, 'housing')!.targetAmount).toBe(1_400_000_000);
    const childcare = findGoal(after.goals, 'childcare') as FinancialGoal & { type: 'childcare' };
    expect(childcare.details.출산예정연도).toEqual([2028, 2030]);
    expect(after.input.결혼비용).toBe(50_000_000);
    expect(after.input.희망매매가).toBe(1_400_000_000);
  });

  it('기존 고객을 지우거나 예시 고객 하나로 초기화하지 않는다', () => {
    const { goals: _drop, ...example } = sampleClient();
    const result = migrateStored(null, null, null, storedV1([example, v1Client(), v1Client({ id: 'LP-2026-9002', name: '최OO 부부' })]), null);
    expect(result.clients.map(c => c.id)).toEqual([EXAMPLE_CLIENT_ID, 'LP-2026-9001', 'LP-2026-9002']);
  });

  it('포털 이전 lifeplan.checklist.v1 체크 상태를 예시 고객 레코드로 옮긴다', () => {
    const { goals: _drop, ...example } = sampleClient();
    const legacy = JSON.stringify({ T1: true, T3: true, T5: false });
    const result = migrateStored(null, null, null, storedV1([example, v1Client()]), legacy);
    const migratedExample = result.clients.find(c => c.id === EXAMPLE_CLIENT_ID)!;
    expect(migratedExample.checklist).toEqual({ T1: true, T3: true, T5: false });
    // 직접 등록한 고객에게는 옮기지 않는다 — 포털 이전에는 그 고객이 없었다
    expect(result.clients.find(c => c.id === 'LP-2026-9001')!.checklist).toEqual({ T2: true });
  });

  it('고객 레코드에 이미 있는 체크 상태가 포털 이전 값보다 우선한다', () => {
    const { goals: _drop, ...example } = sampleClient();
    const withCheck = { ...example, checklist: { T1: false } };
    const result = migrateStored(null, null, null, storedV1([withCheck]), JSON.stringify({ T1: true, T4: true }));
    expect(result.clients[0]!.checklist).toEqual({ T1: false, T4: true });
  });

  it('v1 자료가 없으면 예시 고객으로 시작하고 포털 이전 체크는 살린다', () => {
    const result = migrateStored(null, null, null, null, JSON.stringify({ T1: true }));
    expect(result.clients).toHaveLength(1);
    expect(result.clients[0]!.id).toBe(EXAMPLE_CLIENT_ID);
    expect(result.clients[0]!.checklist).toEqual({ T1: true });
    expect(result.clients[0]!.goals).toHaveLength(10);
  });

  it('마이그레이션을 여러 번 실행해도 목표가 중복되지 않는다', () => {
    const { goals: _drop, ...example } = sampleClient();
    const v1 = storedV1([example, v1Client()]);
    const once = migrateStored(null, null, null, v1, JSON.stringify({ T1: true }));

    // 1) v2 로 저장한 결과를 다시 읽어도 같다
    const twice = migrateStored(serialize(once.clients), null, null, v1, JSON.stringify({ T1: true }));
    expect(twice.clients).toEqual(once.clients);
    expect(twice.migrated).toBe(false);

    // 2) 같은 변환을 세 번 적용해도 목표 수·id 가 그대로다
    const thrice = migrateStored(serialize(twice.clients), null, null, v1, JSON.stringify({ T1: true }));
    expect(thrice.clients).toEqual(once.clients);
    for (const client of thrice.clients) {
      expect(client.goals).toHaveLength(10);
      expect(new Set(client.goals.map(g => g.id)).size).toBe(client.goals.length);
    }
  });

  it('카탈로그 보정은 멱등이고 기존 목표를 바꾸지 않는다', () => {
    const goals = sampleGoals(defaultInput);
    expect(ensureGoalCatalog(goals)).toEqual(goals);
    // 목표 두 개를 지워도 다시 채워지고, 남은 목표는 그대로다
    const 일부 = goals.filter(g => g.type !== 'travel' && g.type !== 'startup');
    const 복원 = ensureGoalCatalog(일부);
    expect(복원).toHaveLength(10);
    expect(findGoal(복원, 'marriage')).toEqual(findGoal(goals, 'marriage'));
    expect(ensureGoalCatalog(복원)).toEqual(복원);
    // 같은 id 가 두 번 들어와도 하나만 남는다
    expect(ensureGoalCatalog([...goals, findGoal(goals, 'marriage')!])).toHaveLength(10);
  });

  it('잘못된 고객 한 건 때문에 전체 목록이 사라지지 않는다', () => {
    const { goals: _drop, ...example } = sampleClient();
    const broken = { ...v1Client({ id: 'LP-2026-9003' }), input: { ...defaultInput, 남편나이: -5 } as PersonaInput };
    const result = migrateStored(null, null, null, storedV1([example, broken, v1Client()]), null);
    expect(result.clients.map(c => c.id)).toEqual([EXAMPLE_CLIENT_ID, 'LP-2026-9001']);
    expect(result.error).toContain('고객 1명');
  });

  it('깨진 JSON 은 오류로 알리고 예시 고객으로 시작한다', () => {
    const result = migrateStored('{{{', null, null, null);
    expect(result.clients).toHaveLength(1);
    expect(result.error).not.toBeNull();
    expect(result.migrated).toBe(false);
  });

  it('새로고침 후에도 목표와 출처 메타데이터가 유지된다', () => {
    const client = sampleClient();
    const withLookup = {
      ...client,
      goals: updateGoal(client.goals, 'goal-housing', g => ({
        ...g,
        targetAmount: 1_250_000_000,
        source: { kind: 'market-lookup' as const, label: '국토교통부 아파트 매매 실거래가', url: 'https://www.data.go.kr/data/15126469/openapi.do', referenceDate: '2025-11~2026-10', checkedAt: '2026-11-09T01:00:00.000Z' },
      })),
    };
    const reread = migrateStored(serialize([withLookup]), null, null, null, null);
    const housing = findGoal(reread.clients[0]!.goals, 'housing')!;
    expect(housing.targetAmount).toBe(1_250_000_000);
    expect(housing.source).toEqual(withLookup.goals.find(g => g.type === 'housing')!.source);
  });

  it('서로 다른 고객의 목표가 섞이지 않는다', () => {
    const a = { ...v1Client({ id: 'LP-2026-9101' }) };
    const b = { ...v1Client({ id: 'LP-2026-9102', input: { ...defaultInput, 결혼비용: 31_000_000, 희망매매가: 700_000_000 }, initialInput: { ...defaultInput, 결혼비용: 31_000_000, 희망매매가: 700_000_000 } }) };
    const result = migrateStored(null, null, null, storedV1([a, b]), null);
    const [ga, gb] = result.clients.map(c => c.goals);
    expect(findGoal(ga!, 'marriage')!.targetAmount).toBe(62_000_000);
    expect(findGoal(gb!, 'marriage')!.targetAmount).toBe(31_000_000);
    expect(findGoal(ga!, 'housing')!.targetAmount).toBe(900_000_000);
    expect(findGoal(gb!, 'housing')!.targetAmount).toBe(700_000_000);

    // 한 고객의 목표를 바꿔도 다른 고객은 그대로다
    const 수정 = updateGoal(ga!, 'goal-marriage', g => ({ ...g, targetAmount: 1 }));
    expect(findGoal(수정, 'marriage')!.targetAmount).toBe(1);
    expect(findGoal(gb!, 'marriage')!.targetAmount).toBe(31_000_000);
  });

  it('저장된 목표 모양을 검증한다', () => {
    expect(validateGoals(defaultGoals())).toBeNull();
    expect(validateGoals('nope')).not.toBeNull();
    expect(validateGoals([{ id: 'x' }])).not.toBeNull();
    expect(validateGoals([...defaultGoals(), findGoal(defaultGoals(), 'marriage')!])).toBe('재무목표가 중복되었습니다.');
    const client = normalizeClient({ ...v1Client(), goals: [{ id: 'bad' }] });
    // 목표가 깨져 있으면 고객을 버리지 않고 목표만 다시 만든다
    expect(client).not.toBeNull();
    expect(client!.goals).toHaveLength(10);
  });
});

describe('예시 고객 레코드', () => {
  it('sampleClient 가 목표를 갖고 있고 검증을 통과한다', () => {
    const client = sampleClient();
    expect(client.goals).toHaveLength(10);
    expect(validateGoals(client.goals)).toBeNull();
    expect(validateGoalSelection(client.goals)).toBeNull();
    expect(validateInput(client.input)).toBeNull();
  });

  it('고객마다 목표 객체가 분리되어 있다', () => {
    const a = sampleClient();
    const b = sampleClient();
    a.goals[0]!.selected = !a.goals[0]!.selected;
    expect(b.goals[0]!.selected).not.toBe(a.goals[0]!.selected);
  });
});
