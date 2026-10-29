"use client";

import { createContext, useContext, useMemo, useState } from "react";

import { defaultInput, type PersonaInput } from "../lib/data/persona";
import { 결혼시점자기자금, type 자기자금 } from "../lib/calc/equity";
import { 주거조달, type ScenarioKey, type 조달 } from "../lib/calc/housing";
import { 현금흐름, type 현금흐름결과 } from "../lib/calc/cashflow";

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

  equity: 자기자금;
  housing: Record<ScenarioKey, 조달>;
  cashflow: 현금흐름결과;
};

const Ctx = createContext<PlanState | null>(null);

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [input, setInputState] = useState<PersonaInput>(defaultInput);
  const [selected, select] = useState<Exclude<ScenarioKey, "매수">>("반전세");
  const [대환적용, set대환적용] = useState(true);

  const value = useMemo<PlanState>(() => {
    const changed = (Object.keys(defaultInput) as (keyof PersonaInput)[]).filter(
      (k) => input[k] !== defaultInput[k],
    );
    return {
      input,
      setInput: (patch) => setInputState((prev) => ({ ...prev, ...patch })),
      reset: () => setInputState(defaultInput),
      changed,
      selected,
      select,
      대환적용,
      set대환적용,
      equity: 결혼시점자기자금(input),
      housing: 주거조달(input),
      cashflow: 현금흐름(input),
    };
  }, [input, selected, 대환적용]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlan(): PlanState {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePlan 은 PlanProvider 안에서만 쓸 수 있습니다");
  return v;
}
