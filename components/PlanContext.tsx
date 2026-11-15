"use client";

import { createContext, useContext, useMemo } from "react";

import { defaultInput, type PersonaInput } from "../lib/data/persona";
import { 결혼시점자기자금, type 자기자금 } from "../lib/calc/equity";
import { 주거조달, type ScenarioKey, type 조달 } from "../lib/calc/housing";
import { 현금흐름, type 현금흐름결과 } from "../lib/calc/cashflow";
import { calculatePlan, defaultSettings, 입력만들기, type ClientRecord } from "../lib/plan";
import { calculateHouseholdPlan, type PlanResult } from "../lib/household/plan-result";
import { 가구반영 } from "../lib/household/sync";
import {
  ensureAllocation,
  배분보기만들기,
  비중재배분,
  재배분,
  적용만들기,
  복원,
  type 배분보기,
  type 배분항목키,
  type 자산배분설정,
} from "../lib/allocation/allocation";
import type { 자산군 } from "../lib/allocation/portfolio";
import {
  공무원연금추정,
  공무원퇴직수당,
  국민연금추정,
  남편퇴직연금,
  보수적입력,
  type 생활비방식,
  type 생활수준,
  type 연금추정,
  type 퇴직급여,
  type 퇴직연금설정,
} from "../lib/calc/retirement";

export type PlanState = {
  client: ClientRecord;
  /**
   * **이 화면 묶음의 유일한 계산 결과** (로드맵 6쪽).
   *
   * 대시보드·상담·주거비교·실행·자산배분·리포트·FAQ·AI 가 모두 이 값을 읽는다.
   * 아래의 `result`·`equity`·`housing`·`cashflow`·`배분` 은 전부 이 결과에서 꺼낸
   * 것이다 — 화면이 각자 다시 계산하지 않는다.
   */
  plan: PlanResult;
  /**
   * 공개 예시 경로(`/demo`)처럼 저장하지 않는 화면인지.
   * 켜지면 변경은 메모리에만 남고, 로그인이 필요한 경로로 가는 링크를 숨긴다.
   */
  readOnly: boolean;
  result: ReturnType<typeof calculatePlan>;
  updateClient: (update: (client: ClientRecord) => ClientRecord) => void;
  input: PersonaInput;
  setInput: (patch: Partial<PersonaInput>) => void;
  /** 이 고객을 등록했을 때의 입력값으로 되돌린다 */
  reset: () => void;
  /** 이 고객의 등록 시 입력값과 달라진 항목 */
  changed: (keyof PersonaInput)[];

  /** 4단계에서 고른 설계안. 5·6단계가 이 값을 따른다. */
  selected: Exclude<ScenarioKey, "매수">;
  select: (k: Exclude<ScenarioKey, "매수">) => void;
  /** 개선안(신생아 특례 대환)을 설계안에 포함할지 */
  대환적용: boolean;
  set대환적용: (v: boolean) => void;
  /** 신생아 특례 대환 가정 금리 — 2단계와 4단계가 같은 값을 쓴다 */
  대환금리: number;
  set대환금리: (v: number) => void;
  /** 노후 시나리오 가정 수익률 */
  투자수익률: number;
  set투자수익률: (v: number) => void;
  /** 은퇴 직전 −20% 충격 적용 여부 */
  노후충격: boolean;
  set노후충격: (v: boolean) => void;
  /** 노후 생활 수준 — 적정 / 최소 (「패널」 방식일 때만 쓰인다) */
  생활수준: 생활수준;
  set생활수준: (v: 생활수준) => void;
  /** 필요 생활비를 잡는 방식 — 패널 기준 / 은퇴 직전 70% */
  생활비방식: 생활비방식;
  set생활비방식: (v: 생활비방식) => void;
  /** 교원 보수인상률을 물가로 낮춘 보수적 연금 */
  보수적연금: boolean;
  set보수적연금: (v: boolean) => void;
  /** 보수적 가정으로 계산한 공무원연금 (민감도 비교용) */
  공무원연금보수적: 연금추정;

  /** 2층(퇴직급여)을 결과에 반영할지 — 끄면 반영 전 결과를 볼 수 있다 */
  퇴직급여반영: boolean;
  set퇴직급여반영: (v: boolean) => void;
  /** 남편 퇴직연금 유형·가정 (기본 DC) */
  퇴직연금설정: 퇴직연금설정;
  set퇴직연금설정: (patch: 퇴직연금설정) => void;
  /** 남편 퇴직연금 일시금 추정 */
  남편퇴직급여: 퇴직급여;
  /** 아내 공무원 퇴직수당 추정 */
  아내퇴직수당: 퇴직급여;

  /** 공적연금 추정치 (산식 결과) */
  국민연금추정액: 연금추정;
  공무원연금추정액: 연금추정;
  /** 공단 조회값으로 교체한 월액. null 이면 추정치를 쓴다. */
  연금override: { 국민: number | null; 공무원: number | null };
  set연금override: (patch: Partial<{ 국민: number | null; 공무원: number | null }>) => void;

  /** 자산배분 설정(사용자 조정값)과 계산 결과. 「적용」 전에는 기존 계산을 바꾸지 않는다. */
  allocation: 자산배분설정;
  배분: 배분보기;
  set배분: (patch: Partial<자산배분설정>) => void;
  /** 항목 금액 변경 — 잠그지 않은 나머지를 기존 비율대로 조정한다 */
  배분금액변경: (키: 배분항목키, 값: number) => string[];
  배분잠금토글: (키: 배분항목키) => void;
  /** 포트폴리오 비중 변경 — 합 100% 를 유지한다 */
  포트폴리오변경: (자산군: 자산군, 비중: number) => string[];
  /** 「배분안 적용」 — 이 시점의 조정안을 스냅샷으로 굳힌다 */
  배분적용: () => void;
  /** 「추천안으로 복원」 — 배분 설정만 되돌린다 */
  배분복원: () => void;

  equity: 자기자금;
  housing: Record<ScenarioKey, 조달>;
  cashflow: 현금흐름결과;
};

const Ctx = createContext<PlanState | null>(null);

export function PlanProvider({ children, client, onUpdate, readOnly = false }: {
  children: React.ReactNode; client: ClientRecord;
  onUpdate: (update: (client: ClientRecord) => ClientRecord) => void;
  readOnly?: boolean;
}) {
  const { settings } = client;
  const { selected, 대환적용, 대환금리, 투자수익률, 노후충격, 생활수준, 생활비방식, 보수적연금, 퇴직급여반영, 퇴직연금설정, 연금override } = settings;

  // 저장 자료에 배분 설정이 없던 고객도 기본값으로 읽는다 (멱등).
  const allocation = useMemo(() => ensureAllocation(client.allocation), [client.allocation]);

  /**
   * 계산은 **여기서 한 번만** 한다. 화면이 각자 `calculatePlan` 이나 `현금흐름` 을
   * 다시 부르면 예시 고객 기본값으로 되돌아갈 틈이 생긴다 (로드맵 6쪽).
   */
  const plan = useMemo(
    () =>
      calculateHouseholdPlan({
        clientId: client.id,
        household: client.household,
        goals: client.goals,
        settings,
        allocation,
        등록시희망매매가: client.initialInput?.희망매매가,
      }),
    [client.id, client.household, client.goals, settings, allocation, client.initialInput],
  );

  // 아래 값들은 전부 같은 결과에서 꺼낸다 — 다시 계산하지 않는다.
  const input = plan.input;
  const result = useMemo(() => calculatePlan(input, settings), [input, settings]);
  const 배분 = plan.allocation.보기;

  const patchSettings = (patch: Partial<ClientRecord["settings"]>) => onUpdate(c => ({ ...c, settings: { ...c.settings, ...patch } }));
  const patchAllocation = (patch: Partial<자산배분설정>) =>
    onUpdate(c => ({ ...c, allocation: { ...ensureAllocation(c.allocation), ...patch } }));
  const value: PlanState = {
    client, readOnly, plan, result, updateClient: onUpdate, input,
    // 입력 변경은 가구 모델에도 반영한다 — 두 모양이 어긋나면 다음 저장에서 되돌려진다.
    setInput: patch =>
      onUpdate(c => {
        const household = 가구반영(c.household, patch);
        return { ...c, household, input: 입력만들기(household, c.goals) };
      }),
    reset: () => onUpdate(c => ({ ...c, input: 입력만들기(c.household, c.goals), settings: defaultSettings() })),
    changed: (Object.keys(defaultInput) as (keyof PersonaInput)[]).filter(k => input[k] !== client.initialInput[k]),
    selected, select: selected => patchSettings({ selected }),
    대환적용, set대환적용: 대환적용 => patchSettings({ 대환적용 }),
    대환금리, set대환금리: 대환금리 => patchSettings({ 대환금리 }),
    투자수익률, set투자수익률: 투자수익률 => patchSettings({ 투자수익률 }),
    노후충격, set노후충격: 노후충격 => patchSettings({ 노후충격 }),
    생활수준, set생활수준: 생활수준 => patchSettings({ 생활수준 }),
    생활비방식, set생활비방식: 생활비방식 => patchSettings({ 생활비방식 }),
    보수적연금, set보수적연금: 보수적연금 => patchSettings({ 보수적연금 }),
    퇴직급여반영, set퇴직급여반영: 퇴직급여반영 => patchSettings({ 퇴직급여반영 }),
    퇴직연금설정, set퇴직연금설정: patch => patchSettings({ 퇴직연금설정: { ...퇴직연금설정, ...patch } }),
    연금override, set연금override: patch => patchSettings({ 연금override: { ...연금override, ...patch } }),
    남편퇴직급여: 남편퇴직연금(input, 퇴직연금설정),
    아내퇴직수당: 공무원퇴직수당(보수적연금 ? 보수적입력(input) : input),
    국민연금추정액: 국민연금추정(input), 공무원연금추정액: 공무원연금추정(input),
    공무원연금보수적: 공무원연금추정(보수적입력(input)),
    allocation, 배분,
    set배분: patchAllocation,
    배분금액변경: (키, 값) => {
      const { 금액, 경고 } = 재배분(배분.금액, 키, 값, allocation.잠금, 배분.예산.배분가능액);
      patchAllocation({ 월금액: 금액 });
      return 경고;
    },
    배분잠금토글: 키 =>
      patchAllocation({
        잠금: allocation.잠금.includes(키)
          ? allocation.잠금.filter(k => k !== 키)
          : [...allocation.잠금, 키],
      }),
    포트폴리오변경: (자산군, 비중) => {
      const r = 비중재배분(배분.포트폴리오.비중, 자산군, 비중, [], allocation.제약.제외);
      patchAllocation({ 포트폴리오: r.비중 });
      return r.경고;
    },
    배분적용: () => patchAllocation({ 적용: 적용만들기(배분, new Date(), input.희망매매가) }),
    배분복원: () => patchAllocation(복원(allocation)),
    // 같은 결과에서 꺼낸다 (화면별 재계산 금지)
    equity: plan.housing.자기자금, housing: plan.housing.조달, cashflow: plan.cashflow.결과,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlan(): PlanState {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePlan 은 PlanProvider 안에서만 쓸 수 있습니다");
  return v;
}
