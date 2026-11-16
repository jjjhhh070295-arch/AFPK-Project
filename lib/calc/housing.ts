/** 「주거·조달」 B14:E30 — 시나리오별 조달 구성과 결혼 첫해 월 부담. */

import type { PersonaInput } from "../data/persona";
import { PMT, PV } from "./excel";
import { 결혼시점자기자금 } from "./equity";
import { 남편세후, 아내세전정상, 아내세후 } from "./income";

/** 주거·조달!B28 의 분모 — 2026년 세후 월소득 합계 (소득!B31 + 소득!C31) */
export function 세후월소득합계2026(p: PersonaInput): number {
  return 남편세후(p, 2026).세후 / 12 + 아내세후(p, 2026).세후 / 12;
}

/** 설계 시작 연도의 세후 월소득. 연봉 조정·현금흐름 첫해·진단이 이 연도를 쓴다. */
export function 기준연도세후월소득(p: PersonaInput): number {
  return 남편세후(p, p.시작연도).세후 / 12 + 아내세후(p, p.시작연도).세후 / 12;
}

export type ScenarioKey = "전세" | "반전세" | "월세" | "매수";

export const scenarioKeys: ScenarioKey[] = ["전세", "반전세", "월세", "매수"];

export const scenarioLabels: Record<ScenarioKey, string> = {
  전세: "1. 전세 (SGI 전세대출 + 신용대출)",
  반전세: "2. 반전세 (HUG 전세대출 + 월세)",
  월세: "3. 월세 (대출 없음)",
  매수: "4. 매수 (주담대)",
};

export type 조달 = {
  key: ScenarioKey;
  label: string;
  /** 전세가 또는 매매가 (B15) */
  가격기준: number;
  /** 보증금 또는 매수 총필요액 — 취득세 포함 (B16) */
  필요액: number;
  자기자금투입: number;
  주대출한도: number;
  주대출실행액: number;
  부족분: number;
  신용대출: number;
  미해결부족분: number;
  주대출월부담: number;
  신용대출월원리금: number;
  월세: number;
  월주거비합계: number;
  세후월소득대비: number;
  DSR: number;
  판정: string;
};

export function 주거조달(p: PersonaInput): Record<ScenarioKey, 조달> {
  const 자기자금 = 결혼시점자기자금(p).합계;
  const 전세가 = p.희망매매가 * p.전세가율;

  // 주거·조달 E18 은 2026년 세전 소득을 쓴다 (소득!B5 + 소득!C5)
  const 세전합계2026 = p.남편세전연봉 + 아내세전정상(p, 2026);
  const 세후월소득 = 세후월소득합계2026(p);

  const mk = (key: ScenarioKey, 가격기준: number, 필요액: number, 주대출한도: number): 조달 => {
    const 자기자금투입 = key === "월세" ? 필요액 : Math.min(자기자금, 필요액);
    const 주대출실행액 = Math.min(주대출한도, 필요액 - 자기자금투입);
    const 부족분 = 필요액 - 자기자금투입 - 주대출실행액;
    // 신용대출은 전세·반전세에만 쓴다 (월세·매수는 엑셀에서 0 고정)
    const 신용대출 =
      key === "전세" || key === "반전세" ? Math.min(부족분, 세전합계2026 * p.신용대출한도배수) : 0;
    const 미해결부족분 = 부족분 - 신용대출;

    // 주 대출 월 부담: 전세·반전세는 만기일시(이자만), 매수는 원리금균등
    const 주대출월부담 =
      key === "매수"
        ? PMT(p.주담대금리 / 12, p.주담대만기 * 12, -주대출실행액)
        : (주대출실행액 * p.전세대출금리) / 12;

    const 신용대출월원리금 =
      신용대출 === 0 ? 0 : PMT(p.신용대출금리 / 12, p.신용대출상환기간 * 12, -신용대출);

    // 월세: 전세가 − 보증금 을 전월세전환율로 환산
    const 월세 = key === "반전세" || key === "월세" ? ((가격기준 - 필요액) * p.전월세전환율) / 12 : 0;

    const 월주거비합계 = 주대출월부담 + 신용대출월원리금 + 월세;

    // DSR: 전세·반전세는 신용대출 원리금, 매수는 주담대 원리금 기준 (스트레스 미반영)
    const DSR =
      key === "매수"
        ? (주대출월부담 * 12) / 세전합계2026
        : key === "월세"
          ? 0
          : (신용대출월원리금 * 12) / 세전합계2026;

    const 판정 =
      key === "월세"
        ? "가능 — 부채 없음"
        : key === "매수"
          ? 미해결부족분 > 0
            ? `불가 — 자기자금 ${(미해결부족분 / 100_000_000).toFixed(1)}억 원 부족`
            : "가능"
          : 미해결부족분 > 0
            ? "불가 — 부족분 해소 필요"
            : 신용대출 > 0
              ? "가능 — 신용대출 의존"
              : "가능";

    return {
      key,
      label: scenarioLabels[key],
      가격기준,
      필요액,
      자기자금투입,
      주대출한도,
      주대출실행액,
      부족분,
      신용대출,
      미해결부족분,
      주대출월부담,
      신용대출월원리금,
      월세,
      월주거비합계,
      세후월소득대비: 월주거비합계 / 세후월소득,
      DSR,
      판정,
    };
  };

  // B18 전세: MIN(보증금 × 80%, SGI 5억)
  const 전세 = mk("전세", 전세가, 전세가, Math.min(전세가 * p.전세대출한도비율, p.SGI전세최대));
  // C18 반전세: MIN(보증금 × 80%, HUG 한도)
  const 반전세 = mk("반전세", 전세가, p.반전세보증금, Math.min(p.반전세보증금 * p.전세대출한도비율, p.HUG전세최대));
  // D18 월세: 대출 없음. 보증금 = 자기자금
  const 월세 = mk("월세", 전세가, 자기자금, 0);
  // E18 매수: MIN(한도 6억, 매매가 × LTV, DSR 40% 로 역산한 원금)
  const 매수필요액 = p.희망매매가 * (1 + p.취득세율);
  const 매수한도 = Math.min(
    p.주담대한도,
    p.희망매매가 * p.생애최초LTV,
    PV((p.주담대금리 + p.스트레스금리) / 12, p.주담대만기 * 12, (-세전합계2026 * p.DSR한도) / 12),
  );
  const 매수 = mk("매수", p.희망매매가, 매수필요액, 매수한도);

  return { 전세, 반전세, 월세, 매수 };
}
