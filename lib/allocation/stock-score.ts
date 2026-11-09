/**
 * 종목 점수 — AI PB Website 에서 이식한 순수 함수.
 *
 * ---------------------------------------------------------------------------
 * 이식 출처
 * ---------------------------------------------------------------------------
 * 저장소: https://github.com/jjjhhh070295-arch/samsung-youngcreator-PB
 * 커밋:   938a05a89fce87432bb881942309b39a228598a8
 * 원 파일: `lib/topPicks/scoring.ts` (139줄)
 * 읽은 위치: `C:\dev\ref\samsung-youngcreator-PB` (읽기 전용 clone)
 *
 * **AFPK 용으로 바꾼 것**
 *   - 타입을 이 파일 안에 직접 적었다. 원본은 `./types` 에서 가져오는데 그 파일이
 *     PB 의 다른 도메인(보유종목·리서치 수집)에 엮여 있어 필요한 모양만 옮겼다.
 *   - `ScoredStock` 에서 PB 전용 필드(보유 수량·계좌 등)를 뺐다.
 *   - **화면 노출 방식을 바꿨다.** 원본은 종목 추천 순위를 만드는 데 썼지만, 이
 *     서비스는 상담 원칙상 개별 종목을 추천하지 않는다(A-2). 그래서 이 점수는
 *     **「교육용 참고 지표 · 투자권유 아님」** 라벨을 붙여 보여주거나 숨긴다.
 *     자산군·상품 유형 배분에는 쓰지 않는다.
 *   - 가중치·정규화 구간·반감기는 **원본 그대로** 두었다 (리서치 40% · 재무 25% ·
 *     가격 15% · 컨센서스 15% · 시장국면 5%, 반감기 5일).
 *
 * 기록: docs/VERIFICATION.md 17절.
 *
 * ---------------------------------------------------------------------------
 * 쓰지 않은 것
 * ---------------------------------------------------------------------------
 * 원본 `lib/portfolio.ts` 의 `preferenceAdjustedMetrics` 는 **가져오지 않았다.**
 * 고객이 원하는 목표수익률에 맞춰 **표시 기대수익률을 올리는 분기**가 있다
 * (`metrics.expectedReturn = Math.max(metrics.expectedReturn, 15 + riskTilt * 2)`).
 * 기대수익률은 근거 있는 자산 가정 × 실제 비중으로 계산한다 (`lib/allocation/portfolio.ts`).
 */

// ---------------------------------------------------------------------------
// 타입 — 원본 `./types` 에서 필요한 모양만 옮겼다
// ---------------------------------------------------------------------------

export type PickType = 'DEFENSIVE' | 'GROWTH' | 'MOMENTUM' | 'CORE';

export type ResearchObservation = {
  /** ISO 날짜 — 반감기 가중에 쓴다 */
  publishedAt: string;
  epsRevisionPct: number | null;
  targetPriceRevisionPct: number | null;
  /** -1(하향) ~ +1(상향) */
  ratingRevision: number | null;
  /** 0~5 투자의견 점수 */
  opinionPoint: number | null;
  /** 증권사 — 자료 다양성에 쓴다 */
  broker?: string | null;
};

export type FundamentalInputs = {
  epsRevisionPct: number | null;
  earningsGrowthPct: number | null;
  revenueGrowthPct: number | null;
};

export type PriceInputs = {
  momentum20Pct: number | null;
  momentum60Pct: number | null;
  volatilityPct: number | null;
};

export type ConsensusInputs = {
  buyRatioPct: number | null;
  targetUpsidePct: number | null;
  targetDispersionPct: number | null;
};

export type ScoreInput = {
  /** 종목 식별용 라벨. 화면에 쓰지 않아도 결과를 짝지을 때 쓴다 */
  label: string;
  research: ResearchObservation[];
  fundamental: FundamentalInputs;
  price: PriceInputs;
  consensus: ConsensusInputs;
  themes: string[];
  regimeByTheme: Record<string, number>;
  dividendYieldPct: number | null;
};

export type 점수부분 = { score: number; breakdown: Record<string, unknown>; coverage: number };

export type ScoredStock = ScoreInput & {
  researchScore: number;
  fundamentalScore: number;
  priceScore: number;
  consensusScore: number;
  regimeScore: number;
  totalScore: number;
  /** 자료가 얼마나 채워졌는지 (0~100) — 신뢰도 */
  confidenceScore: number;
  pickType: PickType;
  breakdown: Record<string, unknown>;
};

// ---------------------------------------------------------------------------
// 아래는 원본 로직 (가중치·구간·반감기 그대로)
// ---------------------------------------------------------------------------

const HALF_LIFE_DAYS = 5;
const DAY_MS = 86_400_000;

/** 원본 가중치 — 바꾸면 점수 뜻이 달라진다. 테스트가 고정한다. */
export const 가중치 = {
  리서치: 0.4,
  재무: 0.25,
  가격: 0.15,
  컨센서스: 0.15,
  시장국면: 0.05,
} as const;

export const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));

const finite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** 구간을 분명히 준 선형 정규화. **없는 값을 만들어내지 않는다.** */
export function normalize(value: number | null | undefined, low: number, high: number): number | null {
  if (!finite(value) || high <= low) return null;
  return clamp(((value - low) / (high - low)) * 100);
}

function weightedAvailable(parts: Array<[number | null, number]>, neutralWhenEmpty = 50): number {
  const available = parts.filter((part): part is [number, number] => finite(part[0]));
  if (!available.length) return neutralWhenEmpty;
  const weight = available.reduce((sum, [, w]) => sum + w, 0);
  return clamp(available.reduce((sum, [score, w]) => sum + score * w, 0) / weight);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function exponentialDecay(publishedAt: string, now = new Date()): number {
  const timestamp = new Date(publishedAt).getTime();
  if (!Number.isFinite(timestamp)) return 0;
  const daysAgo = Math.max(0, (now.getTime() - timestamp) / DAY_MS);
  return Math.exp(-(Math.log(2) / HALF_LIFE_DAYS) * daysAgo);
}

function decayedAverage(
  reports: ResearchObservation[],
  value: (report: ResearchObservation) => number | null,
  now: Date,
): number | null {
  const rows = reports
    .map(report => ({ value: value(report), weight: exponentialDecay(report.publishedAt, now) }))
    .filter((row): row is { value: number; weight: number } => finite(row.value) && row.weight > 0);
  if (!rows.length) return null;
  const denominator = rows.reduce((sum, row) => sum + row.weight, 0);
  return rows.reduce((sum, row) => sum + row.value * row.weight, 0) / denominator;
}

export function calculateResearchScore(reports: ResearchObservation[], now = new Date()): 점수부분 {
  const epsRaw = decayedAverage(reports, r => r.epsRevisionPct, now);
  const targetRaw = decayedAverage(reports, r => r.targetPriceRevisionPct, now);
  const ratingRaw = decayedAverage(reports, r => r.ratingRevision, now);
  const pointRaw = decayedAverage(reports, r => r.opinionPoint, now);
  const brokers = new Set(reports.map(r => r.broker).filter((b): b is string => !!b));
  const brokerDiversity = reports.length ? clamp((brokers.size / Math.max(1, reports.length)) * 100) : null;

  const score = weightedAvailable([
    [normalize(epsRaw, -20, 20), 0.4],
    [normalize(targetRaw, -20, 20), 0.25],
    [normalize(ratingRaw, -1, 1), 0.15],
    [normalize(pointRaw, 0, 5), 0.15],
    [brokerDiversity, 0.05],
  ]);
  const 채움 = [epsRaw, targetRaw, ratingRaw, pointRaw].filter(finite).length / 4;
  return {
    score: round1(score),
    breakdown: { epsRaw, targetRaw, ratingRaw, pointRaw, brokerCount: brokers.size, reportCount: reports.length },
    coverage: 채움,
  };
}

export function calculateFundamentalScore(input: FundamentalInputs): 점수부분 {
  const score = weightedAvailable([
    [normalize(input.epsRevisionPct, -20, 20), 0.4],
    [normalize(input.earningsGrowthPct, -30, 40), 0.25],
    [normalize(input.revenueGrowthPct, -20, 30), 0.15],
  ]);
  const 채움 = [input.epsRevisionPct, input.earningsGrowthPct, input.revenueGrowthPct].filter(finite).length / 3;
  return { score: round1(score), breakdown: { ...input }, coverage: 채움 };
}

export function calculatePriceScore(input: PriceInputs): 점수부분 {
  const score = weightedAvailable([
    [normalize(input.momentum20Pct, -20, 20), 0.25],
    [normalize(input.momentum60Pct, -30, 35), 0.25],
    [finite(input.volatilityPct) ? normalize(-input.volatilityPct, -45, -5) : null, 0.2],
  ]);
  const 채움 = [input.momentum20Pct, input.momentum60Pct, input.volatilityPct].filter(finite).length / 3;
  return { score: round1(score), breakdown: { ...input }, coverage: 채움 };
}

export function calculateConsensusScore(input: ConsensusInputs): 점수부분 {
  const score = weightedAvailable([
    [normalize(input.buyRatioPct, 0, 100), 0.25],
    [normalize(input.targetUpsidePct, -10, 40), 0.25],
    [finite(input.targetDispersionPct) ? normalize(-input.targetDispersionPct, -50, 0) : null, 0.15],
  ]);
  const 채움 = [input.buyRatioPct, input.targetUpsidePct, input.targetDispersionPct].filter(finite).length / 3;
  return { score: round1(score), breakdown: { ...input }, coverage: 채움 };
}

export function calculateRegimeScore(themes: string[], regimeByTheme: Record<string, number>): 점수부분 {
  const values = themes.map(theme => regimeByTheme[theme]).filter(finite).map(v => clamp(v, -1, 1));
  const raw = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  return {
    score: round1((raw + 1) * 50),
    breakdown: { matchedThemeCount: values.length, raw },
    coverage: values.length ? 1 : 0,
  };
}

export function classifyPick(
  input: Pick<ScoreInput, 'dividendYieldPct'> & {
    researchScore: number;
    fundamentalScore: number;
    priceScore: number;
    volatilityPct: number | null;
    earningsGrowthPct: number | null;
    epsRevisionPct: number | null;
  },
): PickType {
  if ((input.volatilityPct ?? Infinity) <= 18 && (input.dividendYieldPct ?? 0) >= 2) return 'DEFENSIVE';
  if ((input.earningsGrowthPct ?? -Infinity) >= 20 && (input.epsRevisionPct ?? -Infinity) >= 5) return 'GROWTH';
  if (input.priceScore >= 75 && input.researchScore >= 65) return 'MOMENTUM';
  return 'CORE';
}

/**
 * 종목 점수.
 *
 * **이 점수는 투자권유가 아니다.** 화면에는 「교육용 참고 지표 · 투자권유 아님」
 * 라벨과 함께만 보여준다. 자산군·상품 유형 배분에는 쓰지 않는다 (A-2).
 */
export function scoreStock(input: ScoreInput, now = new Date()): ScoredStock {
  const research = calculateResearchScore(input.research, now);
  const fundamental = calculateFundamentalScore(input.fundamental);
  const price = calculatePriceScore(input.price);
  const consensus = calculateConsensusScore(input.consensus);
  const regime = calculateRegimeScore(input.themes, input.regimeByTheme);

  const totalScore = round1(
    research.score * 가중치.리서치 +
      fundamental.score * 가중치.재무 +
      price.score * 가중치.가격 +
      consensus.score * 가중치.컨센서스 +
      regime.score * 가중치.시장국면,
  );
  const researchCoverage = Math.min(1, Math.log1p(input.research.length) / Math.log(6)) * research.coverage;
  const confidenceScore = round1(
    clamp((researchCoverage * 0.35 + consensus.coverage * 0.25 + fundamental.coverage * 0.2 + price.coverage * 0.2) * 100),
  );
  const pickType = classifyPick({
    ...input,
    researchScore: research.score,
    fundamentalScore: fundamental.score,
    priceScore: price.score,
    volatilityPct: input.price.volatilityPct,
    earningsGrowthPct: input.fundamental.earningsGrowthPct,
    epsRevisionPct: input.fundamental.epsRevisionPct,
  });

  return {
    ...input,
    researchScore: research.score,
    fundamentalScore: fundamental.score,
    priceScore: price.score,
    consensusScore: consensus.score,
    regimeScore: regime.score,
    totalScore,
    confidenceScore,
    pickType,
    breakdown: {
      research: research.breakdown,
      fundamental: fundamental.breakdown,
      price: price.breakdown,
      consensus: consensus.breakdown,
      regime: regime.breakdown,
      coverage: {
        research: round1(researchCoverage * 100),
        fundamental: round1(fundamental.coverage * 100),
        price: round1(price.coverage * 100),
        consensus: round1(consensus.coverage * 100),
      },
    },
  };
}

/** 화면에 반드시 함께 붙이는 라벨 (A-2). */
export const 점수라벨 = '교육용 참고 지표 · 투자권유 아님';
