import { defaultInput, type PersonaInput } from './data/persona';
import { householdFromPersona, personaFromHousehold } from './household/project';
import type { HouseholdPlanInput } from './household/types';
import { applyGoalsToInput, sampleGoals, type FinancialGoal } from './goals';
import { 매매가복구 } from './housing-price';
import { 기본배분설정, type 자산배분설정 } from './allocation/allocation';
import { 신생아특례 } from './calc/improve';
import { 은퇴비교, 은퇴시뮬레이션, 은퇴전적립, 적자연도, 노후결론만들기, 퇴직연금기본, type 생활수준, type 생활비방식, type 퇴직연금설정 } from './calc/retirement';

export type PlanSettings = {
  selected: '전세' | '반전세' | '월세';
  /**
   * @deprecated A7·D4 — 신생아 특례 대환을 화면·계산에서 모두 뺐다.
   * 옛 저장 자료를 읽을 수 있게 필드만 남긴다. 계산에 쓰지 않는다.
   */
  대환적용: boolean;
  /** @deprecated 위와 같다. */
  대환금리: number;
  투자수익률: number;
  노후충격: boolean;
  생활수준: 생활수준;
  생활비방식: 생활비방식;
  보수적연금: boolean;
  퇴직급여반영: boolean;
  퇴직연금설정: 퇴직연금설정;
  연금override: { 국민: number | null; 공무원: number | null };
};

export function defaultSettings(): PlanSettings {
  return { selected: '반전세', 대환적용: true, 대환금리: 신생아특례.기본금리,
    투자수익률: .03, 노후충격: false, 생활수준: '적정', 생활비방식: '직전70',
    보수적연금: false, 퇴직급여반영: true,
    퇴직연금설정: { 유형: 퇴직연금기본.유형, 적립률: 퇴직연금기본.적립률, 수익률: 퇴직연금기본.수익률 },
    연금override: { 국민: null, 공무원: null } };
}

/** 비교 화면과 리포트가 공유하는 유일한 설계 결과. */
export function calculatePlan(input: PersonaInput, settings: PlanSettings) {
  const options = {
    생활수준: settings.생활수준, 생활비방식: settings.생활비방식, 보수적연금: settings.보수적연금,
    충격적용: settings.노후충격, 퇴직급여반영: settings.퇴직급여반영, 퇴직연금: settings.퇴직연금설정,
    연금: { 국민연금월액: settings.연금override.국민, 공무원연금월액: settings.연금override.공무원 },
  };
  // A7·D4: 신생아 특례 대환을 기본 계산에서 뺐다. 혜택을 자동으로 더하지 않는다.
  const 선택노후 = 은퇴시뮬레이션(input, settings.selected, settings.투자수익률, options);
  const 적립 = 은퇴전적립(input, settings.selected, settings.투자수익률, settings.노후충격, settings.퇴직급여반영, settings.퇴직연금설정);
  const 적자 = 적자연도(input, settings.selected);
  return { 선택노후, 적립, 적자, 노후: 은퇴비교(input, settings.selected, options),
    결론: 노후결론만들기(input, 선택노후, 적립.적립연수, 적자) };
}

export type ClientRecord = {
  id: string; name: string; notes: string; isExample: boolean;
  createdAt: string; updatedAt: string;
  /**
   * 저장 자료의 모양 버전. 4 = 가구 모델(`household`) 을 포함한다.
   * 마이그레이션이 이 값을 보고 한 번만 변환한다.
   */
  schemaVersion: number;
  /**
   * 가구·구성원·자산·부채·목표의 **기준 모델**. 등록·수정 폼이 이 값을 고치고,
   * 엔진 입력(`input`)은 `personaFromHousehold` 로 투영한 결과다.
   */
  household: HouseholdPlanInput;
  /**
   * 실제 상담 기록·명시적 저장으로 갱신하는 날짜. 수정일(`updatedAt`)과 다르다 —
   * 「최근 상담일」 자리에 수정일을 쓰지 않는다 (로드맵 C3).
   */
  lastConsultedAt: string | null;
  /**
   * 제출 사례로 지정된 고객인지. `isExample` 과 **별개**다 (로드맵 C2).
   * 한 번에 한 명만 true 이고, 자동으로 지정하지 않는다.
   */
  submissionCase: boolean;
  input: PersonaInput; initialInput: PersonaInput; settings: PlanSettings;
  checklist: Record<string, boolean>; informationChecks: Record<string, boolean>;
  /** 고객이 선택한 재무목표. 선택한 목표만 상담 화면과 리포트에 나온다. */
  goals: FinancialGoal[];
  /**
   * 자산배분 설정 — 사용자 조정값과 「배분안 적용」 스냅샷.
   * `적용` 이 null 인 동안은 노후·현금흐름·리포트의 기존 계산을 바꾸지 않는다.
   */
  allocation: 자산배분설정;
};

/** 현재 저장 자료의 모양 버전 — `lib/client-migrate.ts` 의 `STORAGE_VERSION` 과 같이 간다. */
export const SCHEMA_VERSION = 4;

export function sampleClient(): ClientRecord {
  return { id: 'LP-2026-0004', name: '김OO 부부', notes: '결혼 · 첫 집 마련 · 두 자녀 · 노후 준비',
    isExample: true, createdAt: '2026-10-28T00:00:00.000Z', updatedAt: '2026-10-28T00:00:00.000Z',
    schemaVersion: SCHEMA_VERSION,
    household: householdFromPersona(defaultInput, { 예시고객: true }),
    // 예시 고객은 2026-10-28 상담 기록을 기준으로 둔다 (수정일과 분리).
    lastConsultedAt: '2026-10-28T00:00:00.000Z',
    // 제출 사례 지정 — 팀 결정 D1(B안 가상 김OO 부부). 다른 고객을 자동 지정하지 않는다.
    submissionCase: true,
    input: { ...defaultInput }, initialInput: { ...defaultInput }, settings: defaultSettings(), checklist: {}, informationChecks: {},
    goals: sampleGoals(defaultInput), allocation: 기본배분설정() };
}

// ---------------------------------------------------------------------------
// 가구 모델 ↔ 엔진 입력 동기화
// ---------------------------------------------------------------------------

/**
 * 가구 모델에서 엔진 입력을 만들고 선택한 재무목표를 얹는다.
 *
 * 저장·마이그레이션·폼이 모두 이 함수를 쓴다 — `input` 은 **파생값**이고,
 * 사람이 고치는 값은 `household` 와 `goals` 다.
 */
export function 입력만들기(
  household: HouseholdPlanInput,
  goals: FinancialGoal[],
  /** 등록 당시 희망 매매가. 불일치 복구의 비교에만 쓰고, 현재 값을 이 금액으로 되돌리지 않는다. */
  등록시희망매매가?: number | null,
): PersonaInput {
  const 정합 = 매매가복구(household, goals, 등록시희망매매가);
  // 어느 가격이 의도인지 모르면 목표 금액으로 가구 가격을 덮지 않는다.
  const 계산목표 = 정합.충돌
    ? 정합.goals.map(g => (
      g.type === 'housing' && g.selected && (g.details.거래유형 ?? '매매') === '매매'
        ? { ...g, targetAmount: 정합.household.housing.희망매매가 }
        : g
    ))
    : 정합.goals;
  const 투영 = personaFromHousehold(정합.household);
  const 적용 = applyGoalsToInput(투영, 계산목표);
  // 자녀 목표를 끄면 숨은 기본 자녀를 빼지만, 가구에 등록된 자녀는 유지한다.
  const 자녀목표 = 정합.goals.find(g => g.type === 'childcare');
  if (정합.household.children.length > 0 && !자녀목표?.selected && 적용.자녀수 !== 투영.자녀수) {
    return { ...적용, 자녀수: 투영.자녀수 };
  }
  return 적용;
}

/** 가구 모델·목표에서 엔진 입력을 다시 만들어 레코드에 반영한다. */
export function 입력다시만들기(client: ClientRecord): ClientRecord {
  return { ...client, input: 입력만들기(client.household, client.goals) };
}

/** 새 고객 레코드. 호출하는 쪽이 필드를 손으로 조립하지 않게 한 곳에 둔다. */
export function 새고객만들기(args: {
  id: string;
  name: string;
  notes?: string;
  household: HouseholdPlanInput;
  goals: FinancialGoal[];
  now?: string;
  isExample?: boolean;
}): ClientRecord {
  const now = args.now ?? new Date().toISOString();
  const input = 입력만들기(args.household, args.goals);
  return {
    id: args.id,
    name: args.name,
    notes: args.notes ?? '',
    isExample: args.isExample ?? false,
    createdAt: now,
    updatedAt: now,
    schemaVersion: SCHEMA_VERSION,
    household: args.household,
    // 등록만으로는 상담한 것이 아니다 — 상담 기록이 생길 때 채운다.
    lastConsultedAt: null,
    submissionCase: false,
    input,
    initialInput: { ...input },
    settings: defaultSettings(),
    checklist: {},
    informationChecks: {},
    goals: args.goals,
    allocation: 기본배분설정(),
  };
}
