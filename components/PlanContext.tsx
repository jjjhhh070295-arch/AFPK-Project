"use client";

import { createContext, useContext, useMemo, useState } from "react";

import { defaultInput, type PersonaInput } from "../lib/data/persona";
import { 결혼시점자기자금, type 자기자금 } from "../lib/calc/equity";
import { 주거조달, type ScenarioKey, type 조달 } from "../lib/calc/housing";
import { 현금흐름, type 현금흐름결과 } from "../lib/calc/cashflow";
import { 신생아특례 } from "../lib/calc/improve";
import {
  공무원연금추정,
  공무원퇴직수당,
  국민연금추정,
  남편퇴직연금,
  보수적입력,
  퇴직연금기본,
  type 생활비방식,
  type 생활수준,
  type 연금추정,
  type 퇴직급여,
  type 퇴직연금설정,
  type 퇴직연금유형,
} from "../lib/calc/retirement";

export type PlanState = {
  input: PersonaInput;
  setInput: (patch: Partial<PersonaInput>) => void;
  /** 엑셀 v4 기본값으로 되돌린다 */
  reset: () => void;
  /** 엑셀 v4 기본값과 달라진 항목 */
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

  equity: 자기자금;
  housing: Record<ScenarioKey, 조달>;
  cashflow: 현금흐름결과;
};

const Ctx = createContext<PlanState | null>(null);

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [input, setInputState] = useState<PersonaInput>(defaultInput);
  const [selected, select] = useState<Exclude<ScenarioKey, "매수">>("반전세");
  const [대환적용, set대환적용] = useState(true);
  const [대환금리, set대환금리] = useState<number>(신생아특례.기본금리);
  const [투자수익률, set투자수익률] = useState(0.03);
  const [노후충격, set노후충격] = useState(false);
  const [생활수준, set생활수준] = useState<생활수준>("적정");
  const [생활비방식, set생활비방식] = useState<생활비방식>("직전70");
  const [보수적연금, set보수적연금] = useState(false);
  const [퇴직급여반영, set퇴직급여반영] = useState(true);
  const [퇴직연금설정, set퇴직연금설정State] = useState<퇴직연금설정>({
    유형: 퇴직연금기본.유형 as 퇴직연금유형,
    적립률: 퇴직연금기본.적립률,
    수익률: 퇴직연금기본.수익률,
  });
  const [연금override, set연금overrideState] = useState<{ 국민: number | null; 공무원: number | null }>({
    국민: null,
    공무원: null,
  });

  const value = useMemo<PlanState>(() => {
    const changed = (Object.keys(defaultInput) as (keyof PersonaInput)[]).filter(
      (k) => input[k] !== defaultInput[k],
    );
    return {
      input,
      setInput: (patch) => setInputState((prev) => ({ ...prev, ...patch })),
      reset: () => {
        setInputState(defaultInput);
        set대환금리(신생아특례.기본금리);
        set투자수익률(0.03);
        set노후충격(false);
        set생활수준("적정");
        set생활비방식("직전70");
        set보수적연금(false);
        set퇴직급여반영(true);
        set퇴직연금설정State({
          유형: 퇴직연금기본.유형 as 퇴직연금유형,
          적립률: 퇴직연금기본.적립률,
          수익률: 퇴직연금기본.수익률,
        });
        set연금overrideState({ 국민: null, 공무원: null });
      },
      changed,
      selected,
      select,
      대환적용,
      set대환적용,
      대환금리,
      set대환금리,
      투자수익률,
      set투자수익률,
      노후충격,
      set노후충격,
      생활수준,
      set생활수준,
      생활비방식,
      set생활비방식,
      보수적연금,
      set보수적연금,
      퇴직급여반영,
      set퇴직급여반영,
      퇴직연금설정,
      set퇴직연금설정: (patch) => set퇴직연금설정State((prev) => ({ ...prev, ...patch })),
      남편퇴직급여: 남편퇴직연금(input, 퇴직연금설정),
      아내퇴직수당: 공무원퇴직수당(보수적연금 ? 보수적입력(input) : input),
      국민연금추정액: 국민연금추정(input),
      공무원연금추정액: 공무원연금추정(input),
      공무원연금보수적: 공무원연금추정(보수적입력(input)),
      연금override,
      set연금override: (patch) => set연금overrideState((prev) => ({ ...prev, ...patch })),
      equity: 결혼시점자기자금(input),
      housing: 주거조달(input),
      cashflow: 현금흐름(input),
    };
  }, [
    input,
    selected,
    대환적용,
    대환금리,
    투자수익률,
    노후충격,
    생활수준,
    생활비방식,
    보수적연금,
    퇴직급여반영,
    퇴직연금설정,
    연금override,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlan(): PlanState {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePlan 은 PlanProvider 안에서만 쓸 수 있습니다");
  return v;
}
