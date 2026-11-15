/**
 * 가구 재무설계 입력 모델 (로드맵 6쪽).
 *
 * 지금까지의 `PersonaInput` 은 **남편(직장인) + 아내(교원) 예비부부** 한 가구를
 * 전제로 한 평평한 입력이었다. 이 파일은 그 자리를 대신하는 고객 모델이다 —
 * 1~2인 구성원 목록을 중심으로 두고, 솔로 가구에 0원짜리 가짜 배우자를 만들지 않는다.
 *
 * 저장은 이 모델이 기준이고(`ClientRecord.household`), 계산 엔진이 받는
 * `PersonaInput` 은 `lib/household/project.ts` 가 **한 방향으로** 투영해서 만든다.
 * 두 모양이 어긋나지 않도록 저장·마이그레이션은 항상 투영 결과를 함께 기록한다.
 *
 * 규칙
 * - 빈칸은 `null` 이다. `0`(무소득·무자산)과 다르고, 숫자 변환 실패는 오류다.
 * - 금액은 **정수 원**으로 저장한다. 화면의 만원 입력은 `lib/money.ts` 가 환산한다.
 * - 공동 자산은 자산 ID 기준 한 번만 등록한다. 소유자·지분으로 나눠 표시만 한다.
 * - 실명·주민번호·계좌번호는 넣지 않는다. 표시명은 가명이다.
 */

export type HouseholdType = 'single' | 'couple';

/** 가구 구성과 혼인 상태를 분리한다 — 「부부」와 「기혼」은 같은 뜻이 아니다. */
export type MaritalStatus = 'single' | 'engaged' | 'married' | 'separated' | 'widowed';

export const householdTypeLabel: Record<HouseholdType, string> = {
  single: '1인 가구',
  couple: '2인 가구 (부부·예비부부)',
};

export const maritalStatusLabel: Record<MaritalStatus, string> = {
  single: '미혼',
  engaged: '결혼 예정',
  married: '기혼',
  separated: '이혼·별거',
  widowed: '사별',
};

/**
 * 고용 유형. 세금·수당·연금 자격을 **이 값으로 추정하지 않는다** —
 * `교원상세` 를 직접 고른 경우에만 호봉·수당표를 쓴다(로드맵 E8).
 */
export type EmploymentType =
  | '정규직'
  | '계약직'
  | '공무원'
  | '교원상세'
  | '자영업'
  | '프리랜서'
  | '무소득'
  | '휴직'
  | '은퇴';

export const employmentTypeLabel: Record<EmploymentType, string> = {
  정규직: '정규직 근로자',
  계약직: '계약직·기간제 근로자',
  공무원: '공무원 (상세 추정 없음)',
  교원상세: '교원 상세 추정 (호봉·수당표 사용)',
  자영업: '자영업·사업소득',
  프리랜서: '프리랜서·기타소득',
  무소득: '무소득',
  휴직: '휴직 중',
  은퇴: '은퇴',
};

export type IncomeKind = '근로' | '사업' | '프리랜서' | '연금' | '기타';
export type Period = '월' | '연';

/**
 * 소득 한 줄. 기본은 **월 실수령액**이고 세전은 따로 받는다 —
 * 세전은 연봉·대출 한도·DSR 에만 쓴다(로드맵 7쪽).
 */
export type IncomeEntry = {
  id: string;
  kind: IncomeKind;
  label: string;
  /** 실수령(세후). null = 미입력, 0 = 무소득 */
  net: number | null;
  /** 세전. null = 미입력 */
  gross: number | null;
  period: Period;
  상여포함: boolean;
  시작연도: number | null;
  종료연도: number | null;
  /** 세후를 세전 비율로 근사했는지 — 화면에 「비례 추정」으로 표시한다 */
  비례추정: boolean;
};

export type PensionKind = '국민연금' | '공무원연금' | '사학연금' | '군인연금' | '퇴직연금' | '연금저축' | 'IRP' | '기타';

/** 연금 한 줄. 금액이 없으면 「연금 미확인」 조건부 결과로 처리한다(D3). */
export type PensionEntry = {
  id: string;
  kind: PensionKind;
  label: string;
  /** 개시 시점의 월 실수령 예상액. null = 미확인 */
  월수령액: number | null;
  개시나이: number | null;
  확인방법: '공단조회' | '추정' | '미확인';
};

/** 교원 상세 추정 모드에서만 쓰는 값 — 다른 고용유형에서는 null 이다. */
export type TeacherDetail = {
  호봉: number | null;
  임용연도: number | null;
  담임여부: boolean;
  /** 담임수당 월액. null 이면 규정 기본값을 쓴다. */
  담임수당: number | null;
};

/** 통계 임금곡선(KOSIS) 모드 — 규모·학력·성별로 나이별 곡선을 쓴다. */
export type WageCurveDetail = {
  회사규모: string;
  학력: string;
  성별: string;
  /** 비우면 곡선의 장기 상승률을 쓴다 */
  상승률수동: number | null;
};

export type Member = {
  memberId: string;
  /** 가명. 실명을 넣지 않는다. */
  표시명: string;
  관계: '본인' | '배우자';
  /** 'YYYY-MM' 또는 'YYYY-MM-DD'. 없으면 `만나이` 를 쓴다. */
  birthDate: string | null;
  /** 기준일(asOfDate) 의 만 나이. birthDate 가 있으면 그쪽이 우선이다. */
  만나이: number | null;
  직업명: string;
  고용유형: EmploymentType;
  incomes: IncomeEntry[];
  /** 결혼 전 월 생활비 — 결혼 예정 가구의 저축 계산에 쓴다 */
  결혼전월생활비: number | null;
  은퇴나이: number | null;
  pensions: PensionEntry[];
  교원상세: TeacherDetail | null;
  임금곡선: WageCurveDetail | null;
};

export type Child = {
  childId: string;
  표시명: string;
  구분: '기존' | '계획';
  birthYear: number | null;
  birthMonth: number | null;
  /** 양육비를 반영하기 시작하는 만 나이 */
  비용적용시작나이: number;
  /** 양육비를 반영하는 마지막 만 나이. 넘으면 비용이 끝난다. */
  비용적용종료나이: number;
  /** 직접 입력한 월 양육비. null 이면 연령별 표를 쓴다. */
  월양육비: number | null;
};

export type AssetKind = '예금' | '투자' | '청약저축' | '공제회' | '퇴직연금' | '연금저축' | '부동산' | '기타';

export const assetKindLabel: Record<AssetKind, string> = {
  예금: '예금·적금',
  투자: '투자자산 (주식·펀드·ETF)',
  청약저축: '주택청약저축',
  공제회: '교직원공제회·공제조합',
  퇴직연금: '퇴직연금 (DB·DC·IRP)',
  연금저축: '연금저축',
  부동산: '부동산',
  기타: '기타 자산',
};

export type Asset = {
  assetId: string;
  label: string;
  kind: AssetKind;
  /** 현재 평가액. null = 미입력 */
  balance: number | null;
  /** 소유 구성원 memberId. null 이면 공동 보유 */
  ownerId: string | null;
  /** 공동 보유 지분 0~1. 합산은 자산 ID 기준 한 번만 한다. */
  지분: number;
  /** 주거 보증금·계약금으로 투입할 수 있는지 (청약·공제회는 유지) */
  주거투입가능: boolean;
  /** 금융자산 합계에 넣을지 (부동산은 제외) */
  금융자산: boolean;
};

export type LiabilityKind = '주담대' | '전세대출' | '신용대출' | '학자금' | '카드' | '기타';

export type Liability = {
  liabilityId: string;
  label: string;
  kind: LiabilityKind;
  /** 남은 원금. 월 납입액과 **다른 값**이다. */
  balance: number | null;
  월납입액: number | null;
  이자율: number | null;
  종료연도: number | null;
  ownerId: string | null;
};

export type ExpenseNature = '고정' | '변동' | '비정기';

export type ExpenseEntry = {
  id: string;
  비목: string;
  세부: string;
  월금액: number | null;
  성격: ExpenseNature;
};

/** 주거 설계 조건. 내 집 마련 목표와 연결되지만 현금흐름 가정은 여기 둔다. */
export type HousingPlan = {
  희망매매가: number | null;
  반전세보증금: number | null;
  /**
   * 전세보증금 — **고객이 확인한 임대 조건**을 직접 넣는 칸 (지시서 8절).
   *
   * 비우면 매매가 × 평균 전세가율로 **추정**한다. 추정치는 그 아파트의 실제 전세
   * 실거래가가 아니므로 화면에 「가정 기반 추정」으로 표시한다.
   */
  전세보증금: number | null;
  /**
   * 월세 — 확인한 임대 조건을 직접 넣는 칸. 비우면 (전세가 − 보증금)에
   * 전월세전환율을 적용해 **추정**한다.
   */
  월세: number | null;
  /** 시·도 (제출용 출력은 시·도/시·군·구까지만 쓴다 — D7) */
  시도: string;
  시군구: string;
  /** 내부 조회용. 제출용 출력에는 쓰지 않는다. */
  단지: string;
  전용면적: number | null;
};

/** 결혼 계획. `maritalStatus` 가 engaged 가 아니면 null. */
export type MarriagePlan = {
  예정연도: number | null;
  예정월: number | null;
  비용: number | null;
  축의금: number | null;
  양가증여: number | null;
};

export type HouseholdPlanInput = {
  /** 이 모델의 버전. 저장 자료의 `schemaVersion` 과 같이 간다. */
  schemaVersion: number;
  householdType: HouseholdType;
  maritalStatus: MaritalStatus;
  /** 1~2명. 솔로는 1명이고 배우자 칸을 만들지 않는다. */
  members: Member[];
  children: Child[];
  assets: Asset[];
  liabilities: Liability[];
  householdExpenses: ExpenseEntry[];
  /** 직접 입력한 가구 월 생활비. null 이면 `householdExpenses` 합계를 쓴다. */
  월생활비직접: number | null;
  housing: HousingPlan;
  marriage: MarriagePlan | null;
  /**
   * 주거 보증금에 넣지 않고 남기는 비상자금. 결혼 계획과 별개다 —
   * 결혼하지 않는 가구에도 비상자금은 있다.
   */
  비상자금유보: number | null;
  /** 설계 시작 연도 (현금흐름 10년의 첫해) */
  설계시작연도: number;
  /**
   * 가구 모델이 표현하지 못하는 엔진 입력 칸의 **사용자 값**.
   *
   * 예: `남편비과세`·`남편회사규모`처럼 구성원·자산·목표 어디에도 자리가 없는 칸.
   * 이 자리가 없으면 가구 → 엔진 투영이 그런 값을 기본값으로 되돌려 **사용자가 고친
   * 값을 잃는다.** 투영을 무손실로 만들어 「엔진 입력은 가구 모델에서 파생된다」는
   * 규칙을 실제로 지킬 수 있게 한다.
   *
   * 정책 프로필이 잠그는 칸은 여기 있어도 프로필이 이긴다.
   */
  엔진보정?: Record<string, unknown>;
  // --- 기준·출처 ---
  policyProfileId: string;
  /** 정책 프로필의 기준일. 고객 updatedAt 과 연결하지 않는다. */
  asOfDate: string;
  priceReferenceYear: number;
  sourceVersions: Record<string, string>;
};

// ---------------------------------------------------------------------------
// 작은 도움 함수
// ---------------------------------------------------------------------------

export function 구성원수(h: Pick<HouseholdPlanInput, 'members'>): number {
  return h.members.length;
}

export function 본인(h: Pick<HouseholdPlanInput, 'members'>): Member | undefined {
  return h.members.find(m => m.관계 === '본인') ?? h.members[0];
}

export function 배우자(h: Pick<HouseholdPlanInput, 'members'>): Member | undefined {
  return h.members.find(m => m.관계 === '배우자');
}

export function 솔로인가(h: Pick<HouseholdPlanInput, 'householdType' | 'members'>): boolean {
  return h.householdType === 'single' || h.members.length < 2;
}

/**
 * 기준일의 만 나이. `birthDate` 가 있으면 그것으로 계산하고, 없으면 입력한 만 나이를 쓴다.
 * 두 값이 모두 없으면 null — 「입력 필요」로 처리한다.
 */
export function 만나이계산(m: Pick<Member, 'birthDate' | '만나이'>, asOfDate: string): number | null {
  if (m.birthDate) {
    const [by, bm = '1', bd = '1'] = m.birthDate.split('-');
    const [ay, am = '1', ad = '1'] = asOfDate.split('-');
    const year = Number(ay) - Number(by);
    if (!Number.isFinite(year)) return m.만나이;
    const 생일지남 = Number(am) > Number(bm) || (Number(am) === Number(bm) && Number(ad) >= Number(bd));
    return 생일지남 ? year : year - 1;
  }
  return m.만나이;
}

/** 월액으로 환산한 소득 한 줄. 미입력(null)은 null 로 남긴다. */
export function 월액(값: number | null, period: Period): number | null {
  if (값 === null) return null;
  return period === '월' ? 값 : 값 / 12;
}

/** 연액으로 환산. */
export function 연액(값: number | null, period: Period): number | null {
  if (값 === null) return null;
  return period === '연' ? 값 : 값 * 12;
}

/** 해당 연도에 살아 있는 소득 줄인지 */
export function 소득유효(e: IncomeEntry, 연도: number): boolean {
  if (e.시작연도 !== null && 연도 < e.시작연도) return false;
  if (e.종료연도 !== null && 연도 > e.종료연도) return false;
  return true;
}

/** 구성원의 연 실수령 합계. 모든 줄이 미입력이면 null. */
export function 구성원연실수령(m: Member, 연도: number): number | null {
  const 줄 = m.incomes.filter(e => 소득유효(e, 연도));
  const 값 = 줄.map(e => 연액(e.net, e.period)).filter((v): v is number => v !== null);
  if (값.length === 0) return null;
  return 값.reduce((a, b) => a + b, 0);
}

/** 구성원의 연 세전 합계. 모든 줄이 미입력이면 null. */
export function 구성원연세전(m: Member, 연도: number): number | null {
  const 줄 = m.incomes.filter(e => 소득유효(e, 연도));
  const 값 = 줄.map(e => 연액(e.gross, e.period)).filter((v): v is number => v !== null);
  if (값.length === 0) return null;
  return 값.reduce((a, b) => a + b, 0);
}

/** 가구 월 생활비 — 직접 입력이 있으면 그 값, 없으면 비목 합계. 둘 다 없으면 null. */
export function 가구월생활비(h: Pick<HouseholdPlanInput, '월생활비직접' | 'householdExpenses'>): number | null {
  if (h.월생활비직접 !== null) return h.월생활비직접;
  const 값 = h.householdExpenses.map(e => e.월금액).filter((v): v is number => v !== null);
  if (값.length === 0) return null;
  return 값.reduce((a, b) => a + b, 0);
}

/** 총자산 = 현재 보유 자산 합계. 자산 ID 기준 한 번만 더한다. */
export function 총자산(h: Pick<HouseholdPlanInput, 'assets'>): number {
  const 본 = new Set<string>();
  let 합 = 0;
  for (const a of h.assets) {
    if (본.has(a.assetId)) continue;
    본.add(a.assetId);
    합 += a.balance ?? 0;
  }
  return 합;
}

/** 금융자산 합계 (부동산 제외) */
export function 금융자산합계(h: Pick<HouseholdPlanInput, 'assets'>): number {
  const 본 = new Set<string>();
  let 합 = 0;
  for (const a of h.assets) {
    if (본.has(a.assetId) || !a.금융자산) continue;
    본.add(a.assetId);
    합 += a.balance ?? 0;
  }
  return 합;
}

export function 부채합계(h: Pick<HouseholdPlanInput, 'liabilities'>): number {
  const 본 = new Set<string>();
  let 합 = 0;
  for (const l of h.liabilities) {
    if (본.has(l.liabilityId)) continue;
    본.add(l.liabilityId);
    합 += l.balance ?? 0;
  }
  return 합;
}

/** 순자산 = 총자산 − 부채 잔액 */
export function 순자산(h: Pick<HouseholdPlanInput, 'assets' | 'liabilities'>): number {
  return 총자산(h) - 부채합계(h);
}

/** 월 부채 상환액 합계 */
export function 월부채상환(h: Pick<HouseholdPlanInput, 'liabilities'>): number {
  const 본 = new Set<string>();
  let 합 = 0;
  for (const l of h.liabilities) {
    if (본.has(l.liabilityId)) continue;
    본.add(l.liabilityId);
    합 += l.월납입액 ?? 0;
  }
  return 합;
}

/** 주거 보증금으로 넣을 수 있는 자산 합계 */
export function 주거투입가능자산(h: Pick<HouseholdPlanInput, 'assets'>): number {
  const 본 = new Set<string>();
  let 합 = 0;
  for (const a of h.assets) {
    if (본.has(a.assetId) || !a.주거투입가능) continue;
    본.add(a.assetId);
    합 += a.balance ?? 0;
  }
  return 합;
}

/** 자산 종류별 합계 — 투영과 화면이 같은 규칙을 쓴다. */
export function 종류별자산(h: Pick<HouseholdPlanInput, 'assets'>, kind: AssetKind): number {
  const 본 = new Set<string>();
  let 합 = 0;
  for (const a of h.assets) {
    if (본.has(a.assetId) || a.kind !== kind) continue;
    본.add(a.assetId);
    합 += a.balance ?? 0;
  }
  return 합;
}
