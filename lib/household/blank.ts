/**
 * 빈 가구 모델과 빈 줄 만들기.
 *
 * 신규 등록은 **빈칸에서 시작한다**. 예시 고객의 생활비·연금·대출 조건을 기본값으로
 * 넣지 않는다 (팀 결정 D6: 고객 사실을 만들어 넣지 않는다).
 */

import { 기본프로필ID, teamProfile2026_1 } from './policy';
import type {
  Asset,
  AssetKind,
  Child,
  ExpenseEntry,
  HouseholdPlanInput,
  HouseholdType,
  IncomeEntry,
  Liability,
  MaritalStatus,
  Member,
  PensionEntry,
} from './types';

let seq = 0;
/** 화면에서만 쓰는 식별자. 저장 자료의 id 와 충돌하지 않게 접두사를 붙인다. */
function 새id(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}${seq.toString(36)}`;
}

export function 빈소득(label = '급여'): IncomeEntry {
  return {
    id: 새id('inc'),
    kind: '근로',
    label,
    net: null,
    gross: null,
    period: '월',
    상여포함: false,
    시작연도: null,
    종료연도: null,
    비례추정: false,
  };
}

export function 빈연금(kind: PensionEntry['kind'] = '국민연금'): PensionEntry {
  return { id: 새id('pen'), kind, label: kind, 월수령액: null, 개시나이: null, 확인방법: '미확인' };
}

export function 빈구성원(관계: Member['관계']): Member {
  return {
    memberId: 새id('m'),
    표시명: 관계 === '본인' ? '본인' : '배우자',
    관계,
    birthDate: null,
    만나이: null,
    직업명: '',
    고용유형: '정규직',
    incomes: [빈소득()],
    결혼전월생활비: null,
    은퇴나이: null,
    pensions: [빈연금()],
    교원상세: null,
    임금곡선: null,
  };
}

export function 빈자녀(순번: number): Child {
  return {
    childId: 새id('c'),
    표시명: ['첫째', '둘째', '셋째', '넷째'][순번] ?? `${순번 + 1}째`,
    구분: '계획',
    birthYear: null,
    birthMonth: null,
    비용적용시작나이: 0,
    // 기본 18세 = 독립 전까지. 만 7세 이후 금액은 6세 금액을 유지한 「가정」이다.
    비용적용종료나이: 18,
    월양육비: null,
  };
}

export function 빈자산(kind: AssetKind = '예금'): Asset {
  return {
    assetId: 새id('a'),
    label: '',
    kind,
    balance: null,
    ownerId: null,
    지분: 1,
    // 청약저축·공제회는 유지 대상이라 주거 투입에서 빼 둔다.
    주거투입가능: kind !== '청약저축' && kind !== '공제회' && kind !== '퇴직연금' && kind !== '연금저축' && kind !== '부동산',
    금융자산: kind !== '부동산',
  };
}

export function 빈부채(): Liability {
  return {
    liabilityId: 새id('l'),
    label: '',
    kind: '기타',
    balance: null,
    월납입액: null,
    이자율: null,
    종료연도: null,
    ownerId: null,
  };
}

export function 빈지출(비목 = ''): ExpenseEntry {
  return { id: 새id('e'), 비목, 세부: '', 월금액: null, 성격: '변동' };
}

/** 새 고객의 빈 가구 모델. */
export function 빈가구(옵션: { householdType?: HouseholdType; maritalStatus?: MaritalStatus; 올해?: number } = {}): HouseholdPlanInput {
  const householdType = 옵션.householdType ?? 'couple';
  const 올해 = 옵션.올해 ?? new Date().getFullYear();
  const maritalStatus = 옵션.maritalStatus ?? (householdType === 'single' ? 'single' : 'engaged');
  const members = householdType === 'couple' ? [빈구성원('본인'), 빈구성원('배우자')] : [빈구성원('본인')];
  return {
    schemaVersion: 4,
    householdType,
    maritalStatus,
    members,
    children: [],
    assets: [],
    liabilities: [],
    householdExpenses: [],
    월생활비직접: null,
    housing: { 희망매매가: null, 반전세보증금: null, 전세보증금: null, 월세: null, 시도: '', 시군구: '', 단지: '', 전용면적: null },
    marriage: maritalStatus === 'engaged' ? { 예정연도: null, 예정월: null, 비용: null, 축의금: null, 양가증여: null } : null,
    비상자금유보: null,
    설계시작연도: 올해 + 1,
    policyProfileId: 기본프로필ID,
    asOfDate: teamProfile2026_1.asOfDate,
    priceReferenceYear: teamProfile2026_1.priceReferenceYear,
    sourceVersions: { ...teamProfile2026_1.sourceVersions },
  };
}

/**
 * 가구 구성을 바꾼다.
 *
 * 부부 → 솔로로 바꿀 때 **배우자와 연결 자산을 조용히 삭제하지 않는다**.
 * 지울 대상을 돌려주고, 화면이 확인을 받은 뒤 `솔로로바꾸기` 를 부른다 (로드맵 6쪽).
 */
export function 솔로전환영향(h: HouseholdPlanInput): { 배우자: Member | null; 자산: Asset[]; 부채: Liability[] } {
  const sp = h.members.find(m => m.관계 === '배우자') ?? null;
  if (!sp) return { 배우자: null, 자산: [], 부채: [] };
  return {
    배우자: sp,
    자산: h.assets.filter(a => a.ownerId === sp.memberId),
    부채: h.liabilities.filter(l => l.ownerId === sp.memberId),
  };
}

/** 확인을 받은 뒤 실제로 솔로 가구로 바꾼다. 연결 자산은 공동 보유로 남긴다. */
export function 솔로로바꾸기(h: HouseholdPlanInput, 옵션: { 연결자산: '남김' | '삭제' }): HouseholdPlanInput {
  const 영향 = 솔로전환영향(h);
  const sp = 영향.배우자;
  if (!sp) return { ...h, householdType: 'single' };
  const 삭제 = 옵션.연결자산 === '삭제';
  return {
    ...h,
    householdType: 'single',
    maritalStatus: h.maritalStatus === 'engaged' || h.maritalStatus === 'married' ? 'single' : h.maritalStatus,
    members: h.members.filter(m => m.memberId !== sp.memberId),
    assets: 삭제
      ? h.assets.filter(a => a.ownerId !== sp.memberId)
      : h.assets.map(a => (a.ownerId === sp.memberId ? { ...a, ownerId: null, label: `${a.label || a.kind} (이전 배우자 명의)` } : a)),
    liabilities: 삭제
      ? h.liabilities.filter(l => l.ownerId !== sp.memberId)
      : h.liabilities.map(l => (l.ownerId === sp.memberId ? { ...l, ownerId: null } : l)),
    marriage: null,
  };
}

/** 솔로 → 부부: 배우자 칸을 새로 만든다. */
export function 부부로바꾸기(h: HouseholdPlanInput): HouseholdPlanInput {
  if (h.members.some(m => m.관계 === '배우자')) return { ...h, householdType: 'couple' };
  return { ...h, householdType: 'couple', members: [...h.members, 빈구성원('배우자')] };
}
