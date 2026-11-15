/**
 * 고객별 재무목표.
 *
 * 기존 `lib/data/checklist.ts` 의 정적 `재무목표` 배열을 대체한다. 목표는
 * 고객 레코드(`ClientRecord.goals`)에 저장되고, 선택한 목표만 상담 화면과
 * 리포트에 나온다.
 *
 * 계산 엔진과의 연결은 이 파일의 `applyGoalsToInput` 한 곳에서만 관리한다.
 * 목표와 `PersonaInput` 양쪽에서 같은 비용을 두 번 차감하지 않기 위해,
 * 동기화는 항상 **덮어쓰기**(가산이 아니라 대입)로 처리한다.
 */

import type { PersonaInput } from './data/persona';
import { formatKRW } from './format';

export type FinancialGoalType =
  | 'marriage'
  | 'childcare'
  | 'housing'
  | 'vehicle'
  | 'education'
  | 'retirement'
  | 'emergency'
  | 'debt'
  | 'travel'
  | 'startup'
  | 'custom';

/** 목표금액이 어디서 왔는지 — 화면에 출처와 기준시점을 그대로 표시한다. */
export type GoalAmountSource = {
  kind: 'official-average' | 'market-lookup' | 'manual';
  label: string;
  url?: string;
  /** 통계·시세의 기준시점 (예: '2026-02') */
  referenceDate?: string;
  /** 조회한 시각 (ISO) */
  checkedAt?: string;
};

export type GoalPriority = 'high' | 'medium' | 'low';
export type GoalStatus = 'draft' | 'confirmed';

/** 결혼 — 결혼서비스(식장+스드메)와 나머지 비용을 나눠서 합계를 낸다. */
export type MarriageDetails = {
  결혼서비스비용: number | null;
  혼수예물: number | null;
  신혼여행: number | null;
  기타비용: number | null;
};

/** 자녀 출산·양육 */
export type ChildcareDetails = {
  자녀수: number | null;
  /** 자녀별 출산 예정 연도. 길이는 자녀수를 따른다. */
  출산예정연도: (number | null)[];
  /** 체크하면 연령별 양육비 표 대신 아래 월 양육비를 쓴다 */
  월양육비직접설정: boolean;
  월양육비: number | null;
};

/**
 * 내 집 마련.
 *
 * `조회스냅샷` 은 「목표에 적용」을 누른 시점의 조회 조건과 근거다. 제출용 출력이
 * 같은 조건을 재현할 수 있어야 하므로 금액만 저장하지 않는다 (로드맵 9쪽).
 */
export type HousingDetails = {
  지역: string;
  단지: string;
  전용면적: number | null;
  거래유형: '매매' | '전세' | '월세';
  /** 고른 단지를 같은 이름과 구분하는 주소. 직접 입력이면 빈 값. */
  법정동?: string;
  지번?: string;
  단지주소?: string;
  /** 실거래 조회에 쓴 기간·직거래 포함. 저장 후 다시 열 때 같은 조건으로 맞춘다. */
  조회개월?: number;
  직거래포함?: boolean;
  조회스냅샷?: HousingLookupSnapshot | null;
};

export type HousingLookupSnapshot = {
  지역코드: string;
  지역: string;
  단지: string;
  주소: string;
  법정동?: string;
  지번?: string;
  전용면적: number | null;
  금액: number;
  기준: string;
  tier: string;
  등급: string;
  거래기간: string;
  표본수: number;
  조회시각: string;
  보정기준월: string | null;
  개월수?: number;
  직거래포함?: boolean;
  /** 선택한 거래의 계약일. 중간값·추정치 적용에는 없다. */
  거래일?: string | null;
};

/** 자동차 구매 */
export type VehicleDetails = {
  구분: '신차' | '중고차';
  제조사: string;
  대표차명: string;
  모델: string;
  연식: number | null;
  예상가격: number | null;
};

type GoalBase = {
  id: string;
  selected: boolean;
  title: string;
  /** 'YYYY-MM' 또는 'YYYY' */
  targetDate: string | null;
  targetAmount: number | null;
  priority: GoalPriority;
  status: GoalStatus;
  source: GoalAmountSource;
  notes: string;
};

/** 상세값이 없는 목표 타입 */
export type SimpleGoalType = Exclude<FinancialGoalType, 'marriage' | 'childcare' | 'housing' | 'vehicle'>;

export type FinancialGoal =
  | (GoalBase & { type: 'marriage'; details: MarriageDetails })
  | (GoalBase & { type: 'childcare'; details: ChildcareDetails })
  | (GoalBase & { type: 'housing'; details: HousingDetails })
  | (GoalBase & { type: 'vehicle'; details: VehicleDetails })
  | (GoalBase & { type: SimpleGoalType; details: Record<string, never> });

// ---------------------------------------------------------------------------
// 참고값과 출처
// ---------------------------------------------------------------------------

/**
 * 한국소비자원 결혼서비스 가격 동향 — 2026년 2월 조사 전국 평균.
 * 결혼식장 + 스튜디오·드레스·메이크업 **합계**이며, 혼수·예물·신혼여행·주거비를
 * 포함한 전체 결혼비용이 아니다.
 */
export const 결혼서비스참고값 = {
  금액: 21_390_000,
  기준시점: '2026-02',
  출처: '한국소비자원, 2월 결혼서비스 가격 동향 조사 결과',
  url: 'https://www.kca.go.kr/kca/sub.do?cate=00000051&menukey=5293&mode=view&no=1004445959&page=1',
  범위: '결혼식장 + 스튜디오·드레스·메이크업 합계. 혼수·예물·신혼여행·주거비는 포함하지 않습니다.',
} as const;

/**
 * 육아정책연구소 2023 KICCE 소비실태조사 — 영유아 1인당 월평균 양육비.
 * 요약 참고값이다. 기본 계산은 `lib/data/tables.ts` 의 연령별 표를 쓴다.
 */
export const 영유아월양육비참고값 = {
  금액: 807_000,
  기준연도: 2023,
  출처: '육아정책연구소 2025 네트워크 포럼 자료 (2023 KICCE 소비실태조사)',
  url: 'https://repo.kicce.re.kr/bitstream/2019.oak/5833/2/SP2501.pdf',
  범위: '영유아 1인당 월평균 양육비. 연령별 차이와 정부 지원금은 반영하지 않은 단순 평균입니다.',
} as const;

/** 기준연도 금액을 계획연도 금액으로 환산한다. 원문 값과 구분해 표시해야 한다. */
export function 물가환산(금액: number, 기준연도: number, 계획연도: number, 물가상승률: number): number {
  const 연수 = 계획연도 - 기준연도;
  if (연수 === 0) return 금액;
  return Math.round(금액 * Math.pow(1 + 물가상승률, 연수));
}

export function marriageSource(): GoalAmountSource {
  return {
    kind: 'official-average',
    label: `${결혼서비스참고값.출처} (${결혼서비스참고값.기준시점} 전국 평균)`,
    url: 결혼서비스참고값.url,
    referenceDate: 결혼서비스참고값.기준시점,
  };
}

export function childcareSource(): GoalAmountSource {
  return {
    kind: 'official-average',
    label: `${영유아월양육비참고값.출처} (${영유아월양육비참고값.기준연도}년 기준)`,
    url: 영유아월양육비참고값.url,
    referenceDate: String(영유아월양육비참고값.기준연도),
  };
}

export function manualSource(label = '직접 입력'): GoalAmountSource {
  return { kind: 'manual', label };
}

// ---------------------------------------------------------------------------
// 목표 카탈로그
// ---------------------------------------------------------------------------

export type GoalDefinition = {
  type: FinancialGoalType;
  이름: string;
  설명: string;
  /** 사이드 아이콘 대신 쓰는 짧은 기호 */
  기호: string;
  /**
   * 현금흐름·노후 계산에 실제로 반영되는 목표인지.
   * false 면 화면에 "목표 등록됨 · 현금흐름 반영 전" 으로 표시한다.
   */
  계산반영: boolean;
};

export const goalCatalog: GoalDefinition[] = [
  { type: 'marriage', 이름: '결혼', 설명: '예식·스드메·혼수·신혼여행 비용을 나눠 잡습니다.', 기호: '◍', 계산반영: true },
  { type: 'childcare', 이름: '자녀 출산·양육', 설명: '자녀 수와 출산 시점, 월 양육비를 설정합니다.', 기호: '◔', 계산반영: true },
  { type: 'housing', 이름: '내 집 마련', 설명: '지역·단지·면적을 두고 실거래가로 목표금액을 잡습니다.', 기호: '⌂', 계산반영: true },
  { type: 'vehicle', 이름: '자동차 구매', 설명: '신차·중고차 예상가격을 직접 넣거나 공식 시세로 확인합니다.', 기호: '⛟', 계산반영: false },
  { type: 'education', 이름: '자녀 교육', 설명: '진학 시점과 교육비 목표를 남깁니다.', 기호: '✎', 계산반영: false },
  { type: 'retirement', 이름: '노후 준비', 설명: '연금 3층과 투자 수익률 시나리오로 점검합니다.', 기호: '◐', 계산반영: true },
  { type: 'emergency', 이름: '비상자금 마련', 설명: '예상치 못한 지출에 대비할 금액을 정합니다.', 기호: '◈', 계산반영: false },
  { type: 'debt', 이름: '부채 상환', 설명: '상환 목표 시점과 금액을 남깁니다.', 기호: '◎', 계산반영: false },
  { type: 'travel', 이름: '여행', 설명: '여행 시점과 예산을 남깁니다.', 기호: '✈', 계산반영: false },
  { type: 'startup', 이름: '창업', 설명: '창업 시점과 초기 자금을 남깁니다.', 기호: '◇', 계산반영: false },
];

export function goalDefinition(type: FinancialGoalType): GoalDefinition {
  if (type === 'custom') {
    return { type: 'custom', 이름: '기타 목표', 설명: '직접 적는 목표입니다.', 기호: '＋', 계산반영: false };
  }
  const found = goalCatalog.find(g => g.type === type);
  if (!found) throw new Error(`알 수 없는 목표 타입: ${type}`);
  return found;
}

export function goalLabel(goal: FinancialGoal): string {
  return goal.title.trim() || goalDefinition(goal.type).이름;
}

/** 계산에 아직 연결하지 않은 목표인지 */
export function 반영전(goal: FinancialGoal): boolean {
  return !goalDefinition(goal.type).계산반영;
}

export const priorityLabel: Record<GoalPriority, string> = { high: '높음', medium: '보통', low: '낮음' };

/** 상담 화면·리포트에서 쓰는 상태 배지 문구 */
export function goalStatusLabel(goal: FinancialGoal): string {
  if (goal.status === 'confirmed') return '확정';
  return 반영전(goal) ? '미확정' : '설계 중';
}

/** '2029년 · 5,000만 원' 형태의 한 줄 요약. 비어 있는 값은 생략한다. */
export function goalTargetLabel(goal: FinancialGoal): string {
  const parts: string[] = [];
  if (goal.targetDate) parts.push(/^\d{4}$/.test(goal.targetDate) ? `${goal.targetDate}년` : goal.targetDate);
  if (goal.targetAmount !== null) parts.push(formatKRW(goal.targetAmount));
  return parts.length === 0 ? '시점·금액 미정' : parts.join(' · ');
}

/** 목표 상세를 짧게 풀어 쓴다 — 리포트 각주와 상담 화면 카드에 쓴다. */
export function goalDetailText(goal: FinancialGoal): string {
  switch (goal.type) {
    case 'marriage': {
      const 합계 = marriageTotal(goal.details);
      return 합계 === null ? '예식·혼수·여행 비용을 나눠 입력할 수 있습니다.' : `결혼서비스·혼수·여행 합계 ${formatKRW(합계)} 을 현금흐름의 결혼비용으로 반영`;
    }
    case 'childcare': {
      const d = goal.details;
      const 수 = d.자녀수 === null ? '자녀 수 미정' : `자녀 ${d.자녀수}명`;
      const 연도 = d.출산예정연도.filter((y): y is number => y !== null);
      const 시점 = 연도.length === 0 ? '출산 시점 미정' : 연도.map((y, i) => `${i === 0 ? '첫째' : '둘째'} ${y}년`).join(' · ');
      const 방식 = d.월양육비직접설정 && d.월양육비 !== null ? `월 양육비 직접 설정 ${formatKRW(d.월양육비)}` : '연령별 양육비 표 기준';
      return `${수} · ${시점} · ${방식}`;
    }
    case 'housing': {
      const d = goal.details;
      const 조건 = [d.지역, d.단지, d.전용면적 === null ? '' : `전용 ${d.전용면적}㎡`, d.거래유형].filter(Boolean).join(' · ');
      return 조건 || '지역·단지·면적을 적어 두면 실거래가 조회에서 같은 조건으로 찾습니다.';
    }
    case 'vehicle': {
      const d = goal.details;
      const 조건 = [d.구분, d.제조사, d.대표차명, d.모델, d.연식 === null ? '' : `${d.연식}년식`].filter(Boolean).join(' · ');
      return 조건 || '신차·중고차 조건과 예상 가격을 기록합니다.';
    }
    default:
      return goalDefinition(goal.type).설명;
  }
}

// ---------------------------------------------------------------------------
// 생성
// ---------------------------------------------------------------------------

function detailsFor(type: FinancialGoalType): FinancialGoal['details'] {
  switch (type) {
    case 'marriage':
      return { 결혼서비스비용: null, 혼수예물: null, 신혼여행: null, 기타비용: null };
    case 'childcare':
      return { 자녀수: null, 출산예정연도: [], 월양육비직접설정: false, 월양육비: null };
    case 'housing':
      return { 지역: '', 단지: '', 전용면적: null, 거래유형: '매매', 조회스냅샷: null };
    case 'vehicle':
      return { 구분: '중고차', 제조사: '', 대표차명: '', 모델: '', 연식: null, 예상가격: null };
    default:
      return {};
  }
}

/** 식별자는 기본 목표는 타입명, 기타 목표만 난수를 쓴다 — 마이그레이션이 중복을 만들지 않게 한다. */
export function goalId(type: FinancialGoalType, seq?: number): string {
  if (type !== 'custom') return `goal-${type}`;
  return `goal-custom-${seq ?? Math.random().toString(36).slice(2, 10)}`;
}

export function newGoal(type: FinancialGoalType, patch: Partial<GoalBase> = {}, seq?: number): FinancialGoal {
  const base: GoalBase = {
    id: goalId(type, seq),
    selected: false,
    title: type === 'custom' ? '' : goalDefinition(type).이름,
    targetDate: null,
    targetAmount: null,
    priority: 'medium',
    status: 'draft',
    source: manualSource(),
    notes: '',
    ...patch,
  };
  return { ...base, type, details: detailsFor(type) } as FinancialGoal;
}

/** 새 고객 — 기본 목표 10개를 모두 '선택 안 함' 상태로 둔다. 상세값은 빈칸에서 시작한다. */
export function defaultGoals(): FinancialGoal[] {
  return goalCatalog.map(def => newGoal(def.type));
}

/**
 * 예시 고객 김OO 부부 — 결혼·자녀·내 집 마련·노후가 선택된 상태.
 * 금액은 기존 입력값(결혼비용 5,000만 원, 희망매매가 14억 원)을 그대로 쓴다.
 */
export function sampleGoals(input: Pick<PersonaInput, '결혼비용' | '희망매매가' | '시작연도' | '첫째출생연도' | '둘째출생연도' | '남편나이'>): FinancialGoal[] {
  return defaultGoals().map(goal => {
    switch (goal.type) {
      case 'marriage':
        return {
          ...goal,
          selected: true,
          status: 'confirmed',
          priority: 'high',
          targetDate: String(input.시작연도),
          targetAmount: input.결혼비용,
          source: manualSource('고객 확정 금액'),
          notes: '예식·예물·혼수·여행 합계로 확정된 금액입니다.',
          details: { 결혼서비스비용: null, 혼수예물: null, 신혼여행: null, 기타비용: null },
        };
      case 'childcare':
        return {
          ...goal,
          selected: true,
          status: 'draft',
          priority: 'high',
          targetDate: String(input.첫째출생연도),
          targetAmount: null,
          source: manualSource('연령별 양육비 표 기준'),
          notes: '출산 시점은 가정값입니다. 고객 확인이 필요합니다.',
          details: {
            자녀수: 2,
            출산예정연도: [input.첫째출생연도, input.둘째출생연도],
            월양육비직접설정: false,
            월양육비: null,
          },
        };
      case 'housing':
        return {
          ...goal,
          selected: true,
          // 14억 매수는 **향후 목표이고 시점이 미확정**이다 (페르소나 자료).
          // 목표 시점을 비워 둔다 — 결혼 연도로 적어 두면 월 필요 적립액이
          // 1억 원대로 잡혀 「지금 당장 모아야 하는 돈」처럼 보인다.
          status: 'draft',
          priority: 'high',
          targetDate: null,
          targetAmount: input.희망매매가,
          source: manualSource('고객 희망 가격'),
          // 희망 지역은 페르소나 자료가 서울을 전제로 적어 둔 것을 따른다 —
          // 희망매매가 14억은 「서울 평균 15억 2,162만 원(KB 2026-01)」 기준이고
          // 생애최초LTV 70%도 「서울 전역 규제지역(10·15)」 근거다 (persona.ts).
          // 자치구는 자료에 없으므로 적지 않는다. 서울은 전역이 토허제 구역이라
          // 자치구를 몰라도 판정된다.
          notes: '향후 내 집 마련 · 시점 미확정. 매수·전세·반전세·월세를 같은 기준으로 비교합니다.',
          details: { 지역: '서울특별시', 단지: '', 전용면적: null, 거래유형: '매매' as const },
        };
      case 'retirement':
        return {
          ...goal,
          selected: true,
          status: 'draft',
          priority: 'medium',
          targetDate: String(2026 + (65 - input.남편나이)),
          targetAmount: null,
          source: manualSource('노후 시나리오 계산 결과'),
          notes: '연금 3층과 투자 수익률 시나리오로 점검합니다.',
          details: {},
        };
      default:
        return goal;
    }
  });
}

// ---------------------------------------------------------------------------
// 합계와 동기화
// ---------------------------------------------------------------------------

/** 결혼 목표의 상세 항목 합계. 하나도 입력하지 않았으면 null. */
export function marriageTotal(details: MarriageDetails): number | null {
  const parts = [details.결혼서비스비용, details.혼수예물, details.신혼여행, details.기타비용];
  if (parts.every(v => v === null)) return null;
  return parts.reduce<number>((sum, v) => sum + (v ?? 0), 0);
}

export function findGoal(goals: FinancialGoal[], type: FinancialGoalType): FinancialGoal | undefined {
  return goals.find(g => g.type === type);
}

export function selectedGoals(goals: FinancialGoal[]): FinancialGoal[] {
  return goals.filter(g => g.selected);
}

/**
 * 목표 → `PersonaInput` 동기화. **동기화 규칙은 이 함수에만 둔다.**
 *
 * - 선택한 목표만 반영한다. 선택하지 않은 목표의 상세값은 무시한다.
 * - 값이 비어 있으면 기존 입력값을 그대로 둔다 (숨은 기본값을 넣지 않는다).
 * - 금액은 대입이다. 같은 비용을 목표와 엔진 양쪽에서 두 번 차감하지 않는다.
 */
export function applyGoalsToInput(input: PersonaInput, goals: FinancialGoal[]): PersonaInput {
  let next = input;
  const set = <K extends keyof PersonaInput>(key: K, value: PersonaInput[K]) => {
    if (next[key] !== value) next = { ...next, [key]: value };
  };

  const marriage = findGoal(goals, 'marriage');
  if (marriage?.selected && marriage.type === 'marriage') {
    const 합계 = marriageTotal(marriage.details);
    const 금액 = 합계 ?? marriage.targetAmount;
    if (금액 !== null && 금액 !== undefined && Number.isFinite(금액)) set('결혼비용', 금액);
  }

  const housing = findGoal(goals, 'housing');
  // 매매 목표 금액만 주택 전체 가격이다. 전세·월세 금액은 희망 매매가를 바꾸지 않는다.
  if (
    housing?.selected
    && housing.type === 'housing'
    && (housing.details.거래유형 ?? '매매') === '매매'
    && housing.targetAmount !== null
    && Number.isFinite(housing.targetAmount)
  ) {
    set('희망매매가', housing.targetAmount);
  }

  const childcare = findGoal(goals, 'childcare');
  if (childcare?.selected && childcare.type === 'childcare') {
    const { 자녀수, 출산예정연도, 월양육비직접설정, 월양육비 } = childcare.details;
    /*
     * 월 양육비 우선순위: **자녀별 입력 > 재무목표의 직접 설정 > 연령별 표.**
     *
     * `input.자녀월양육비` 는 가구 모델의 자녀별 값이 투영된 결과다. 그 값이 이미
     * 있으면 목표 설정값으로 덮지 않는다 — 두 입력칸이 서로를 덮어쓰면 어느 값이
     * 쓰였는지 화면에서 알 수 없다.
     */
    if (next.자녀월양육비 === null && 월양육비직접설정 && 월양육비 !== null && Number.isFinite(월양육비)) {
      set('자녀월양육비', 월양육비);
    }
    if (자녀수 !== null && Number.isInteger(자녀수)) set('자녀수', 자녀수);
    const [첫째, 둘째] = 출산예정연도;
    if (첫째 !== null && 첫째 !== undefined && Number.isFinite(첫째)) set('첫째출생연도', 첫째);
    if (둘째 !== null && 둘째 !== undefined && Number.isFinite(둘째)) set('둘째출생연도', 둘째);
  } else if (childcare && !childcare.selected) {
    // 자녀 목표를 선택하지 않았다 — 숨은 자녀 기본값이 현금흐름에 들어가지 않게 0명으로 둔다.
    set('자녀수', 0);
  }

  return next;
}

/** 목표금액을 결혼 목표 합계로 다시 맞춘다 — 상세 입력 후 호출한다. */
export function syncMarriageAmount(goal: FinancialGoal): FinancialGoal {
  if (goal.type !== 'marriage') return goal;
  const 합계 = marriageTotal(goal.details);
  if (합계 === null) return goal;
  return { ...goal, targetAmount: 합계 };
}

/** 결혼서비스 참고값을 넣을 수 있는 상태인지 — 이미 입력한 값은 덮어쓰지 않는다. */
export function canApplyMarriageAverage(goal: FinancialGoal): boolean {
  return goal.type === 'marriage' && goal.details.결혼서비스비용 === null;
}

/**
 * 「평균값 적용」 — 비어 있는 결혼서비스비용에만 참고값을 넣는다.
 * 사용자가 이미 적은 값이 있으면 아무것도 바꾸지 않는다.
 */
export function applyMarriageAverage(goal: FinancialGoal): FinancialGoal {
  if (!canApplyMarriageAverage(goal) || goal.type !== 'marriage') return goal;
  const next: FinancialGoal = {
    ...goal,
    details: { ...goal.details, 결혼서비스비용: 결혼서비스참고값.금액 },
    source: marriageSource(),
  };
  return syncMarriageAmount(next);
}

export function canApplyChildcareAverage(goal: FinancialGoal): boolean {
  return goal.type === 'childcare' && goal.details.월양육비 === null;
}

/**
 * 「평균값 적용」 — 비어 있는 월 양육비에만 참고값을 넣는다.
 * 이 값이 실제 계산에 쓰이는 것은 `월양육비직접설정` 을 켤 때뿐이다.
 */
export function applyChildcareAverage(goal: FinancialGoal): FinancialGoal {
  if (!canApplyChildcareAverage(goal) || goal.type !== 'childcare') return goal;
  return {
    ...goal,
    details: { ...goal.details, 월양육비: 영유아월양육비참고값.금액 },
    source: childcareSource(),
  };
}

/** 자녀 수를 바꿀 때 출산예정연도 배열 길이를 맞춘다. */
export function resizeBirthYears(details: ChildcareDetails, 자녀수: number | null): ChildcareDetails {
  if (자녀수 === null) return { ...details, 자녀수: null, 출산예정연도: [] };
  const years = Array.from({ length: 자녀수 }, (_, i) => details.출산예정연도[i] ?? null);
  return { ...details, 자녀수, 출산예정연도: years };
}

/** 기타 목표를 하나 추가한다. 기존 기타 목표의 개수로 id 를 만들어 충돌을 막는다. */
export function addCustomGoal(goals: FinancialGoal[]): FinancialGoal[] {
  const used = new Set(goals.map(g => g.id));
  let seq = goals.filter(g => g.type === 'custom').length + 1;
  while (used.has(goalId('custom', seq))) seq += 1;
  return [...goals, newGoal('custom', { selected: true }, seq)];
}

export function removeGoal(goals: FinancialGoal[], id: string): FinancialGoal[] {
  return goals.filter(g => g.id !== id || g.type !== 'custom');
}

export function updateGoal(goals: FinancialGoal[], id: string, update: (goal: FinancialGoal) => FinancialGoal): FinancialGoal[] {
  return goals.map(g => (g.id === id ? update(g) : g));
}

// ---------------------------------------------------------------------------
// 검증
// ---------------------------------------------------------------------------

const priorities: GoalPriority[] = ['high', 'medium', 'low'];
const statuses: GoalStatus[] = ['draft', 'confirmed'];
const sourceKinds: GoalAmountSource['kind'][] = ['official-average', 'market-lookup', 'manual'];
const goalTypes: FinancialGoalType[] = [...goalCatalog.map(g => g.type), 'custom'];

function isAmount(v: unknown): v is number | null {
  return v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100_000_000_000);
}

/** 저장된 목표 하나가 쓸 수 있는 모양인지 */
export function isGoal(value: unknown): value is FinancialGoal {
  if (!value || typeof value !== 'object') return false;
  const g = value as FinancialGoal;
  if (typeof g.id !== 'string' || !g.id) return false;
  if (!goalTypes.includes(g.type)) return false;
  if (typeof g.selected !== 'boolean' || typeof g.title !== 'string' || typeof g.notes !== 'string') return false;
  if (g.targetDate !== null && typeof g.targetDate !== 'string') return false;
  if (!isAmount(g.targetAmount)) return false;
  if (!priorities.includes(g.priority) || !statuses.includes(g.status)) return false;
  if (!g.source || typeof g.source !== 'object' || !sourceKinds.includes(g.source.kind) || typeof g.source.label !== 'string') return false;
  if (!g.details || typeof g.details !== 'object') return false;
  if (g.type === 'childcare') {
    const d = g.details as ChildcareDetails;
    if (!Array.isArray(d.출산예정연도) || typeof d.월양육비직접설정 !== 'boolean') return false;
    if (!isAmount(d.월양육비) || !(d.자녀수 === null || (Number.isInteger(d.자녀수) && d.자녀수 >= 0 && d.자녀수 <= 2))) return false;
  }
  return true;
}

export function validateGoals(goals: unknown): string | null {
  if (!Array.isArray(goals)) return '재무목표 자료를 읽을 수 없습니다.';
  if (!goals.every(isGoal)) return '재무목표 자료를 읽을 수 없습니다.';
  const ids = goals.map(g => (g as FinancialGoal).id);
  if (new Set(ids).size !== ids.length) return '재무목표가 중복되었습니다.';
  return null;
}

/** 저장 가능 여부 — 최소 1개 선택 */
export function validateGoalSelection(goals: FinancialGoal[]): string | null {
  if (selectedGoals(goals).length === 0) return '재무목표를 최소 1개 선택해 주세요.';
  for (const goal of selectedGoals(goals)) {
    if (goal.type === 'custom' && !goal.title.trim()) return '기타 목표의 이름을 입력해 주세요.';
  }
  return null;
}

/**
 * 선택한 내 집 마련 목표의 지역 문자열. 없으면 null.
 *
 * 토허제 판정이 지역을 알아야 해서 한 곳에서 꺼낸다 — 화면마다 goals 를 뒤지지 않게.
 */
export function 주택지역(goals: FinancialGoal[]): string | null {
  const 주택 = goals.find((g): g is FinancialGoal & { type: 'housing' } => g.type === 'housing');
  const 지역 = 주택?.details.지역?.trim();
  return 지역 ? 지역 : null;
}
