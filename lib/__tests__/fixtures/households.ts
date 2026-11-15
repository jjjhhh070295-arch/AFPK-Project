/**
 * 검수용 가구 fixture T1~T8 (로드맵 14쪽).
 *
 * **테스트 전용이다.** 고객 목록에 넣지 않는다 (팀 결정 D6). 여기 수치는
 * 실제 고객 사실이 아니고, 엔진이 다양한 가구를 틀리지 않게 다루는지 보기 위한
 * 합성 입력이다.
 *
 * | 가구 | 확인할 핵심 결과 |
 * |---|---|
 * | T1 20세 솔로 근로자 | 배우자/교원/결혼 강제 문구 없음. 본인 소득·나이·목표만 |
 * | T2 45세 솔로 프리랜서 | 직접 입력 순소득으로 계산. 교직 수당·공무원연금 자동 생성 없음 |
 * | T3 32/30세 맞벌이 부부 | 합산 슬라이더와 각자 소득 합 일치. 공통 자산 중복 없음 |
 * | T4 45/43세 외벌이 부부 | 배우자 0 소득 유지. 가구 생활비와 각자 연금은 독립 |
 * | T5 기존 교원 예시 부부 | v3 데이터·목표·사용자 설정 보존 |
 * | T6 70세 은퇴 솔로 | 과거 은퇴연도 수용. 음수 적립기간/미래 급여/부부 생활비 오류 없음 |
 * | T7 61/56세 부부, 한 명 은퇴 | 근로 지속 구성원 소득 유지. 서로 다른 연금 시작과 공백 |
 * | T8 기존 자녀·부채, 주택 목표 없음 | 자녀 기간·월 납입 반영. 미선택 주거 추천 없음 |
 */

import { 빈가구, 빈구성원 } from '../../household/blank';
import { householdFromPersona } from '../../household/project';
import { defaultInput } from '../../data/persona';
import { defaultGoals, sampleGoals, type FinancialGoal } from '../../goals';
import type {
  Asset,
  Child,
  HouseholdPlanInput,
  IncomeEntry,
  Liability,
  Member,
  PensionEntry,
} from '../../household/types';

export type 검수가구 = {
  id: string;
  이름: string;
  household: HouseholdPlanInput;
  goals: FinancialGoal[];
  /** 14쪽 표의 확인 항목 */
  확인: string;
};

function 소득(patch: Partial<IncomeEntry> = {}): IncomeEntry {
  return {
    id: `inc-${Math.random().toString(36).slice(2, 8)}`,
    kind: '근로',
    label: '급여',
    net: null,
    gross: null,
    period: '월',
    상여포함: false,
    시작연도: null,
    종료연도: null,
    비례추정: false,
    ...patch,
  };
}

function 연금(patch: Partial<PensionEntry> = {}): PensionEntry {
  return {
    id: `pen-${Math.random().toString(36).slice(2, 8)}`,
    kind: '국민연금',
    label: '국민연금',
    월수령액: null,
    개시나이: 65,
    확인방법: '추정',
    ...patch,
  };
}

function 구성원(patch: Partial<Member>): Member {
  return { ...빈구성원(patch.관계 ?? '본인'), ...patch };
}

function 자산(patch: Partial<Asset>): Asset {
  return {
    assetId: `a-${Math.random().toString(36).slice(2, 8)}`,
    label: '예금',
    kind: '예금',
    balance: 0,
    ownerId: null,
    지분: 1,
    주거투입가능: true,
    금융자산: true,
    ...patch,
  };
}

function 부채(patch: Partial<Liability>): Liability {
  return {
    liabilityId: `l-${Math.random().toString(36).slice(2, 8)}`,
    label: '대출',
    kind: '기타',
    balance: null,
    월납입액: null,
    이자율: null,
    종료연도: null,
    ownerId: null,
    ...patch,
  };
}

function 자녀(patch: Partial<Child>): Child {
  return {
    childId: `c-${Math.random().toString(36).slice(2, 8)}`,
    표시명: '첫째',
    구분: '기존',
    birthYear: null,
    birthMonth: 3,
    비용적용시작나이: 0,
    비용적용종료나이: 18,
    월양육비: null,
    ...patch,
  };
}

/** 목표 몇 개만 고른다. */
function 목표고르기(types: FinancialGoal['type'][]): FinancialGoal[] {
  return defaultGoals().map(g => (types.includes(g.type) ? { ...g, selected: true } : g));
}

const 기본 = (옵션: Parameters<typeof 빈가구>[0] = {}) => 빈가구({ 올해: 2026, ...옵션 });

// ---------------------------------------------------------------------------
// T1 — 20세 솔로 근로자
// ---------------------------------------------------------------------------
export const T1: 검수가구 = {
  id: 'T1',
  이름: '20세 솔로 근로자',
  확인: '배우자/교원/결혼 강제 문구 없음. 본인 소득·나이·목표만 사용.',
  household: {
    ...기본({ householdType: 'single', maritalStatus: 'single' }),
    members: [
      구성원({
        memberId: 'm1',
        표시명: '본인',
        만나이: 20,
        직업명: '생산직 사원',
        고용유형: '정규직',
        은퇴나이: 60,
        incomes: [소득({ net: 2_100_000, gross: 2_400_000 })],
        pensions: [연금({ 월수령액: 700_000, 확인방법: '추정' })],
      }),
    ],
    assets: [자산({ label: '주거래 예금', balance: 8_000_000, ownerId: 'm1' })],
    월생활비직접: 1_300_000,
    housing: { 희망매매가: 300_000_000, 반전세보증금: 50_000_000, 전세보증금: null, 월세: null, 시도: '경기도', 시군구: '수원시 장안구', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  },
  goals: 목표고르기(['emergency', 'retirement']),
};

// ---------------------------------------------------------------------------
// T2 — 45세 솔로 프리랜서
// ---------------------------------------------------------------------------
export const T2: 검수가구 = {
  id: 'T2',
  이름: '45세 솔로 프리랜서',
  확인: '직접 입력 순소득으로 계산. 교직 수당·공무원연금 자동 생성 없음.',
  household: {
    ...기본({ householdType: 'single', maritalStatus: 'single' }),
    members: [
      구성원({
        memberId: 'm1',
        표시명: '본인',
        만나이: 45,
        직업명: '프리랜서 디자이너',
        고용유형: '프리랜서',
        은퇴나이: 65,
        incomes: [소득({ kind: '프리랜서', label: '프리랜서 수입', net: 3_200_000, gross: 3_800_000 })],
        pensions: [연금({ 월수령액: 900_000 })],
      }),
    ],
    assets: [
      자산({ label: '예금', balance: 40_000_000, ownerId: 'm1' }),
      자산({ label: '투자자산', kind: '투자', balance: 60_000_000, ownerId: 'm1' }),
    ],
    월생활비직접: 2_100_000,
    housing: { 희망매매가: 600_000_000, 반전세보증금: 200_000_000, 전세보증금: null, 월세: null, 시도: '서울특별시', 시군구: '마포구', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  },
  goals: 목표고르기(['housing', 'retirement']),
};

// ---------------------------------------------------------------------------
// T3 — 32/30세 맞벌이 부부
// ---------------------------------------------------------------------------
export const T3: 검수가구 = {
  id: 'T3',
  이름: '32/30세 맞벌이 부부',
  확인: '합산 슬라이더와 각자 소득 합 일치. 공통 자산 중복 없음.',
  household: {
    ...기본({ householdType: 'couple', maritalStatus: 'married' }),
    members: [
      구성원({
        memberId: 'm1',
        표시명: '본인',
        관계: '본인',
        만나이: 32,
        직업명: '개발자',
        고용유형: '정규직',
        은퇴나이: 60,
        incomes: [소득({ net: 4_000_000, gross: 5_000_000 })],
        pensions: [연금({ 월수령액: 1_200_000 })],
      }),
      구성원({
        memberId: 'm2',
        표시명: '배우자',
        관계: '배우자',
        만나이: 30,
        직업명: '마케터',
        고용유형: '정규직',
        은퇴나이: 60,
        incomes: [소득({ net: 3_000_000, gross: 3_600_000 })],
        pensions: [연금({ 월수령액: 1_000_000 })],
      }),
    ],
    // 공동 보유 자산 — 자산 ID 기준 한 번만 센다
    assets: [
      자산({ assetId: 'shared-1', label: '공동 예금', balance: 70_000_000, ownerId: null, 지분: 0.5 }),
      자산({ label: '본인 투자자산', kind: '투자', balance: 30_000_000, ownerId: 'm1' }),
    ],
    월생활비직접: 3_200_000,
    housing: { 희망매매가: 900_000_000, 반전세보증금: 300_000_000, 전세보증금: null, 월세: null, 시도: '서울특별시', 시군구: '성동구', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  },
  goals: 목표고르기(['housing', 'childcare', 'retirement']),
};

// ---------------------------------------------------------------------------
// T4 — 45/43세 외벌이 부부
// ---------------------------------------------------------------------------
export const T4: 검수가구 = {
  id: 'T4',
  이름: '45/43세 외벌이 부부',
  확인: '배우자 0 소득 유지. 가구 생활비와 각자 연금은 독립.',
  household: {
    ...기본({ householdType: 'couple', maritalStatus: 'married' }),
    members: [
      구성원({
        memberId: 'm1',
        표시명: '본인',
        관계: '본인',
        만나이: 45,
        직업명: '영업 관리자',
        고용유형: '정규직',
        은퇴나이: 60,
        incomes: [소득({ net: 5_200_000, gross: 6_500_000 })],
        pensions: [연금({ 월수령액: 1_500_000 })],
      }),
      구성원({
        memberId: 'm2',
        표시명: '배우자',
        관계: '배우자',
        만나이: 43,
        직업명: '전업',
        // 무소득을 **0 으로 명시**한다. 빈칸이 아니다.
        고용유형: '무소득',
        은퇴나이: 60,
        incomes: [소득({ label: '무소득', net: 0, gross: 0 })],
        pensions: [연금({ 월수령액: 350_000, 확인방법: '추정' })],
      }),
    ],
    assets: [자산({ label: '예금', balance: 120_000_000, ownerId: 'm1' })],
    월생활비직접: 3_800_000,
    children: [자녀({ 표시명: '첫째', birthYear: 2014 }), 자녀({ 표시명: '둘째', birthYear: 2017 })],
    housing: { 희망매매가: 700_000_000, 반전세보증금: 250_000_000, 전세보증금: null, 월세: null, 시도: '경기도', 시군구: '고양시 덕양구', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  },
  goals: 목표고르기(['education', 'retirement']),
};

// ---------------------------------------------------------------------------
// T5 — 기존 교원 예시 부부 (v3 데이터에서 올라온 고객)
// ---------------------------------------------------------------------------
export const T5: 검수가구 = {
  id: 'T5',
  이름: '기존 교원 예시 부부 (김OO)',
  확인: 'v3 데이터·목표·사용자 설정 보존. 의도한 계산 변경은 차이표로 설명.',
  household: householdFromPersona(defaultInput, { 예시고객: true }),
  goals: sampleGoals(defaultInput),
};

// ---------------------------------------------------------------------------
// T6 — 70세 은퇴 솔로
// ---------------------------------------------------------------------------
export const T6: 검수가구 = {
  id: 'T6',
  이름: '70세 은퇴 솔로',
  확인: '과거 은퇴연도 수용. 음수 적립기간/미래 급여/부부 생활비 오류 없음.',
  household: {
    ...기본({ householdType: 'single', maritalStatus: 'widowed' }),
    members: [
      구성원({
        memberId: 'm1',
        표시명: '본인',
        만나이: 70,
        직업명: '은퇴',
        고용유형: '은퇴',
        은퇴나이: 60,
        // 근로소득이 없다 — 빈 배열이 아니라 0 으로 명시한다.
        incomes: [소득({ label: '근로소득 없음', net: 0, gross: 0 })],
        pensions: [연금({ 월수령액: 1_100_000, 개시나이: 65, 확인방법: '공단조회' })],
      }),
    ],
    assets: [
      자산({ label: '예금', balance: 150_000_000, ownerId: 'm1' }),
      자산({ label: '거주 주택', kind: '부동산', balance: 350_000_000, ownerId: 'm1', 주거투입가능: false, 금융자산: false }),
    ],
    월생활비직접: 1_700_000,
    housing: { 희망매매가: null, 반전세보증금: null, 전세보증금: null, 월세: null, 시도: '부산광역시', 시군구: '해운대구', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  },
  goals: 목표고르기(['retirement']),
};

// ---------------------------------------------------------------------------
// T7 — 61/56세 부부, 한 명 은퇴
// ---------------------------------------------------------------------------
export const T7: 검수가구 = {
  id: 'T7',
  이름: '61/56세 부부, 한 명 은퇴',
  확인: '근로 지속 구성원 소득 유지. 서로 다른 연금 시작과 공백 반영.',
  household: {
    ...기본({ householdType: 'couple', maritalStatus: 'married' }),
    members: [
      구성원({
        memberId: 'm1',
        표시명: '본인',
        관계: '본인',
        만나이: 61,
        직업명: '퇴직 예정',
        고용유형: '정규직',
        은퇴나이: 62,
        incomes: [소득({ net: 3_500_000, gross: 4_300_000, 종료연도: 2027 })],
        pensions: [연금({ 월수령액: 1_600_000, 개시나이: 65, 확인방법: '공단조회' })],
      }),
      구성원({
        memberId: 'm2',
        표시명: '배우자',
        관계: '배우자',
        만나이: 56,
        직업명: '사무직',
        고용유형: '정규직',
        은퇴나이: 60,
        incomes: [소득({ net: 2_800_000, gross: 3_300_000 })],
        pensions: [연금({ 월수령액: 800_000, 개시나이: 65, 확인방법: '추정' })],
      }),
    ],
    assets: [자산({ assetId: 'shared-7', label: '공동 예금', balance: 220_000_000, ownerId: null, 지분: 0.5 })],
    월생활비직접: 3_000_000,
    housing: { 희망매매가: null, 반전세보증금: 200_000_000, 전세보증금: null, 월세: null, 시도: '대전광역시', 시군구: '유성구', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  },
  goals: 목표고르기(['retirement']),
};

// ---------------------------------------------------------------------------
// T8 — 기존 자녀·부채, 주택 목표 없음
// ---------------------------------------------------------------------------
export const T8: 검수가구 = {
  id: 'T8',
  이름: '기존 자녀·부채, 주택 목표 없음',
  확인: '자녀 기간·월 납입 반영. 미선택 주거 추천 없음. 현재 주거비는 유지.',
  household: {
    ...기본({ householdType: 'couple', maritalStatus: 'married' }),
    members: [
      구성원({
        memberId: 'm1',
        표시명: '본인',
        관계: '본인',
        만나이: 38,
        직업명: '간호사',
        고용유형: '정규직',
        은퇴나이: 60,
        incomes: [소득({ net: 3_900_000, gross: 4_800_000 })],
        pensions: [연금({ 월수령액: 1_100_000 })],
      }),
      구성원({
        memberId: 'm2',
        표시명: '배우자',
        관계: '배우자',
        만나이: 40,
        직업명: '자영업',
        고용유형: '자영업',
        은퇴나이: 65,
        incomes: [소득({ kind: '사업', label: '사업소득', net: 2_600_000, gross: 3_500_000 })],
        pensions: [연금({ 월수령액: 600_000 })],
      }),
    ],
    children: [
      // 비용 적용 기간이 이미 끝난 자녀 — 양육비가 더는 들어가지 않아야 한다
      자녀({ 표시명: '첫째', birthYear: 2004, 비용적용종료나이: 18 }),
      자녀({ 표시명: '둘째', birthYear: 2020, 비용적용종료나이: 18 }),
    ],
    liabilities: [
      부채({ label: '전세자금대출', kind: '전세대출', balance: 150_000_000, 월납입액: 540_000, 이자율: 0.0435 }),
      부채({ label: '학자금', kind: '학자금', balance: 12_000_000, 월납입액: 300_000, 이자율: 0.02, 종료연도: 2030 }),
    ],
    assets: [자산({ label: '예금', balance: 45_000_000, ownerId: null })],
    월생활비직접: 3_600_000,
    // 내 집 마련 목표를 고르지 않았다. 현재 주거비(전세대출)는 그대로 남는다.
    housing: { 희망매매가: null, 반전세보증금: 150_000_000, 전세보증금: null, 월세: null, 시도: '인천광역시', 시군구: '연수구', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  },
  goals: 목표고르기(['debt', 'education', 'retirement']),
};

export const 검수가구들: 검수가구[] = [T1, T2, T3, T4, T5, T6, T7, T8];
