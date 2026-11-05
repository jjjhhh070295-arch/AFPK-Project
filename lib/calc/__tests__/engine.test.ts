/** 엑셀에 대조 기준이 없는 모듈(노후·개선안)과 표기 유틸의 동작 점검. */
import { describe, expect, it } from "vitest";

import { defaultInput } from "../../data/persona";
import { formatEok, formatKRW, formatMan, formatPct } from "../../format";
import { MOD, PMT, PV } from "../excel";
import { 신생아특례, 신생아특례대환 } from "../improve";
import {
  공무원연금추정,
  국민연금추정,
  노후기준,
  은퇴비교,
  은퇴시뮬레이션,
  적자연도,
} from "../retirement";
import { 공무원연금, 공무원연금지급률, 국민연금 } from "../../data/pension";
import { 증여한도점검 } from "../gift";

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

describe("공적연금 추정", () => {
  it("국민연금은 공단 산식과 소득대체율이 맞물린다", () => {
    const r = 국민연금추정(p);
    // 검산: A=B, 40년 가입이면 1.29×2A×2.0/12 = 0.43A → 소득대체율 43%
    const A = 국민연금.A값_2026.value;
    const 검산 = (1.29 * (A + A) * (1 + (0.05 * 240) / 12) * 1) / 12;
    expect(검산 / A).toBeCloseTo(0.43, 10);
    expect(r.월액실질).toBeGreaterThan(0);
    // 개시 시점 명목액은 실질액보다 크다 (물가 반영)
    expect(r.월액명목).toBeGreaterThan(r.월액실질);
    expect(r.개시연도).toBe(2026 + (노후기준.연금개시나이 - p.남편나이));
  });

  it("공무원연금 지급률은 공단이 밝힌 양 끝값과 일치한다", () => {
    expect(공무원연금지급률(2016)).toBeCloseTo(0.01878, 6);
    expect(공무원연금지급률(2035)).toBeCloseTo(0.017, 6);
    expect(공무원연금지급률(2040)).toBeCloseTo(0.017, 6); // 2035 이후 고정
    // 단조 감소
    for (let y = 2017; y <= 2035; y++) expect(공무원연금지급률(y)).toBeLessThan(공무원연금지급률(y - 1));
  });

  it("공무원연금 재직기간은 상한 36년을 넘지 않는다", () => {
    const r = 공무원연금추정(p);
    expect(r.가입연수).toBeLessThanOrEqual(공무원연금.재직기간_상한.value);
    expect(r.월액실질).toBeGreaterThan(0);
  });
});

describe("은퇴 후 시뮬레이션", () => {
  it("수익률이 높을수록 은퇴시점 자산이 많다", () => {
    const 결과 = 은퇴비교(p, "반전세");
    expect(결과.map((r) => r.수익률)).toEqual([0, 0.03, 0.05, 0.07]);
    for (let i = 1; i < 결과.length; i++) {
      expect(결과[i]!.은퇴시점자산).toBeGreaterThan(결과[i - 1]!.은퇴시점자산);
    }
  });

  it("−20% 충격은 은퇴시점 자산의 80% 다", () => {
    const 평상 = 은퇴비교(p, "반전세", { 충격적용: false });
    const 충격 = 은퇴비교(p, "반전세", { 충격적용: true });
    충격.forEach((r, i) => expect(r.은퇴시점자산).toBeCloseTo(평상[i]!.은퇴시점자산 * 0.8, 4));
  });

  it("남편 60세부터 90세까지 연도별로 만든다", () => {
    const r = 은퇴비교(p, "반전세")[0]!;
    expect(r.연도별[0]!.남편나이).toBe(노후기준.남편은퇴나이);
    expect(r.연도별.at(-1)!.남편나이).toBe(노후기준.시뮬레이션종료나이);
    expect(r.연도별).toHaveLength(노후기준.시뮬레이션종료나이 - 노후기준.남편은퇴나이 + 1);
  });

  it("연금은 65세부터 들어오고 아내 근로소득은 정년까지만 잡힌다", () => {
    const r = 은퇴비교(p, "반전세")[1]!;
    const at = (나이: number) => r.연도별.find((x) => x.남편나이 === 나이)!;
    expect(at(64).국민연금).toBe(0);
    expect(at(65).국민연금).toBeGreaterThan(0);
    const 아내정년해 = r.연도별.find((x) => x.아내나이 === 노후기준.아내은퇴나이)!;
    expect(아내정년해.아내근로소득).toBe(0);
    expect(r.연도별[0]!.아내근로소득).toBeGreaterThan(0);
  });

  it("최소 생활비 시나리오가 적정보다 잔액이 많다", () => {
    const 적정 = 은퇴비교(p, "반전세", { 생활수준: "적정" })[1]!;
    const 최소 = 은퇴비교(p, "반전세", { 생활수준: "최소" })[1]!;
    expect(최소.최종잔액).toBeGreaterThan(적정.최종잔액);
  });

  it("공단 조회값으로 연금을 바꾸면 결과가 따라 바뀐다", () => {
    const 기본 = 은퇴시뮬레이션(p, "반전세", 0.03);
    const 낮춤 = 은퇴시뮬레이션(p, "반전세", 0.03, { 연금: { 국민연금월액: 500_000 } });
    expect(낮춤.국민연금월액).toBe(500_000);
    expect(낮춤.최종잔액).toBeLessThan(기본.최종잔액);
  });

  it("연금저축·IRP 납입을 피해야 할 적자 연도를 찾는다", () => {
    expect(적자연도(p, "반전세")).toEqual([2029, 2031]);
    expect(적자연도(p, "월세")).toEqual([]);
  });
});

describe("양가 증여 한도", () => {
  it("3억 원까지는 증여세가 없다", () => {
    const r = 증여한도점검({ ...p, 양가증여: 300_000_000 });
    expect(r.한도초과).toBe(false);
    expect(r.예상증여세).toBe(0);
  });

  it("한도를 넘으면 초과분에 증여세가 붙는다", () => {
    const r = 증여한도점검({ ...p, 양가증여: 400_000_000 });
    expect(r.한도초과).toBe(true);
    expect(r.초과액).toBe(100_000_000);
    // 부부가 절반씩(5천만) 받아 10% 구간 → 각 500만, 합계 1,000만
    expect(r.예상증여세).toBeCloseTo(10_000_000, 0);
    expect(r.적용세율).toBeCloseTo(0.1, 10);
  });

  it("기본값 3,000만 원은 한도 안이다", () => {
    expect(증여한도점검(p).한도초과).toBe(false);
  });
});
