import { defaultInput, type PersonaInput } from './data/persona';
import { sampleGoals, type FinancialGoal } from './goals';
import { 기본배분설정, type 자산배분설정 } from './allocation/allocation';
import { 신생아특례, 신생아특례대환 } from './calc/improve';
import { 은퇴비교, 은퇴시뮬레이션, 은퇴전적립, 적자연도, 노후결론만들기, 퇴직연금기본, type 생활수준, type 생활비방식, type 퇴직연금설정 } from './calc/retirement';

export type PlanSettings = {
  selected: '전세' | '반전세' | '월세';
  대환적용: boolean;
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
  const 개선 = 신생아특례대환(input, settings.대환금리);
  const 선택노후 = 은퇴시뮬레이션(input, settings.selected, settings.투자수익률, options);
  const 적립 = 은퇴전적립(input, settings.selected, settings.투자수익률, settings.노후충격, settings.퇴직급여반영, settings.퇴직연금설정);
  const 적자 = 적자연도(input, settings.selected);
  return { 개선, 선택노후, 적립, 적자, 노후: 은퇴비교(input, settings.selected, options),
    결론: 노후결론만들기(input, 선택노후, 적립.적립연수, 적자) };
}

export type ClientRecord = {
  id: string; name: string; notes: string; isExample: boolean;
  createdAt: string; updatedAt: string;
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

export function sampleClient(): ClientRecord {
  return { id: 'LP-2026-0004', name: '김OO 부부', notes: '결혼 · 첫 집 마련 · 두 자녀 · 노후 준비',
    isExample: true, createdAt: '2026-10-28T00:00:00.000Z', updatedAt: '2026-10-28T00:00:00.000Z',
    input: { ...defaultInput }, initialInput: { ...defaultInput }, settings: defaultSettings(), checklist: {}, informationChecks: {},
    goals: sampleGoals(defaultInput), allocation: 기본배분설정() };
}
