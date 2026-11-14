/**
 * 고객 개요 문구 (로드맵 A3).
 *
 * 지금까지 1단계 프로필은 「결혼을 준비하는 맞벌이 커플 · 남편 32세 직장인 · 아내 31세
 * 교사」처럼 **예시 고객을 전제한 문장**이었다. 이제 저장된 가구·나이·직업·목표에서
 * 조립한다 — 솔로 고객에게 배우자·결혼예정·교사 문구가 나오지 않는다.
 *
 * 입력이 없으면 「입력 필요」로 적는다. 빈칸을 예시 값으로 채우지 않는다 (D6).
 */

import { employmentTypeLabel, maritalStatusLabel, 만나이계산, 배우자, 본인, 솔로인가, type HouseholdPlanInput, type Member } from './types';
import { goalLabel, selectedGoals, type FinancialGoal } from '../goals';

export type 프로필 = {
  /** 「1인 가구 · 미혼」 처럼 가구 한 줄 */
  가구줄: string;
  /** 구성원별 한 줄 */
  구성원줄: string[];
  /** 「결혼 · 내 집 마련 · 노후 준비」 */
  목표줄: string;
  /** 상세 항목 — 화면의 key/value 목록 */
  항목: { 라벨: string; 값: string }[];
};

function 나이표시(m: Member, asOfDate: string): string {
  const 나이 = 만나이계산(m, asOfDate);
  return 나이 === null ? '나이 입력 필요' : `${나이}세`;
}

function 직업표시(m: Member): string {
  const 직업 = m.직업명.trim();
  if (직업) return 직업;
  // 직업명을 안 적었으면 고용 유형으로 대신한다. 「교원 상세」는 추정 모드 이름이므로
  // 그대로 쓰지 않고 「교원」으로 줄인다.
  if (m.고용유형 === '교원상세') return '교원';
  if (m.고용유형 === '무소득') return '무소득';
  if (m.고용유형 === '은퇴') return '은퇴';
  return employmentTypeLabel[m.고용유형];
}

function 구성원줄만들기(m: Member, asOfDate: string): string {
  return `${m.표시명} ${나이표시(m, asOfDate)} · ${직업표시(m)}`;
}

export function 프로필만들기(h: HouseholdPlanInput, goals: FinancialGoal[]): 프로필 {
  const me = 본인(h);
  const sp = 배우자(h);
  const 솔로 = 솔로인가(h);

  const 가구줄 = `${솔로 ? '1인 가구' : `${h.members.length}인 가구`} · ${maritalStatusLabel[h.maritalStatus]}`;
  const 구성원줄 = h.members.map(m => 구성원줄만들기(m, h.asOfDate));

  const 선택 = selectedGoals(goals);
  const 목표줄 = 선택.length === 0 ? '선택한 재무목표 없음' : 선택.map(goalLabel).join(' · ');

  const 항목: { 라벨: string; 값: string }[] = [];
  항목.push({ 라벨: '가구 구성', 값: 가구줄 });
  if (me) 항목.push({ 라벨: '본인', 값: 구성원줄만들기(me, h.asOfDate) });
  // 솔로 고객에게 배우자 칸을 만들지 않는다.
  if (sp) 항목.push({ 라벨: '배우자', 값: 구성원줄만들기(sp, h.asOfDate) });

  const 자녀 = h.children.filter(c => c.birthYear !== null);
  if (h.children.length > 0) {
    항목.push({
      라벨: '자녀',
      값: 자녀.length === 0
        ? '출생 연도 입력 필요'
        : 자녀.map(c => `${c.표시명} ${c.구분 === '기존' ? `${c.birthYear}년생` : `${c.birthYear}년 예정`}`).join(' · '),
    });
  }

  // 결혼 예정 가구만 결혼 문구를 보여 준다.
  if (h.maritalStatus === 'engaged' && h.marriage) {
    const 시점 = h.marriage.예정연도 === null ? '시점 입력 필요' : `${h.marriage.예정연도}년${h.marriage.예정월 ? ` ${h.marriage.예정월}월` : ''}`;
    항목.push({ 라벨: '결혼 예정', 값: 시점 });
  }

  항목.push({ 라벨: '선택한 재무목표', 값: 목표줄 });
  항목.push({ 라벨: '설계 시작 연도', 값: `${h.설계시작연도}년` });
  항목.push({ 라벨: '적용 기준일', 값: `${h.asOfDate} (정책 프로필 ${h.policyProfileId})` });

  return { 가구줄, 구성원줄, 목표줄, 항목 };
}

/**
 * 한 줄 소개. 화면 제목 아래에 쓴다.
 * 예) 「1인 가구 · 45세 프리랜서 디자이너」 / 「2인 가구 · 결혼 예정」
 */
export function 한줄소개(h: HouseholdPlanInput): string {
  const me = 본인(h);
  if (!me) return '구성원 입력 필요';
  if (솔로인가(h)) return `1인 가구 · ${나이표시(me, h.asOfDate)} ${직업표시(me)}`;
  const sp = 배우자(h);
  const 뒤 = sp ? ` · ${나이표시(sp, h.asOfDate)} ${직업표시(sp)}` : '';
  return `${h.members.length}인 가구 · ${나이표시(me, h.asOfDate)} ${직업표시(me)}${뒤}`;
}
