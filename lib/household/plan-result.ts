/**
 * 하나의 입력, 하나의 계산 결과 (로드맵 6쪽 · 2단계).
 *
 *   공유 폼 → HouseholdPlanInput → calculateHouseholdPlan → PlanResult
 *            → 대시보드 · 상담 · 주거비교 · 실행 · 자산배분 · 리포트
 *
 * 왜 필요한가: 지금까지 화면마다 `calculatePlan`·`현금흐름`·`주거조달`·`배분보기만들기`
 * 를 따로 불렀다. 같은 입력이면 같은 값이 나오긴 했지만, **FAQ 와 AI 가 자체 재계산**
 * 하거나 예시 고객 기본값으로 되돌아갈 틈이 있었다. 이제 결과는 여기서 한 번만 나오고
 * 화면·FAQ·AI·리포트가 그것만 읽는다.
 *
 * 각 값에는 `metricId`·`memberId`·단위·기간·`scenarioId`·`inputVersion`·
 * `policyVersion`·근거를 붙인다. AI 답변 검증이 「같은 대상·단위·기간의 사실」과
 * 맞춰 보려면 숫자만으로는 모자라기 때문이다 (로드맵 11쪽).
 *
 * 상태는 세 가지다: **계산 완료 / 입력 필요 / 해당 없음**.
 */

import { 현금흐름, 양육비가정구간, type 현금흐름결과 } from '../calc/cashflow';
import { 입력만들기, type PlanSettings } from '../plan';
import { 결혼시점자기자금, type 자기자금 } from '../calc/equity';
import { 기준연도세후월소득, 주거조달, type ScenarioKey, type 조달 } from '../calc/housing';
import { 나이설정, 적자연도, 노후결론만들기, 은퇴비교, 은퇴시뮬레이션, 은퇴전적립, 패널주거포함, type 노후결론, type 적립결과, type 은퇴시뮬레이션결과 } from '../calc/retirement';
import { 월예산계산, 지속가능월배분 } from '../allocation/budget';
import { ensureAllocation, 배분보기만들기, type 배분보기 } from '../allocation/allocation';
import { 리포트배분만들기, 노후연결만들기, type 리포트배분, type 노후연결 } from '../allocation/link';
import { selectedGoals, type FinancialGoal } from '../goals';
import { formatPct } from '../format';
import { 만원라벨 } from '../money';
import type { PersonaInput } from '../data/persona';
import { policyProfile, type PolicyProfile } from './policy';
import { 구성원사건만들기, 가구연금공백, 가구은퇴시작, type 구성원사건 } from './retirement';
import { 노후계산을막는부족, 부족한입력, type 부족입력 } from './validate';
import { 노후판정만들기, 실행가능성판정, 판정라벨, type 노후판정, type 실행가능성 } from './feasibility';
import {
  가구월생활비,
  구성원연실수령,
  금융자산합계,
  부채합계,
  순자산,
  솔로인가,
  총자산,
  월부채상환,
  type HouseholdPlanInput,
} from './types';

export type 지표단위 = '원' | '원/월' | '원/년' | '비율' | '년' | '세' | '개월' | '건';
export type 지표기간 = '월' | '연' | '시점' | '기간';
export type 결과상태 = '계산완료' | '입력필요' | '해당없음';

export type Metric = {
  /** 안정적인 식별자. AI 검증·FAQ·리포트가 이 값으로 사실을 찾는다. */
  metricId: string;
  라벨: string;
  /** 명목 값. 계산할 수 없으면 null */
  값: number | null;
  단위: 지표단위;
  기간: 지표기간;
  /** 누구의 값인지. null 이면 가구 전체 */
  memberId: string | null;
  /** 어느 설계안 기준인지 (주거안 등). 무관하면 '-' */
  scenarioId: string;
  inputVersion: string;
  policyVersion: string;
  상태: 결과상태;
  /** 어떻게 나온 값인지 한 줄 */
  근거: string;
  /** 장기 금액의 2026년 실질가치. 없으면 null */
  실질: number | null;
  /** 실질 기준연도 */
  기준연도: number | null;
};

export type Warning = {
  code: string;
  수준: '주의' | '확인필요' | '정보';
  문구: string;
  /** 관련된 연도 */
  연도?: number[];
};

export type PlanResult = {
  clientId: string;
  inputVersion: string;
  policyVersion: string;
  scenarioId: string;
  asOfDate: string;
  priceReferenceYear: number;
  상태: 결과상태;
  입력필요: 부족입력[];
  metrics: Metric[];
  cashflow: {
    결과: 현금흐름결과;
    첫해월여유: number;
    최저월여유: number;
    최저연도: number;
    지속가능월액: number;
    제약연도: number | null;
    적자연도: number[];
    누적10년: number;
  };
  housing: {
    조달: Record<ScenarioKey, 조달>;
    자기자금: 자기자금;
    선택: ScenarioKey;
  };
  retirement: {
    사건: 구성원사건[];
    은퇴시작연도: number | null;
    연금공백: { 시작: number; 끝: number; 연수: number } | null;
    시뮬레이션: 은퇴시뮬레이션결과;
    적립: 적립결과;
    비교: 은퇴시뮬레이션결과[];
    결론: 노후결론;
  };
  allocation: {
    보기: 배분보기;
    리포트: 리포트배분;
    노후연결: 노후연결;
  };
  /**
   * 주거안별 **통합 실행가능성 판정** (실행가능성 지시서 3·9절).
   *
   * 초기자금(A)·대출 확인(B)·생활·목표 유지(C)를 분리해 종합 판정을 낸다.
   * 화면·FAQ·AI·리포트가 **이 판정만** 읽는다 — 화면마다 다시 판정하지 않는다.
   */
  feasibility: 실행가능성;
  순자산: { 총자산: number; 금융자산: number; 부채: number; 순자산: number; 월부채상환: number };
  warnings: Warning[];
  /** 엔진에 넘긴 평평한 입력 — 기존 화면이 그대로 읽을 수 있게 함께 돌려준다 */
  input: PersonaInput;
  household: HouseholdPlanInput;
  policy: PolicyProfile;
  goals: FinancialGoal[];
  settings: PlanSettings;
};

// ---------------------------------------------------------------------------
// 입력 버전
// ---------------------------------------------------------------------------

/**
 * 입력 버전 문자열.
 *
 * 소득·직업·목표·은퇴·주거안·배분이 바뀌면 이 값이 바뀐다. FAQ·AI 캐시를
 * 무효화하고, 과거 대화를 「그때 조건의 기록」으로 분리하는 데 쓴다 (로드맵 11쪽).
 */
export function 입력버전(household: HouseholdPlanInput, goals: FinancialGoal[], settings: PlanSettings): string {
  const 재료 = JSON.stringify([household, goals, settings]);
  // djb2 — 외부 의존성 없이 충돌이 드문 짧은 해시.
  let h = 5381;
  for (let i = 0; i < 재료.length; i++) h = ((h << 5) + h + 재료.charCodeAt(i)) | 0;
  return `v${(h >>> 0).toString(36)}-${재료.length.toString(36)}`;
}

// ---------------------------------------------------------------------------
// 지표 만들기
// ---------------------------------------------------------------------------

type 메타 = { inputVersion: string; policyVersion: string; scenarioId: string };

/**
 * 배분 항목 키 → metricId 조각.
 *
 * `metricId` 는 **ASCII 로 고정한다.** 화면에 보이는 한글 이름이 바뀌어도 식별자는
 * 그대로여야 AI 검증·리포트·저장된 대화가 같은 사실을 계속 가리킨다.
 */
export const 배분키slug: Record<string, string> = {
  비상자금: 'emergency',
  연금: 'pension',
  주택: 'housing',
  일반투자: 'general',
};

function 지표(
  메타: 메타,
  args: {
    metricId: string;
    라벨: string;
    값: number | null;
    단위: 지표단위;
    기간: 지표기간;
    근거: string;
    memberId?: string | null;
    상태?: 결과상태;
    실질?: number | null;
    기준연도?: number | null;
    scenarioId?: string;
  },
): Metric {
  return {
    metricId: args.metricId,
    라벨: args.라벨,
    값: args.값,
    단위: args.단위,
    기간: args.기간,
    memberId: args.memberId ?? null,
    scenarioId: args.scenarioId ?? 메타.scenarioId,
    inputVersion: 메타.inputVersion,
    policyVersion: 메타.policyVersion,
    상태: args.상태 ?? (args.값 === null ? '입력필요' : '계산완료'),
    근거: args.근거,
    실질: args.실질 ?? null,
    기준연도: args.기준연도 ?? null,
  };
}

/**
 * 지표 한 줄을 화면에 쓰는 문자열로 바꾼다.
 *
 * 금액은 **만원 단위 공통 formatter** 를 쓴다 — 사실 표가 「1,495,996 원/월」처럼
 * 원 단위로 보이던 문제를 막는다 (10쪽 「차트·비교·FAQ·리포트는 같은 formatter」).
 */
export function 지표표시(m: Metric): string {
  if (m.값 === null) return '미입력';
  switch (m.단위) {
    case '원':
      return 만원라벨(m.값);
    case '원/월':
      return 만원라벨(m.값, '월');
    case '원/년':
      return 만원라벨(m.값, '연');
    case '비율':
      return formatPct(m.값);
    case '년':
      return `${m.값}년`;
    case '세':
      return `${m.값}세`;
    case '개월':
      return `${m.값}개월`;
    case '건':
      return `${m.값}건`;
    default:
      return m.값.toLocaleString('ko-KR');
  }
}

/** metricId 로 지표 하나를 찾는다. 없으면 undefined. */
export function 지표찾기(result: PlanResult, metricId: string, memberId: string | null = null): Metric | undefined {
  return result.metrics.find(m => m.metricId === metricId && m.memberId === memberId);
}

/** 계산이 끝난 지표만 — AI 에 넘기는 사실 목록에 쓴다. */
export function 확정지표(result: PlanResult): Metric[] {
  return result.metrics.filter(m => m.상태 === '계산완료' && m.값 !== null);
}

/** 아직 계산하지 않은 노후 판정 자리 — 루프에서 바로 채운다. */
function 빈노후판정(): 노후판정 {
  return { 필요월적립: null, 가능월적립: null, 부족월적립: null, 충족: false, 조건부: true, 근거: '계산 전' };
}

// ---------------------------------------------------------------------------
// 본체
// ---------------------------------------------------------------------------

export type 계산입력 = {
  clientId: string;
  household: HouseholdPlanInput;
  goals: FinancialGoal[];
  settings: PlanSettings;
  /** 「배분안 적용」 스냅샷까지 포함한 배분 설정 */
  allocation?: unknown;
  /** 날짜 의존 계산(목표까지 남은 개월)의 기준 시각 */
  오늘?: Date;
  /** 등록 당시 희망 매매가. 현재 설계값으로 되돌리는 값이 아니다. */
  등록시희망매매가?: number | null;
};

/**
 * 가구 입력 + 정책 프로필 + 선택 시나리오 + 적용 배분 → 하나의 결과.
 */
export function calculateHouseholdPlan(args: 계산입력): PlanResult {
  const { clientId, household, goals, settings } = args;
  const policy = policyProfile(household.policyProfileId);
  // 저장·재조회와 같은 입력. 목표에 적용한 매매가가 가구 칸만 보던 경로에서 빠지지 않게 한다.
  const input = 입력만들기(household, goals, args.등록시희망매매가);
  const 선택 = settings.selected;
  const 메타: 메타 = {
    inputVersion: 입력버전(household, goals, settings),
    policyVersion: policy.id,
    scenarioId: 선택,
  };
  const 오늘 = args.오늘 ?? new Date();

  // --- 현금흐름 ---
  const cf = 현금흐름(input);
  const 시나리오 = cf.시나리오[선택];
  const 예산 = 월예산계산(input, 선택);
  const 지속 = 지속가능월배분(시나리오, input.비상자금);

  // --- 주거 ---
  const 조달 = 주거조달(input);
  const 자기자금 = 결혼시점자기자금(input);

  // --- 노후 ---
  const 노후옵션 = {
    생활수준: settings.생활수준,
    생활비방식: settings.생활비방식,
    보수적연금: settings.보수적연금,
    충격적용: settings.노후충격,
    퇴직급여반영: settings.퇴직급여반영,
    퇴직연금: settings.퇴직연금설정,
    연금: { 국민연금월액: settings.연금override.국민, 공무원연금월액: settings.연금override.공무원 },
  };
  const 시뮬 = 은퇴시뮬레이션(input, 선택, settings.투자수익률, 노후옵션);
  const 적립 = 은퇴전적립(input, 선택, settings.투자수익률, settings.노후충격, settings.퇴직급여반영, settings.퇴직연금설정);
  const 적자 = 적자연도(input, 선택);
  const 결론 = 노후결론만들기(input, 시뮬, 적립.적립연수, 적자);
  const 사건 = 구성원사건만들기(household);
  const 은퇴시작 = 가구은퇴시작(사건);
  const 공백 = 가구연금공백(사건);

  // --- 자산배분 ---
  const 배분설정 = ensureAllocation(args.allocation);
  const 보기 = 배분보기만들기(input, 선택, goals, 배분설정, 오늘);
  const 리포트 = 리포트배분만들기(보기);
  const 노후연결 = 노후연결만들기(보기, settings.투자수익률);

  const 입력필요 = 부족한입력(household);

  // --- 실행가능성 판정 (지시서 3·9절) ---
  //
  // 주거안마다 ① 초기자금 ② 대출 확인 ③ 생활·목표 유지를 따로 보고 종합 판정을 낸다.
  // 숫자는 위에서 이미 계산한 것을 **그대로** 쓴다 — 카드와 현금흐름이 같은 조건·같은
  // 연도를 쓰게 하려는 것이고(4절), 그래서 엑셀 대조 결과도 달라지지 않는다.
  const 임대안 = ['전세', '반전세', '월세'] as const;
  const 연금미확인 = 사건.some(e => e.연금확인 === '미확인');
  const 지속가능월액: Record<(typeof 임대안)[number], number> = { 전세: 0, 반전세: 0, 월세: 0 };
  const 노후판정들: Record<(typeof 임대안)[number], 노후판정> = {
    전세: 빈노후판정(),
    반전세: 빈노후판정(),
    월세: 빈노후판정(),
  };
  for (const key of 임대안) {
    const sc = cf.시나리오[key];
    지속가능월액[key] = 지속가능월배분(sc, input.비상자금).월액;
    const 그안보기 = key === 선택 ? 보기 : 배분보기만들기(input, key, goals, 배분설정, 오늘);
    // 고른 안은 확정 배분액, 다른 안은 그 안에서의 추천 배분액을 「가능 적립액」으로 본다.
    const 연금배분 =
      key === 선택 ? 보기.금액['연금'] : (그안보기.항목.find(it => it.키 === '연금')?.추천 ?? null);
    const 그안결론 =
      key === 선택
        ? 결론
        : 노후결론만들기(
            input,
            은퇴시뮬레이션(input, key, settings.투자수익률, 노후옵션),
            은퇴전적립(input, key, settings.투자수익률, settings.노후충격, settings.퇴직급여반영, settings.퇴직연금설정).적립연수,
            적자연도(input, key),
          );
    노후판정들[key] = 노후판정만들기({
      연간추가적립실질: 그안결론.연간추가적립실질,
      추가적립필요: 그안결론.추가적립필요,
      연금배분월액: 연금배분,
      연금미확인,
      // 연금 미확인만으로 적립액 계산을 비우지 않는다. 나이·소득·생활비가 없을 때만 비운다.
      입력부족: 노후계산을막는부족(입력필요).length > 0,
    });
  }
  const feasibility = 실행가능성판정({
    조달,
    시나리오현금흐름: cf.시나리오,
    지속가능월액,
    노후: 노후판정들,
    세후월소득: 기준연도세후월소득(input),
    선택,
    DSR한도: input.DSR한도,
    주거부족: 입력필요,
    비상자금: input.비상자금,
  });

  // --- 순자산 (자산 ID 기준 한 번만 합산) ---
  const 자산 = {
    총자산: 총자산(household),
    금융자산: 금융자산합계(household),
    부채: 부채합계(household),
    순자산: 순자산(household),
    월부채상환: 월부채상환(household),
  };

  const metrics: Metric[] = [];
  const M = (a: Parameters<typeof 지표>[1]) => metrics.push(지표(메타, a));

  // 현금흐름
  M({ metricId: 'cashflow.monthly_surplus.first_year', 라벨: '첫해 월 여유자금', 값: Math.round(시나리오.첫해월여유), 단위: '원/월', 기간: '월', 근거: `${선택}안 ${input.시작연도}년 — 세후 유입 − 생활비·양육비 − 주거비` });
  M({ metricId: 'cashflow.monthly_surplus.min', 라벨: '10년 중 최저 월 여유자금', 값: Math.round(시나리오.최저월여유), 단위: '원/월', 기간: '월', 근거: `${시나리오.최저연도}년` });
  M({ metricId: 'cashflow.monthly_surplus.min_year', 라벨: '최저 월 여유 연도', 값: 시나리오.최저연도, 단위: '년', 기간: '시점', 근거: '10년 현금흐름에서 월 여유가 가장 낮은 해' });
  M({ metricId: 'cashflow.monthly_surplus.sustainable', 라벨: '10년 유지 가능한 월 배분액', 값: 예산.배분가능액, 단위: '원/월', 기간: '월', 근거: '매달 같은 금액을 빼도 누적 잔액이 0 아래로 내려가지 않는 최대 금액' });
  M({ metricId: 'cashflow.cumulative_10y', 라벨: '10년 누적 여유자금', 값: Math.round(시나리오.최종누적여유), 단위: '원', 기간: '기간', 근거: `${input.시작연도}~${input.시작연도 + 9}년 누적 (유보 비상자금 포함)` });
  M({ metricId: 'cashflow.deficit_years', 라벨: '적자 연도 수', 값: 적자.length, 단위: '건', 기간: '기간', 근거: 적자.length > 0 ? `${적자.join('·')}년` : '적자 연도 없음' });

  // 고르지 않은 주거안의 현금흐름도 지표로 둔다 — 주거안 비교 질문(F5)과 AI 답변이
  // 「전세로 가면…」처럼 다른 안을 인용할 수 있어야 한다. scenarioId 로 구분한다.
  for (const key of ['전세', '반전세', '월세'] as const) {
    if (key === 선택) continue;
    const sc = cf.시나리오[key];
    M({ metricId: 'cashflow.monthly_surplus.first_year', 라벨: `${key} 첫해 월 여유자금`, 값: Math.round(sc.첫해월여유), 단위: '원/월', 기간: '월', scenarioId: key, 근거: `${key}안 ${input.시작연도}년` });
    M({ metricId: 'cashflow.monthly_surplus.min', 라벨: `${key} 10년 중 최저 월 여유자금`, 값: Math.round(sc.최저월여유), 단위: '원/월', 기간: '월', scenarioId: key, 근거: `${sc.최저연도}년` });
    M({ metricId: 'cashflow.monthly_surplus.min_year', 라벨: `${key} 최저 월 여유 연도`, 값: sc.최저연도, 단위: '년', 기간: '시점', scenarioId: key, 근거: `${key}안에서 월 여유가 가장 낮은 해` });
    M({ metricId: 'cashflow.cumulative_10y', 라벨: `${key} 10년 누적 여유자금`, 값: Math.round(sc.최종누적여유), 단위: '원', 기간: '기간', scenarioId: key, 근거: `${input.시작연도}~${input.시작연도 + 9}년 누적` });
  }

  // 순자산 — 중복 합산 없음
  M({ metricId: 'networth.total_assets', 라벨: '총자산', 값: 자산.총자산, 단위: '원', 기간: '시점', scenarioId: '-', 근거: '등록한 자산을 자산 ID 기준 한 번만 합산 (미래 목표 금액은 넣지 않는다)' });
  M({ metricId: 'networth.financial_assets', 라벨: '금융자산', 값: 자산.금융자산, 단위: '원', 기간: '시점', scenarioId: '-', 근거: '부동산을 뺀 금융자산 합계' });
  M({ metricId: 'networth.liabilities', 라벨: '부채 잔액', 값: 자산.부채, 단위: '원', 기간: '시점', scenarioId: '-', 근거: '등록한 부채 잔액 합계 (월 납입액과 다른 값)' });
  M({ metricId: 'networth.net_worth', 라벨: '순자산', 값: 자산.순자산, 단위: '원', 기간: '시점', scenarioId: '-', 근거: '총자산 − 부채 잔액' });
  M({ metricId: 'networth.monthly_debt_payment', 라벨: '월 부채 상환액', 값: 자산.월부채상환, 단위: '원/월', 기간: '월', scenarioId: '-', 근거: '등록한 부채의 월 납입액 합계' });

  // 주거
  for (const key of ['전세', '반전세', '월세', '매수'] as ScenarioKey[]) {
    const h = 조달[key];
    M({ metricId: 'housing.monthly_cost', 라벨: `${key} 월 주거비`, 값: Math.round(h.월주거비합계), 단위: '원/월', 기간: '월', scenarioId: key, 근거: '대출 이자·원리금 + 월세 (첫해 기준)' });
    M({ metricId: 'housing.required_amount', 라벨: `${key} 필요액`, 값: Math.round(h.필요액), 단위: '원', 기간: '시점', scenarioId: key, 근거: key === '매수' ? '매매가 + 취득세' : '보증금' });
    M({ metricId: 'housing.unmet_equity', 라벨: `${key} 미해결 부족분`, 값: Math.round(h.미해결부족분), 단위: '원', 기간: '시점', scenarioId: key, 근거: '필요액 − 자기자금 − 규정 기반 조달 가정' });
  }
  M({ metricId: 'housing.own_equity', 라벨: '주거 투입 가능 자기자금', 값: Math.round(자기자금.합계), 단위: '원', 기간: '시점', scenarioId: '-', 근거: '예금·투자자산·결혼 전 저축 + 축의금 + 증여 − 결혼비용 − 비상자금 유보' });

  // 목표
  for (const goal of selectedGoals(goals)) {
    const 항목 = 보기.항목.find(it => (goal.type === 'housing' ? it.키 === '주택' : goal.type === 'retirement' ? it.키 === '연금' : goal.type === 'emergency' ? it.키 === '비상자금' : null) !== null && ((goal.type === 'housing' && it.키 === '주택') || (goal.type === 'retirement' && it.키 === '연금') || (goal.type === 'emergency' && it.키 === '비상자금')));
    if (!항목) continue;
    M({ metricId: `goal.${goal.type}.monthly_required`, 라벨: `${항목.이름} 월 필요 적립액`, 값: 항목.추천, 단위: '원/월', 기간: '월', 근거: 항목.안내 ?? '목표금액·기한·기존 준비금으로 역산' , 상태: 항목.안내 ? '입력필요' : '계산완료' });
    M({ metricId: `goal.${goal.type}.shortfall`, 라벨: `${항목.이름} 부족액`, 값: 항목.부족, 단위: '원/월', 기간: '월', 근거: '목표액 − 배정액' });
  }

  // 노후 — 구성원별 사건
  for (const e of 사건) {
    M({ metricId: 'retirement.retire_year', 라벨: `${e.표시명} 은퇴 연도`, 값: e.은퇴연도, 단위: '년', 기간: '시점', memberId: e.memberId, scenarioId: '-', 근거: e.만나이 !== null && e.은퇴나이 !== null ? `기준일 만 ${e.만나이}세 · 은퇴 ${e.은퇴나이}세` : '나이 또는 은퇴 나이가 없습니다' });
    M({ metricId: 'retirement.pension_start_year', 라벨: `${e.표시명} 연금 개시 연도`, 값: e.연금개시연도, 단위: '년', 기간: '시점', memberId: e.memberId, scenarioId: '-', 근거: e.연금개시나이 !== null ? `공적연금 개시 ${e.연금개시나이}세` : '연금 개시 나이가 없습니다' });
    M({ metricId: 'retirement.income_gap_years', 라벨: `${e.표시명} 소득 공백`, 값: e.공백연수, 단위: '년', 기간: '기간', memberId: e.memberId, scenarioId: '-', 근거: '은퇴 연도 ~ 연금 개시 연도' });
    M({ metricId: 'retirement.pension_monthly', 라벨: `${e.표시명} 연금 월 수령액`, 값: e.연금월액, 단위: '원/월', 기간: '월', memberId: e.memberId, scenarioId: '-', 근거: e.연금확인 === '미확인' ? '연금 미확인 — 고객 확인 필요' : e.연금확인 === '추정' ? '산식 추정치 — 공단 조회값 확인 필요' : `확인 방법: ${e.연금확인}`, 상태: e.연금월액 === null ? '입력필요' : '계산완료' });
  }
  M({ metricId: 'retirement.household_start_year', 라벨: '가구 은퇴 시작 연도', 값: 은퇴시작, 단위: '년', 기간: '시점', scenarioId: '-', 근거: '가장 먼저 은퇴하는 구성원 기준' });
  M({ metricId: 'retirement.household_gap_years', 라벨: '가구 연금 공백', 값: 공백?.연수 ?? null, 단위: '년', 기간: '기간', scenarioId: '-', 근거: 공백 ? `${공백.시작}~${공백.끝}년` : '구성원 은퇴·연금 개시 입력이 필요합니다' });
  M({ metricId: 'retirement.assets_at_retirement', 라벨: '은퇴 시점 자산', 값: Math.round(시뮬.은퇴시점자산), 단위: '원', 기간: '시점', 근거: `${선택}안 · 명목 ${(settings.투자수익률 * 100).toFixed(1)}% 가정`, 실질: Math.round(시뮬.은퇴시점자산실질), 기준연도: 2026 });
  M({ metricId: 'retirement.final_balance', 라벨: `${input.시뮬레이션종료나이}세 잔액`, 값: Math.round(시뮬.최종잔액), 단위: '원', 기간: '시점', 근거: '명목. 실질은 2026년 기준', 실질: Math.round(시뮬.최종잔액실질), 기준연도: 2026 });
  M({ metricId: 'retirement.depletion_age', 라벨: '자산 소진 나이', 값: 시뮬.소진나이, 단위: '세', 기간: '시점', 근거: 시뮬.소진나이 === null ? `${input.시뮬레이션종료나이}세까지 자산이 남습니다` : '자산이 0 아래로 내려가는 첫 나이', 상태: 시뮬.소진나이 === null ? '해당없음' : '계산완료' });
  M({ metricId: 'retirement.additional_monthly_saving', 라벨: '추가 적립 필요액', 값: 결론.추가적립필요 ? Math.round(결론.연간추가적립실질 / 12) : 0, 단위: '원/월', 기간: '월', 근거: '2026년 실질. 적자 연도를 피해 시작', 실질: 결론.추가적립필요 ? Math.round(결론.연간추가적립실질 / 12) : 0, 기준연도: 2026 });

  // 자산배분 — metricId 는 ASCII 로 고정한다. AI 검증·리포트가 이 값으로 사실을 찾으므로
  // 화면 표시 이름(한글)이 바뀌어도 식별자는 그대로여야 한다.
  M({ metricId: 'allocation.available_monthly', 라벨: '월 배분 가능액', 값: 보기.예산.배분가능액, 단위: '원/월', 기간: '월', 근거: '10년 유지 가능 기준' });
  for (const it of 보기.항목) {
    const slug = 배분키slug[it.키];
    M({ metricId: `allocation.${slug}.recommended`, 라벨: `${it.이름} 추천 배분`, 값: it.추천, 단위: '원/월', 기간: '월', 근거: it.안내 ?? '우선순위: 비상자금 → 연금 → 주택 → 일반투자' });
    M({ metricId: `allocation.${slug}.final`, 라벨: `${it.이름} 확정 배분`, 값: 보기.금액[it.키], 단위: '원/월', 기간: '월', 근거: 배분설정.적용 ? `${배분설정.적용.적용시각} 적용` : '아직 적용하지 않았습니다 (추천값)' });
  }

  // 실행가능성 — 판정 코드는 문자열이라 지표로 두지 않고 `feasibility` 로 내려보낸다.
  // 지표로는 **판정의 근거가 되는 숫자**를 둔다. AI 검증·FAQ·리포트가 같은 값을 쓴다.
  for (const key of ['전세', '반전세', '월세', '매수'] as ScenarioKey[]) {
    const v = feasibility.시나리오[key];
    M({ metricId: 'feasibility.initial_shortfall', 라벨: `${key} 초기자금 부족액`, 값: v.A.부족액, 단위: '원', 기간: '시점', scenarioId: key, 근거: `필요 ${만원라벨(v.A.필요액)} − 자기자금 ${만원라벨(v.A.자기자금)} − 추정 대출 ${만원라벨(v.A.추정대출)}` });
    M({ metricId: 'feasibility.estimated_loan', 라벨: `${key} 추정 대출액`, 값: v.B.추정대출합계, 단위: '원', 기간: '시점', scenarioId: key, 근거: '규정 기반 조달 시나리오 가정. 승인액이 아닙니다' });
    if (v.C) {
      M({ metricId: 'feasibility.min_cumulative', 라벨: `${key} 10년 중 최저 누적 잔액`, 값: v.C.최저누적, 단위: '원', 기간: '기간', scenarioId: key, 근거: `${v.C.최저누적연도}년 (비상자금 포함). 0 아래면 적자 연도를 메울 수 없습니다` });
      M({ metricId: 'feasibility.sustainable_monthly', 라벨: `${key} 10년 유지 가능 월 배분액`, 값: v.C.지속가능월액, 단위: '원/월', 기간: '월', scenarioId: key, 근거: '생활·양육비·주거비를 낸 뒤 10년 내내 낼 수 있는 금액' });
    }
  }
  const 선택C = feasibility.선택판정.C;
  if (선택C) {
    M({ metricId: 'retirement.required_monthly_saving', 라벨: '노후 목표에 필요한 월 적립액', 값: 선택C.노후.필요월적립, 단위: '원/월', 기간: '월', 근거: 선택C.노후.근거, 실질: 선택C.노후.필요월적립, 기준연도: 2026, 상태: 선택C.노후.필요월적립 === null ? '입력필요' : '계산완료' });
    M({ metricId: 'retirement.possible_monthly_saving', 라벨: '지금 가능한 월 적립액', 값: 선택C.노후.가능월적립, 단위: '원/월', 기간: '월', 근거: '현재 배분에서 연금으로 가는 금액', 상태: 선택C.노후.가능월적립 === null ? '입력필요' : '계산완료' });
    M({ metricId: 'retirement.saving_shortfall', 라벨: '모자란 월 적립액', 값: 선택C.노후.부족월적립, 단위: '원/월', 기간: '월', 근거: '필요 월 적립액 − 지금 가능한 월 적립액 (2026년 실질)', 실질: 선택C.노후.부족월적립, 기준연도: 2026, 상태: 선택C.노후.부족월적립 === null ? '입력필요' : '계산완료' });
  }

  // --- 경고 ---
  const warnings: Warning[] = [];
  // 고른 안이 실행 불가면 **자동으로 다른 안을 고르지 않고** 재검토를 요청한다 (9절).
  if (feasibility.재검토필요) {
    const 대안 = feasibility.실행가능안;
    warnings.push({
      code: 'feasibility.selected_needs_review',
      수준: '주의',
      문구: `현재 선택안 재검토 필요 — ${선택}안은 「${판정라벨[feasibility.선택판정.종합]}」입니다. ${feasibility.선택판정.이유[0] ?? ''}${대안.length > 0 ? ` 실행안으로 확정할 수 있는 안: ${대안.join('·')}.` : ' 지금 조건에서는 확정할 수 있는 안이 없습니다 — 주거 조건이나 목표를 조정해야 합니다.'}`,
    });
  }
  if (feasibility.선택판정.시뮬레이션전용) {
    warnings.push({
      code: 'feasibility.simulation_only',
      수준: '확인필요',
      문구: `${선택}안은 초기자금이 ${만원라벨(feasibility.선택판정.A.부족액)} 모자라 **비교용 시뮬레이션**입니다. 입주한 것으로 보고 만든 현금흐름이 아니며 실행안으로 확정할 수 없습니다.`,
    });
  }
  if (선택C && !선택C.노후.충족 && (선택C.노후.부족월적립 ?? 0) > 0) {
    warnings.push({
      code: 'retirement.saving_shortfall',
      수준: '주의',
      문구: `노후 목표에 월 ${만원라벨(선택C.노후.필요월적립 ?? 0)} 가 필요한데 지금 낼 수 있는 금액은 월 ${만원라벨(선택C.노후.가능월적립 ?? 0)} 입니다. 월 ${만원라벨(선택C.노후.부족월적립 ?? 0)} 모자랍니다 (2026년 실질). 소득의 7% 를 넣었다는 것만으로 준비가 끝난 것은 아닙니다.`,
    });
  }
  if (적자.length > 0) {
    warnings.push({
      code: 'cashflow.deficit_years',
      수준: '주의',
      문구: `${적자.join('·')}년은 월 여유가 음수입니다. 첫해 여유를 기준으로 배분을 짜면 그 해에 유지할 수 없어, 10년 내내 유지할 수 있는 금액(월 ${예산.배분가능액.toLocaleString()}원)을 기준으로 잡았습니다.`,
      연도: 적자,
    });
  }
  if (지속.월액 === 0) {
    warnings.push({ code: 'allocation.not_sustainable', 수준: '주의', 문구: '10년 동안 유지할 수 있는 정기 배분액이 없습니다. 주거안을 바꾸거나 지출을 줄여야 합니다. 적자 가구에 자동 저축을 만들지 않습니다.' });
  }
  const 가정구간 = 양육비가정구간(input);
  if (가정구간.length > 0) {
    warnings.push({
      code: 'children.cost_assumed',
      수준: '확인필요',
      문구: `만 7세 이후 양육비는 자료(육아정책연구소 0~6세) 범위 밖이라 만 6세 금액을 유지한 가정입니다. 해당 연도: ${[...new Set(가정구간.map(v => v.연도))].join('·')}년`,
      연도: [...new Set(가정구간.map(v => v.연도))],
    });
  }
  if (input.육아휴직적용 === 0 && input.자녀수 > 0) {
    warnings.push({ code: 'children.leave_not_modeled', 수준: '확인필요', 문구: '육아휴직으로 줄어드는 소득은 반영하지 않았습니다. 휴직 기간과 수당을 입력하면 반영합니다.' });
  }
  if (settings.생활비방식 === '패널') {
    warnings.push({
      code: 'retirement.panel_housing',
      수준: '정보',
      문구: `${패널주거포함.처리} 주거 포함분 ${(패널주거포함.비율 * 100).toFixed(1)}% (${패널주거포함.분자.toLocaleString()}원 ÷ ${패널주거포함.분모.toLocaleString()}원).`,
    });
  }
  if (사건.some(e => e.연금확인 === '미확인')) {
    warnings.push({ code: 'retirement.pension_unknown', 수준: '확인필요', 문구: '예상 연금액이 없고 추정 근거도 없는 구성원이 있습니다. 「연금 미확인」 조건부 결과입니다.' });
  }
  if (사건.some(e => e.연금확인 === '추정')) {
    warnings.push({
      code: 'retirement.pension_estimated',
      수준: '확인필요',
      문구: '연금 월액을 공단 조회값이 아니라 **산식 추정치**로 계산했습니다. 공단 조회값을 넣으면 결과가 정확해집니다.',
    });
  }
  if (사건.some(e => e.이미은퇴)) {
    warnings.push({ code: 'retirement.already_retired', 수준: '정보', 문구: '이미 은퇴한 구성원이 있습니다. 과거 기간을 적립기간으로 만들지 않습니다.' });
  }
  if (솔로인가(household) && 가구월생활비(household) === null) {
    warnings.push({ code: 'expenses.missing', 수준: '확인필요', 문구: '가구 월 생활비가 비어 있어 기본값으로 계산했습니다. 1인 가구에 2인 생활비를 쓰지 않도록 직접 입력해 주세요.' });
  }
  const 미입력소득 = household.members.filter(m => 구성원연실수령(m, household.설계시작연도) === null && !m.교원상세 && !m.임금곡선);
  for (const m of 미입력소득) {
    warnings.push({ code: 'income.missing', 수준: '확인필요', 문구: `${m.표시명}의 실수령 소득이 비어 있습니다. 무소득이면 0 을 입력해 주세요 — 빈칸과 0 은 다릅니다.` });
  }

  const 상태: 결과상태 = 입력필요.length === 0 ? '계산완료' : '입력필요';

  return {
    clientId,
    inputVersion: 메타.inputVersion,
    policyVersion: 메타.policyVersion,
    scenarioId: 선택,
    asOfDate: household.asOfDate,
    priceReferenceYear: household.priceReferenceYear,
    상태,
    입력필요,
    metrics,
    cashflow: {
      결과: cf,
      첫해월여유: Math.round(시나리오.첫해월여유),
      최저월여유: Math.round(시나리오.최저월여유),
      최저연도: 시나리오.최저연도,
      지속가능월액: 예산.배분가능액,
      제약연도: 예산.제약연도,
      적자연도: 적자,
      누적10년: Math.round(시나리오.최종누적여유),
    },
    housing: { 조달, 자기자금, 선택 },
    retirement: {
      사건,
      은퇴시작연도: 은퇴시작,
      연금공백: 공백,
      시뮬레이션: 시뮬,
      적립,
      비교: 은퇴비교(input, 선택, 노후옵션),
      결론,
    },
    allocation: { 보기, 리포트, 노후연결 },
    feasibility,
    순자산: 자산,
    warnings,
    input,
    household,
    policy,
    goals,
    settings,
  };
}

/** 나이 설정을 화면이 그대로 읽을 수 있게 — 은퇴 나이 표시에 쓴다. */
export { 나이설정 };
