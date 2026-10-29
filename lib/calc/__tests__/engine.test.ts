/** 엑셀에 대조 기준이 없는 모듈(노후·개선안)과 표기 유틸의 동작 점검. */
import { describe, expect, it } from "vitest";

import { defaultInput } from "../../data/persona";
import { formatEok, formatKRW, formatMan, formatPct } from "../../format";
import { MOD, PMT, PV } from "../excel";
import { 신생아특례, 신생아특례대환 } from "../improve";
import { 노후비교, 적자연도 } from "../retirement";

const p = defaultInput;

describe("엑셀 재무 함수", () => {
  it("PMT 는 엑셀과 같은 부호 규약을 쓴다", () => {
    // 주거·조달!E24 = PMT(0.0466/12, 360, -467847881.517067)
    expect(PMT(0.0466 / 12, 360, -467_847_881.517067)).toBeCloseTo(2_415_200.709, 2);
  });
  it("PV 는 엑셀과 같은 부호 규약을 쓴다", () => {
    expect(PV(0.0466 / 12, 360, -2_415_200.709)).toBeCloseTo(467_847_881.5, 0);
  });
  it("MOD 는 음수에서도 제수 부호를 따른다", () => {
    expect(MOD(-1, 2)).toBe(1);
    expect(MOD(4, 2)).toBe(0);
  });
});

describe("금액 표기", () => {
  it("억·만 단위를 함께 쓴다", () => expect(formatKRW(117_455_229)).toBe("1억 1,746만 원"));
  it("억 단위만 있으면 만을 생략한다", () => expect(formatKRW(500_000_000)).toBe("5억 원"));
  it("음수는 − 를 붙인다", () => expect(formatKRW(-8_029_839)).toBe("−803만 원"));
  it("0 은 0 원", () => expect(formatKRW(0)).toBe("0 원"));
  it("만 원 소수 표기", () => expect(formatMan(3_672_006)).toBe("367.2만 원"));
  it("억 원 표기", () => expect(formatEok(1_400_000_000)).toBe("14억 원"));
  it("비율 표기", () => expect(formatPct(0.528914)).toBe("52.9%"));
});

describe("개선안 — 신생아 특례 대환", () => {
  const r = 신생아특례대환(p);

  it("반전세 보증금 3억은 요건을 만족한다", () => {
    expect(r.적용가능).toBe(true);
    expect(r.대환연도).toBe(p.첫째출생연도);
  });

  it("대환 금액은 특례 한도 이내다", () => {
    expect(r.대환금액).toBeLessThanOrEqual(신생아특례.한도);
    expect(r.대환금액).toBeGreaterThan(0);
  });

  it("금리가 내려가므로 2029·2031 월 여유가 늘어난다", () => {
    expect(r.변화.map((v) => v.연도)).toEqual([2029, 2031]);
    for (const v of r.변화) expect(v.차이).toBeGreaterThan(0);
  });

  it("연 이자 절감액은 대환액 × 금리차와 같다", () => {
    expect(r.연이자절감).toBeCloseTo(r.대환금액 * (p.전세대출금리 - 신생아특례.기본금리), 6);
  });

  it("요건을 못 맞추면 적용하지 않는다", () => {
    const 큰보증금 = { ...p, 반전세보증금: 600_000_000 };
    expect(신생아특례대환(큰보증금).적용가능).toBe(false);
  });
});

describe("노후 시나리오", () => {
  it("수익률이 높을수록 은퇴시점 자산이 많다", () => {
    const 결과 = 노후비교(p, "반전세");
    expect(결과.map((r) => r.수익률)).toEqual([0, 0.03, 0.05, 0.07]);
    for (let i = 1; i < 결과.length; i++) {
      expect(결과[i]!.은퇴시점자산).toBeGreaterThan(결과[i - 1]!.은퇴시점자산);
    }
  });

  it("−20% 충격은 은퇴시점 자산의 80% 다", () => {
    const 평상 = 노후비교(p, "반전세", false);
    const 충격 = 노후비교(p, "반전세", true);
    충격.forEach((r, i) => expect(r.충격후자산).toBeCloseTo(평상[i]!.은퇴시점자산 * 0.8, 4));
  });

  it("연금저축·IRP 납입을 피해야 할 적자 연도를 찾는다", () => {
    expect(적자연도(p, "반전세")).toEqual([2029, 2031]);
    expect(적자연도(p, "월세")).toEqual([]);
  });
});
