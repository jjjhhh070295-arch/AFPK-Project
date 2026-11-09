/**
 * AI 상담 고객별 동작 검증용 테스트 고객 3명.
 *
 * 김OO 부부 전제로 박힌 문장을 찾아내려고 만든다 (`docs/ADVISOR-AUDIT.md`).
 * 테스트 전용이고 화면·시드에는 쓰지 않는다.
 */

import { defaultInput, type PersonaInput } from '../data/persona';
import { defaultGoals, type FinancialGoal } from '../goals';

export type 테스트고객 = {
  이름: string;
  설명: string;
  input: PersonaInput;
  goals: FinancialGoal[];
  /** 고객이 고른 주거안 */
  selected: '전세' | '반전세' | '월세';
};

/** 목표 하나를 선택 상태로 바꾼다. */
function 선택(goals: FinancialGoal[], types: FinancialGoal['type'][]): FinancialGoal[] {
  return goals.map(g => (types.includes(g.type) ? { ...g, selected: true } : { ...g, selected: false }));
}

/**
 * 자녀 수를 바꾼다.
 *
 * 출생연도 필드는 그대로 둔다 — `출생연도들()` 이 `자녀수` 만큼만 잘라 쓰므로
 * 자녀수를 줄이면 없는 자녀는 계산에 들어가지 않는다 (persona.ts 주석 참고).
 */
function 자녀(input: PersonaInput, 수: 0 | 1 | 2): PersonaInput {
  return { ...input, 자녀수: 수 };
}

/** ① 자녀 0명 · 증여 0원 */
export const 고객1_자녀없음: 테스트고객 = {
  이름: '① 자녀 0명 · 증여 0원',
  설명: '자녀 계획이 없고 양가 증여·축의금도 없다. 출산·증여 질문이 의미가 없다.',
  input: {
    ...자녀(defaultInput, 0),
    양가증여: 0,
    축의금: 0,
    남편청약저축: 0,
    아내공제회: 0,
  },
  goals: 선택(defaultGoals(), ['marriage', 'housing', 'retirement']),
  selected: '반전세',
};

/** ② 자녀 1명 · 월세 */
export const 고객2_자녀하나_월세: 테스트고객 = {
  이름: '② 자녀 1명 · 월세',
  설명: '자녀 한 명, 주거는 월세를 골랐다. 「반전세 기준」·「둘째」 전제가 틀린다.',
  input: 자녀(defaultInput, 1),
  goals: 선택(defaultGoals(), ['marriage', 'childcare', 'housing', 'retirement']),
  selected: '월세',
};

/**
 * ③ 고소득 · 매수 가능
 *
 * 자기자금과 소득을 크게 올려 희망 주택을 실제로 살 수 있게 만든다.
 * 「지금 조건으로는 어렵습니다」가 정반대가 되는 고객이다.
 */
export const 고객3_고소득: 테스트고객 = {
  이름: '③ 고소득 · 매수 가능',
  설명: '소득·자산이 크고 희망 주택이 저렴해 매수가 가능하다. 「어렵습니다」가 틀린다.',
  input: {
    ...자녀(defaultInput, 0),
    남편세전연봉: 250_000_000,
    남편예금: 700_000_000,
    남편투자자산: 300_000_000,
    아내예금: 250_000_000,
    희망매매가: 700_000_000,
    양가증여: 100_000_000,
  },
  goals: 선택(defaultGoals(), ['marriage', 'housing', 'retirement']),
  selected: '반전세',
};

export const 테스트고객들 = [고객1_자녀없음, 고객2_자녀하나_월세, 고객3_고소득];
