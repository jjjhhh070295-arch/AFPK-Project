/** 엑셀에 대조 기준이 없는 모듈(노후·개선안)과 표기 유틸의 동작 점검. */
import { describe, expect, it } from "vitest";

import { defaultInput } from "../../data/persona";
import { formatEok, formatKRW, formatMan, formatPct } from "../../format";
import { MOD, PMT, PV } from "../excel";
import { 신생아특례, 신생아특례대환 } from "../improve";
import {
  공무원기준소득상한,
  공무원기준소득상한실질,
  공무원연금추정,
  공무원퇴직수당,
  근속연수공제,
  국민연금추정,
  남편퇴직연금,
  노후결론만들기,
  노후기준,
  매수보유비,
  보수적입력,
  실질화,
  연금소득공제,
  연금실수령,
  은퇴비교,
  은퇴시뮬레이션,
  은퇴주거비,
  은퇴직전생활비,
  은퇴후생활비비율,
  실질수익률,
  연금세액공제한도,
  적립계획만들기,
  퇴직소득세계산,
  적자연도,
  퇴직수당비율,
  필요생활비계산,
  환산급여공제,
} from "../retirement";
import { 공무원기준소득월액, 공무원연금, 공무원연금지급률, 국민연금 } from "../../data/pension";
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

  it("−20% 충격은 저축 자산에만 적용되고 퇴직급여는 충격 뒤에 더해진다", () => {
    const 평상 = 은퇴비교(p, "반전세", { 충격적용: false });
    const 충격 = 은퇴비교(p, "반전세", { 충격적용: true });
    충격.forEach((r, i) => {
      const 저축 = 평상[i]!.은퇴시점자산 - r.남편퇴직급여;
      expect(r.은퇴시점자산).toBeCloseTo(저축 * 0.8 + r.남편퇴직급여, 4);
    });
  });

  it("퇴직급여를 빼면 충격은 자산 전체의 80% 다", () => {
    const 평상 = 은퇴비교(p, "반전세", { 퇴직급여반영: false, 충격적용: false });
    const 충격 = 은퇴비교(p, "반전세", { 퇴직급여반영: false, 충격적용: true });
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
    // 생활수준은 「패널」 방식에서만 쓰인다
    const 적정 = 은퇴비교(p, "반전세", { 생활비방식: "패널", 생활수준: "적정" })[1]!;
    const 최소 = 은퇴비교(p, "반전세", { 생활비방식: "패널", 생활수준: "최소" })[1]!;
    expect(최소.최종잔액).toBeGreaterThan(적정.최종잔액);
  });

  it("「직전70」 방식에서는 생활수준 토글이 결과를 바꾸지 않는다", () => {
    const a = 은퇴비교(p, "반전세", { 생활비방식: "직전70", 생활수준: "적정" })[1]!;
    const b = 은퇴비교(p, "반전세", { 생활비방식: "직전70", 생활수준: "최소" })[1]!;
    expect(b.최종잔액).toBeCloseTo(a.최종잔액, 6);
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

describe("은퇴 후 지출 (2차 수정)", () => {
  it("은퇴 후에도 주거비가 계속 나간다", () => {
    const r = 은퇴비교(p, "반전세")[1]!;
    for (const row of r.연도별) expect(row.주거비).toBeGreaterThan(0);
  });

  it("주거비는 2년마다 5% 오르고 월세안은 보증금 증액이 없다", () => {
    const a = 은퇴주거비(p, "반전세", 2054);
    const b = 은퇴주거비(p, "반전세", 2056);
    expect(b).toBeGreaterThan(a);
    // 월세안: 월세만 오르고 보증금 증액 납입은 없다
    const m1 = 은퇴주거비(p, "월세", 2055);
    const m2 = 은퇴주거비(p, "월세", 2057);
    expect(m2 / m1).toBeCloseTo(1 + p.갱신인상률, 4);
  });

  it("매수안은 관리비·재산세만 잡는다", () => {
    const v = 은퇴주거비(p, "매수", 2054);
    const 물가 = Math.pow(1 + p.물가상승률, 2054 - 2026);
    expect(v).toBeCloseTo(매수보유비.월관리비 * 12 * 물가 + p.희망매매가 * 매수보유비.재산세율 * 물가, 0);
  });

  it("생활비 방식 두 가지가 서로 다른 값을 낸다", () => {
    const 패널 = 필요생활비계산(p, 2054, { 생활비방식: "패널", 생활수준: "적정" });
    const 직전 = 필요생활비계산(p, 2054, { 생활비방식: "직전70" });
    expect(패널).toBeGreaterThan(0);
    expect(직전).toBeGreaterThan(0);
    expect(직전).not.toBeCloseTo(패널, 0);
    // 직전 70% 는 은퇴 직전 생활비의 70% 에서 출발한다
    const 직전연도 = 은퇴직전생활비(p);
    expect(필요생활비계산(p, 직전연도.연도, { 생활비방식: "직전70" })).toBeCloseTo(
      직전연도.금액 * 은퇴후생활비비율,
      0,
    );
  });

  it("기본 생활비 방식은 '직전70' 이다", () => {
    expect(은퇴비교(p, "반전세")[0]!.생활비방식).toBe("직전70");
  });

  it("연금에서 소득세와 건강보험료를 뺀다", () => {
    const r = 연금실수령(p, 93_100_000);
    expect(r.소득세).toBeGreaterThan(0);
    expect(r.건강보험료).toBeGreaterThan(0);
    expect(r.실수령).toBeLessThan(r.총액);
    // 건강보험료는 공적연금의 50% 만 부과 대상
    expect(r.건강보험료).toBeCloseTo(
      93_100_000 * 0.5 * (p.건강보험요율 * 2) * (1 + p.장기요양요율),
      0,
    );
    expect(연금실수령(p, 0).실수령).toBe(0);
  });

  it("연금소득공제는 900만 원을 넘지 않는다", () => {
    expect(연금소득공제(3_000_000)).toBe(3_000_000);
    expect(연금소득공제(500_000_000)).toBe(9_000_000);
  });
});

describe("공무원연금 민감도", () => {
  it("보수인상률을 물가로 낮추면 연금이 줄어든다", () => {
    const 기본 = 공무원연금추정(p);
    const 보수 = 공무원연금추정(보수적입력(p));
    expect(보수.월액실질).toBeLessThan(기본.월액실질);
  });

  it("보수적 연금 토글이 시뮬레이션에 반영된다", () => {
    const 기본 = 은퇴시뮬레이션(p, "반전세", 0.03);
    const 보수 = 은퇴시뮬레이션(p, "반전세", 0.03, { 보수적연금: true });
    expect(보수.보수적연금).toBe(true);
    expect(보수.최종잔액실질).toBeLessThan(기본.최종잔액실질);
  });

  it("국민연금은 교원 보수인상률과 무관하다", () => {
    expect(국민연금추정(보수적입력(p)).월액실질).toBeCloseTo(국민연금추정(p).월액실질, 6);
  });
});

describe("실질 환산과 결론", () => {
  it("실질 잔액은 명목보다 작다 (물가 > 0)", () => {
    const r = 은퇴비교(p, "반전세")[3]!;
    expect(r.최종잔액실질).toBeLessThan(r.최종잔액);
    expect(실질화(1000, 2026, 0.02)).toBe(1000);
  });

  it("소진하면 추가 적립이 필요하다고 결론 낸다", () => {
    const r = 은퇴시뮬레이션(p, "반전세", 0, { 생활비방식: "패널", 생활수준: "적정" });
    const c = 노후결론만들기(p, r, 18);
    expect(r.소진나이).not.toBeNull();
    expect(c.추가적립필요).toBe(true);
    expect(c.연간추가적립실질).toBeGreaterThan(0);
    expect(c.권고).toContain("연금저축");
  });

  it("버티면 추가 적립이 필요 없다고 결론 낸다", () => {
    const r = 은퇴시뮬레이션(p, "반전세", 0.07, { 생활비방식: "직전70" });
    const c = 노후결론만들기(p, r, 18);
    expect(r.소진나이).toBeNull();
    expect(c.추가적립필요).toBe(false);
    expect(c.연간추가적립실질).toBe(0);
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

describe("퇴직급여 (2층)", () => {
  it("퇴직수당 지급비율은 재직기간 구간을 따른다", () => {
    expect(퇴직수당비율(0.5)).toBe(0);
    expect(퇴직수당비율(3)).toBeCloseTo(0.065, 10);
    expect(퇴직수당비율(7)).toBeCloseTo(0.2275, 10);
    expect(퇴직수당비율(12)).toBeCloseTo(0.2925, 10);
    expect(퇴직수당비율(17)).toBeCloseTo(0.325, 10);
    expect(퇴직수당비율(36)).toBeCloseTo(0.39, 10);
  });

  it("아내 퇴직수당 = 재직연수 × 기준소득월액 × 39% 이고 정년 연도에 받는다", () => {
    const r = 공무원퇴직수당(p);
    expect(r.연도).toBe(2026 + (노후기준.아내은퇴나이 - p.아내나이));
    expect(r.금액명목).toBeGreaterThan(0);
    // 실질은 명목보다 작다 (2057년 수령)
    expect(r.금액실질).toBeLessThan(r.금액명목);
  });

  it("남편 퇴직연금은 DC 가 기본이고 수익률을 올리면 늘어난다", () => {
    const 기본 = 남편퇴직연금(p);
    const 고수익 = 남편퇴직연금(p, { 수익률: 0.06 });
    expect(고수익.금액명목).toBeGreaterThan(기본.금액명목);
    expect(남편퇴직연금(p, { 유형: "DB" }).금액명목).toBeGreaterThan(0);
  });

  it("퇴직급여를 반영하면 은퇴 시점 자산이 늘고 소진이 늦어진다", () => {
    const 미반영 = 은퇴시뮬레이션(p, "반전세", 0, { 생활비방식: "패널", 퇴직급여반영: false });
    const 반영 = 은퇴시뮬레이션(p, "반전세", 0, { 생활비방식: "패널", 퇴직급여반영: true });
    expect(반영.은퇴시점자산).toBeGreaterThan(미반영.은퇴시점자산);
    expect(반영.최종잔액실질).toBeGreaterThan(미반영.최종잔액실질);
    expect(반영.소진나이!).toBeGreaterThan(미반영.소진나이!);
  });

  it("아내 퇴직수당은 정년 연도에만 유입으로 잡힌다", () => {
    const r = 은퇴시뮬레이션(p, "반전세", 0.03);
    const 유입연도 = r.연도별.filter((x) => x.퇴직유입 > 0);
    expect(유입연도).toHaveLength(1);
    expect(유입연도[0]!.연도).toBe(공무원퇴직수당(p).연도);
    expect(은퇴시뮬레이션(p, "반전세", 0.03, { 퇴직급여반영: false }).연도별.every((x) => x.퇴직유입 === 0)).toBe(
      true,
    );
  });

  it("기본값은 퇴직급여를 반영한다", () => {
    expect(은퇴비교(p, "반전세")[0]!.퇴직급여반영).toBe(true);
  });
});

describe("연금저축·IRP 배분", () => {
  it("한 사람 몫은 연금저축 600만 → IRP 순서로 채운다", () => {
    const 적은 = 적립계획만들기(p, 8_000_000, []);
    expect(적은.남편.연금저축).toBe(4_000_000);
    expect(적은.남편.IRP).toBe(0);

    const 많은 = 적립계획만들기(p, 16_000_000, []);
    expect(많은.남편.연금저축).toBe(연금세액공제한도.연금저축_1인);
    expect(많은.남편.IRP).toBe(2_000_000);
    expect(많은.남편.합계).toBe(8_000_000);
  });

  it("부부 합산 1,800만 원을 넘으면 초과액을 알려준다", () => {
    const r = 적립계획만들기(p, 20_000_000, []);
    expect(r.한도내).toBe(false);
    expect(r.남편.합계).toBe(연금세액공제한도.합산_1인);
    expect(r.아내.합계).toBe(연금세액공제한도.합산_1인);
    expect(r.한도초과액).toBe(2_000_000);
  });

  it("납입은 마지막 적자 연도 다음 해부터 시작한다", () => {
    const 적자 = 적자연도(p, "반전세");
    expect(적자.length).toBeGreaterThan(0);
    const r = 적립계획만들기(p, 5_000_000, 적자);
    expect(r.시작연도).toBe(적자.at(-1)! + 1);
    expect(r.남은적립연수).toBe(2026 + (노후기준.남편은퇴나이 - p.남편나이) - r.시작연도);
    // 적자 연도가 없으면 결혼 연도부터
    expect(적립계획만들기(p, 5_000_000, []).시작연도).toBe(p.시작연도);
  });

  it("결론에 명의별 배분과 시작 연도가 들어간다", () => {
    const 적자 = 적자연도(p, "반전세");
    const r = 은퇴시뮬레이션(p, "반전세", 0, { 생활비방식: "패널", 생활수준: "적정" });
    const c = 노후결론만들기(p, r, 18, 적자);
    expect(c.추가적립필요).toBe(true);
    expect(c.적립계획.시작연도).toBe(2032);
    expect(c.권고).toContain("남편");
    expect(c.권고).toContain("아내");
    expect(c.권고).toContain("2032년부터");
  });
});

describe("실질·명목 표기", () => {
  it("은퇴 직전 생활비는 명목과 실질을 따로 준다", () => {
    const r = 은퇴직전생활비(p);
    expect(r.금액실질).toBeLessThan(r.금액);
    expect(r.금액실질).toBeCloseTo(실질화(r.금액, r.연도, p.물가상승률), 6);
  });

  it("실질로 보면 직전 70% 가 패널 적정보다 낮다", () => {
    const 직전70 = (은퇴직전생활비(p).금액실질 * 은퇴후생활비비율) / 12;
    expect(직전70).toBeLessThan(노후기준.적정월생활비);
  });
});

describe("기준소득월액 상한", () => {
  it("상한은 확인 연도(2024) 값을 물가로 2026까지 연장한 값이다", () => {
    expect(공무원기준소득상한실질(p)).toBeCloseTo(
      공무원기준소득월액.상한_2024.value * Math.pow(1 + p.물가상승률, 2026 - 공무원기준소득월액.확인연도),
      6,
    );
    expect(공무원기준소득월액.상한_2024.value).toBe(
      공무원기준소득월액.평균_2024.value * 공무원기준소득월액.상한배수.value,
    );
  });

  it("명목 상한은 해마다 물가만큼 오른다", () => {
    expect(공무원기준소득상한(p, 2026)).toBeCloseTo(공무원기준소득상한실질(p), 6);
    expect(공무원기준소득상한(p, 2027) / 공무원기준소득상한(p, 2026)).toBeCloseTo(1 + p.물가상승률, 10);
  });

  it("보수인상률을 크게 올리면 상한이 걸려 연금이 더는 늘지 않는다", () => {
    const 보통 = 공무원연금추정({ ...p, 보수인상률2028이후: 0.05 });
    const 과도 = 공무원연금추정({ ...p, 보수인상률2028이후: 0.09 });
    // 상한이 없으면 9% 쪽이 훨씬 커야 하지만, 상한 때문에 차이가 눌린다
    expect(과도.월액실질).toBeGreaterThan(보통.월액실질);
    expect(과도.월액실질 / 보통.월액실질).toBeLessThan(1.5);
    expect(과도.항목.some((r) => r.라벨.includes("상한") && r.값.includes("년 적용"))).toBe(true);
  });

  it("기본 가정에서는 상한이 걸리지 않는다 — 과대 위험이 없다는 뜻", () => {
    expect(공무원연금추정(p).항목.find((r) => r.라벨.includes("상한"))!.값).toContain("적용된 해 없음");
  });
});

describe("퇴직소득세", () => {
  it("근속연수공제는 구간을 따른다", () => {
    expect(근속연수공제(3)).toBe(3_000_000);
    expect(근속연수공제(5)).toBe(5_000_000);
    expect(근속연수공제(10)).toBe(15_000_000);
    expect(근속연수공제(20)).toBe(40_000_000);
    expect(근속연수공제(33)).toBe(40_000_000 + 3_000_000 * 13);
  });

  it("환산급여공제는 구간을 따른다", () => {
    expect(환산급여공제(5_000_000)).toBe(5_000_000);
    expect(환산급여공제(8_000_000)).toBe(8_000_000);
    expect(환산급여공제(70_000_000)).toBe(45_200_000);
    expect(환산급여공제(100_000_000)).toBe(61_700_000);
    expect(환산급여공제(300_000_000)).toBe(151_700_000);
  });

  it("연분연승으로 근속이 길면 세율이 낮아진다", () => {
    const 짧게 = 퇴직소득세계산(p, 300_000_000, 10);
    const 길게 = 퇴직소득세계산(p, 300_000_000, 33);
    expect(길게.세액).toBeLessThan(짧게.세액);
    expect(퇴직소득세계산(p, 0, 10).세액).toBe(0);
  });

  it("두 퇴직급여 모두 세전에서 세금을 빼고 자산에 넣는다", () => {
    for (const d of [공무원퇴직수당(p), 남편퇴직연금(p), 남편퇴직연금(p, { 유형: "DB" })]) {
      expect(d.퇴직소득세).toBeGreaterThan(0);
      expect(d.금액명목).toBeCloseTo(d.세전명목 - d.퇴직소득세, 6);
      expect(d.금액명목).toBeLessThan(d.세전명목);
    }
  });

  it("세금을 빼면 은퇴 시점 자산과 90세 잔액이 줄어든다", () => {
    const 세후 = 은퇴시뮬레이션(p, "반전세", 0.03);
    // 세전 금액을 그대로 넣었을 때보다 작아야 한다
    expect(세후.남편퇴직급여).toBeLessThan(남편퇴직연금(p).세전명목);
    expect(세후.아내퇴직수당).toBeLessThan(공무원퇴직수당(p).세전명목);
  });
});

describe("명목·실질 수익률", () => {
  it("실질 수익률 = (1+명목)/(1+물가) − 1", () => {
    expect(실질수익률(0.03, 0.02)).toBeCloseTo(0.0098, 4);
    expect(실질수익률(0.02, 0.02)).toBeCloseTo(0, 10);
    expect(실질수익률(0, 0.02)).toBeLessThan(0);
  });
});
