/**
 * 자녀 수 0·1·2명 회귀 테스트.
 *
 * 엔진은 원래 두 자녀를 전제로 `첫째출생연도`·`둘째출생연도` 를 여러 파일에서
 * 직접 읽었다. 이제 모든 자녀 계산은 `출생연도들()` 을 거친다 — 자녀 수를
 * 줄이면 없는 자녀가 계산에 들어가지 않아야 한다.
 *
 * 자녀 2명(엑셀 v4 기본값)에서의 수치는 `excel-parity.test.ts` 가 지킨다.
 */

import { describe, expect, it } from "vitest";

import { defaultInput, 자녀목록, 출생연도들, 최대자녀수, type PersonaInput } from "../../data/persona";
import { 육아휴직개월 } from "../income";
import { 공통현금흐름, 연도목록, 연양육비, 육아휴직수당, 자녀지원금, 현금흐름 } from "../cashflow";
import { 신생아특례대환 } from "../improve";
import { 은퇴시뮬레이션 } from "../retirement";
import { defaultGoals } from "../../goals";
import { 사전질문 } from "../../advisor";
import { calculatePlan, defaultSettings } from "../../plan";
import { validateInput } from "../../client-fields";

const 자녀수별 = (자녀수: number): PersonaInput => ({ ...defaultInput, 자녀수 });
const 무자녀 = 자녀수별(0);
const 한자녀 = 자녀수별(1);
const 두자녀 = 자녀수별(2);

describe("출생연도들 / 자녀목록", () => {
  it("자녀 수만큼만 돌려준다", () => {
    expect(출생연도들(무자녀)).toEqual([]);
    expect(출생연도들(한자녀)).toEqual([defaultInput.첫째출생연도]);
    expect(출생연도들(두자녀)).toEqual([defaultInput.첫째출생연도, defaultInput.둘째출생연도]);
  });

  it("범위를 벗어난 자녀 수는 0~2명으로 자른다", () => {
    expect(출생연도들(자녀수별(-3))).toEqual([]);
    expect(출생연도들(자녀수별(9))).toHaveLength(최대자녀수);
    expect(출생연도들(자녀수별(1.7))).toHaveLength(1);
  });

  it("첫만남이용권은 자녀 순서대로 붙는다", () => {
    expect(자녀목록(무자녀)).toEqual([]);
    expect(자녀목록(한자녀)).toEqual([{ 출생: defaultInput.첫째출생연도, 첫만남: defaultInput.첫만남첫째 }]);
    expect(자녀목록(두자녀)).toEqual([
      { 출생: defaultInput.첫째출생연도, 첫만남: defaultInput.첫만남첫째 },
      { 출생: defaultInput.둘째출생연도, 첫만남: defaultInput.첫만남둘째 },
    ]);
  });
});

describe("자녀 수 0명", () => {
  it("육아휴직·휴직수당·지원금·양육비가 모두 0이다", () => {
    for (const 연도 of 연도목록(무자녀)) {
      expect(육아휴직개월(무자녀, 연도)).toBe(0);
      expect(육아휴직수당(무자녀, 연도)).toBe(0);
      expect(자녀지원금(무자녀, 연도)).toBe(0);
      expect(연양육비(무자녀, 연도)).toBe(0);
    }
  });

  it("자녀 나이 칸이 모두 비어 있다", () => {
    for (const row of 공통현금흐름(무자녀)) {
      expect(row.첫째나이).toBeNull();
      expect(row.둘째나이).toBeNull();
    }
  });

  it("현금흐름이 오류 없이 계산되고 여유가 두 자녀보다 많다", () => {
    const 무 = 현금흐름(무자녀);
    const 둘 = 현금흐름(두자녀);
    for (const key of ["전세", "반전세", "월세"] as const) {
      expect(Number.isFinite(무.시나리오[key].최저월여유)).toBe(true);
      expect(Number.isFinite(무.시나리오[key].최종누적여유)).toBe(true);
      // 양육비·휴직이 없으므로 누적 여유가 더 크다
      expect(무.시나리오[key].최종누적여유).toBeGreaterThan(둘.시나리오[key].최종누적여유);
    }
  });

  it("노후 시뮬레이션도 오류 없이 돌아간다", () => {
    const r = 은퇴시뮬레이션(무자녀, "반전세", 0.03, {});
    expect(Number.isFinite(r.최종잔액)).toBe(true);
    expect(Number.isFinite(r.최종잔액실질)).toBe(true);
  });

  it("상담 질문도 자녀 없는 가정으로 답한다", () => {
    const ctx = { input: 무자녀, goals: defaultGoals(), selected: "반전세" as const };
    for (const q of 사전질문) {
      const a = q.answer(ctx);
      expect(a.본문.length).toBeGreaterThan(0);
      expect(a.본문.every((줄) => !줄.includes("undefined") && !줄.includes("NaN"))).toBe(true);
    }
    // 자녀가 없으면 출산 질문(Q6)은 목록에서 빠지고 이유를 알려준다.
    const q6 = 사전질문.find((q) => q.id === "Q6")!;
    expect(q6.해당!(ctx)).toBe(false);
    expect(q6.숨김이유!(ctx)).toContain("자녀 계획이 없어");
  });

  it("입력값 검증을 통과한다 — 쓰이지 않는 출생연도 칸이 저장을 막지 않는다", () => {
    expect(validateInput(무자녀)).toBeNull();
    // 자녀 0명이면 둘째가 첫째보다 앞서도 저장을 막지 않는다
    expect(validateInput({ ...무자녀, 첫째출생연도: 2035, 둘째출생연도: 2028 })).toBeNull();
  });
});

describe("자녀 수 1명", () => {
  it("첫째만 반영한다", () => {
    const 첫째 = defaultInput.첫째출생연도;
    const 둘째 = defaultInput.둘째출생연도;
    expect(육아휴직개월(한자녀, 첫째)).toBe(7);
    expect(육아휴직개월(한자녀, 첫째 + 1)).toBe(5);
    expect(육아휴직개월(한자녀, 둘째)).toBe(0);
    expect(육아휴직수당(한자녀, 둘째)).toBe(0);
    expect(연양육비(한자녀, 첫째)).toBeGreaterThan(0);
  });

  it("둘째 나이 칸만 비어 있다", () => {
    const rows = 공통현금흐름(한자녀);
    expect(rows.some((r) => r.첫째나이 !== null)).toBe(true);
    expect(rows.every((r) => r.둘째나이 === null)).toBe(true);
  });

  it("첫만남이용권은 첫째분만 들어간다", () => {
    const 첫째 = defaultInput.첫째출생연도;
    const 한 = 자녀지원금(한자녀, 첫째);
    const 둘 = 자녀지원금(두자녀, 첫째);
    expect(한).toBe(둘); // 첫째 출생 연도에는 둘째가 아직 없다
    expect(자녀지원금(한자녀, defaultInput.둘째출생연도)).toBeLessThan(자녀지원금(두자녀, defaultInput.둘째출생연도));
  });

  it("양육비·지원금이 0명과 2명 사이에 있다", () => {
    const 연도 = defaultInput.둘째출생연도 + 2;
    expect(연양육비(한자녀, 연도)).toBeGreaterThan(연양육비(무자녀, 연도));
    expect(연양육비(한자녀, 연도)).toBeLessThan(연양육비(두자녀, 연도));
  });

  it("현금흐름·노후·검증이 모두 동작한다", () => {
    const cf = 현금흐름(한자녀);
    expect(Number.isFinite(cf.시나리오.반전세.최저월여유)).toBe(true);
    expect(Number.isFinite(은퇴시뮬레이션(한자녀, "반전세", 0.03, {}).최종잔액)).toBe(true);
    expect(validateInput(한자녀)).toBeNull();
    expect(calculatePlan(한자녀, defaultSettings()).선택노후.최종잔액).toBeTypeOf("number");
  });

  it("육아휴직은 12개월을 넘지 않는다", () => {
    // 두 자녀를 같은 해에 낳는 극단값에서도 월 수가 12를 넘지 않아야 한다
    const 쌍둥이: PersonaInput = { ...두자녀, 둘째출생연도: defaultInput.첫째출생연도 };
    expect(육아휴직개월(쌍둥이, defaultInput.첫째출생연도)).toBeLessThanOrEqual(12);
  });
});

describe("신생아 특례 — 첫째가 없으면 적용 불가", () => {
  it("자녀 0명이면 적용 불가 사유를 밝힌다", () => {
    const r = 신생아특례대환(무자녀);
    expect(r.적용가능).toBe(false);
    expect(r.사유).toContain("출산 계획이 없어");
    expect(r.연이자절감).toBe(0);
    // 대환 후 현금흐름이 대환 전과 같다
    expect(r.이후.map((x) => x.월여유)).toEqual(r.이전.map((x) => x.월여유));
    expect(r.변화).toEqual([]);
  });

  it("자녀 1명이면 첫째 출생연도에 적용되고 주목 연도가 하나다", () => {
    const r = 신생아특례대환(한자녀);
    expect(r.적용가능).toBe(true);
    expect(r.대환연도).toBe(defaultInput.첫째출생연도);
    expect(r.변화).toHaveLength(1);
    expect(r.변화[0]!.연도).toBe(defaultInput.첫째출생연도 + 1);
  });

  it("자녀 2명이면 주목 연도가 둘이고 기존 값과 같다", () => {
    const r = 신생아특례대환(두자녀);
    expect(r.적용가능).toBe(true);
    expect(r.대환연도).toBe(defaultInput.첫째출생연도);
    expect(r.변화.map((v) => v.연도)).toEqual([defaultInput.첫째출생연도 + 1, defaultInput.둘째출생연도 + 1]);
  });

  it("계산 결과를 공유하는 calculatePlan 에도 그대로 전달된다", () => {
    expect(calculatePlan(무자녀, defaultSettings()).개선.적용가능).toBe(false);
    expect(calculatePlan(두자녀, defaultSettings()).개선.적용가능).toBe(true);
  });
});

describe("자녀 2명 기본값은 변하지 않는다", () => {
  it("자녀수를 명시해도 기본 입력값과 같은 결과가 나온다", () => {
    expect(두자녀).toEqual(defaultInput);
    expect(defaultInput.자녀수).toBe(2);
    for (const 연도 of 연도목록(defaultInput)) {
      expect(육아휴직개월(두자녀, 연도)).toBe(육아휴직개월(defaultInput, 연도));
      expect(자녀지원금(두자녀, 연도)).toBe(자녀지원금(defaultInput, 연도));
      expect(연양육비(두자녀, 연도)).toBe(연양육비(defaultInput, 연도));
    }
  });
});
