/**
 * 독신 예시 고객 이도현.
 *
 * 김OO 부부(`LP-2026-0004`)와 다른 1인 가구다. 화면 문장이나 결과 숫자를
 * 컴포넌트에 넣지 않고, `HouseholdPlanInput` → `새고객만들기` 로만 만든다.
 * 제출 사례가 아니다. 저장소에 자동으로 넣지 않는다 — 목록의 버튼이나
 * `/demo` 의 메모리 전환이 이 함수를 부른다.
 */

import { defaultGoals, manualSource, type FinancialGoal } from '../goals';
import { 새고객만들기, type ClientRecord } from '../plan';
import { 빈가구 } from './blank';
import type { Asset, ExpenseEntry, HouseholdPlanInput, Liability, Member } from './types';

/** 김OO 부부(LP-2026-0004)와 겹치지 않는 고정 ID. */
export const 독신예시고객ID = 'LP-2026-0007';

const 기준시각 = '2026-10-28T00:00:00.000Z';
const 만 = (만원: number) => Math.round(만원 * 10_000);

function 목표고치기(goals: FinancialGoal[]): FinancialGoal[] {
  return goals.map(goal => {
    switch (goal.type) {
      case 'emergency':
        return {
          ...goal,
          selected: true,
          priority: 'high' as const,
          targetAmount: 만(1000),
          source: manualSource('예금 중 유보 목표'),
          notes: '예금 잔액 안에서 유보합니다. 비상자금을 자산에 한 번 더 더하지 않습니다.',
        };
      case 'debt':
        return {
          ...goal,
          selected: true,
          priority: 'high' as const,
          targetAmount: 만(800),
          source: manualSource('학자금대출 잔액'),
          notes: '잔액과 월 상환액만 확인했습니다. 이자율은 미입력입니다.',
        };
      case 'housing':
        return {
          ...goal,
          selected: true,
          priority: 'high' as const,
          status: 'draft' as const,
          targetDate: '2034',
          targetAmount: 만(45000),
          source: manualSource('가상 고객의 수동 입력 예산'),
          notes: '2034년 경기 고양시 내 집 마련 예산입니다. 시세 조회 결과가 아니고, 특정 아파트 실거래가가 아닙니다.',
          details: {
            지역: '경기도 고양시',
            단지: '',
            전용면적: null,
            거래유형: '매매' as const,
            조회스냅샷: null,
          },
        };
      case 'retirement':
        return {
          ...goal,
          selected: true,
          priority: 'medium' as const,
          targetDate: '2053',
          targetAmount: null,
          source: manualSource('은퇴 희망 나이 65세'),
          notes: '국민연금 예상 수령액은 확인 전입니다. 확정 금액으로 두지 않습니다.',
        };
      default:
        return { ...goal, selected: false };
    }
  });
}

function 가구(): HouseholdPlanInput {
  const base = 빈가구({ householdType: 'single', maritalStatus: 'single' });
  const 기준연도 = Number(base.asOfDate.slice(0, 4));
  const 본인: Member = {
    memberId: 'solo-self',
    표시명: '이도현',
    관계: '본인',
    // 정책 기준일 2026-10-28 에 만 38세.
    birthDate: '1988-01-15',
    만나이: 38,
    직업명: 'IT 서비스 기획자',
    고용유형: '정규직',
    incomes: [
      {
        id: 'solo-income',
        kind: '근로',
        label: '근로소득 (이 사례의 가정값)',
        gross: 만(7200),
        net: 만(480) * 12,
        period: '연',
        상여포함: true,
        시작연도: null,
        종료연도: null,
        비례추정: false,
      },
    ],
    결혼전월생활비: null,
    은퇴나이: 65,
    pensions: [
      {
        id: 'solo-np',
        kind: '국민연금',
        label: '국민연금',
        월수령액: null,
        개시나이: 65,
        확인방법: '미확인',
      },
    ],
    교원상세: null,
    임금곡선: null,
  };

  const 자산 = (
    id: string,
    label: string,
    kind: Asset['kind'],
    만원: number,
    주거투입가능: boolean,
    금융자산: boolean,
  ): Asset => ({
    assetId: id,
    label,
    kind,
    balance: 만(만원),
    ownerId: 본인.memberId,
    지분: 1,
    주거투입가능,
    금융자산,
  });

  const 지출: ExpenseEntry[] = [
    ['food', '식비', 55],
    ['transit', '교통', 18],
    ['insure', '보험', 20],
    ['phone', '통신', 7],
    ['medical', '의료', 10],
    ['leisure', '여가', 35],
    ['other', '기타', 45],
  ].map(([id, 비목, 만원]) => ({
    id: `solo-${id}`,
    비목: String(비목),
    세부: '',
    월금액: 만(Number(만원)),
    성격: 비목 === '보험' || 비목 === '통신' ? '고정' as const : '변동' as const,
  }));

  const 학자금: Liability = {
    liabilityId: 'solo-student-loan',
    label: '학자금대출',
    kind: '학자금',
    balance: 만(800),
    월납입액: 만(20),
    이자율: null,
    종료연도: null,
    ownerId: 본인.memberId,
  };

  return {
    ...base,
    members: [본인],
    children: [],
    marriage: null,
    // 설계 첫해 소득이 입력한 연 금액과 같게, 정책 기준 연도를 시작 연도로 둔다.
    설계시작연도: 기준연도,
    // 예금 3,500만 원 중 1,000만 원을 유보. 자산에 다시 더하지 않는다.
    비상자금유보: 만(1000),
    assets: [
      자산('solo-deposit', '예금', '예금', 3500, true, true),
      자산('solo-invest', '투자자산', '투자', 4500, true, true),
      자산('solo-subscription', '청약저축', '청약저축', 1000, false, true),
      // 임차보증금 반환채권. 즉시 사용 가능한 현금이 아니다.
      자산('solo-deposit-claim', '임차보증금 반환채권', '기타', 3000, false, true),
    ],
    liabilities: [학자금],
    householdExpenses: 지출,
    월생활비직접: null,
    housing: {
      희망매매가: 만(45000),
      반전세보증금: 만(3000),
      전세보증금: null,
      월세: 만(85),
      시도: '경기도',
      시군구: '고양시',
      단지: '',
      전용면적: null,
    },
  };
}

/** 독신 예시 고객. 호출마다 같은 레코드를 만든다. 제출 사례는 아니다. */
export function 독신예시고객(): ClientRecord {
  const household = 가구();
  const record = 새고객만들기({
    id: 독신예시고객ID,
    name: '이도현 (가명)',
    notes: '1인 가구 예시. 연 세전소득과 월 실수령액은 이 사례의 가정값입니다. 내 집 마련 금액은 수동 입력 예산입니다.',
    household,
    goals: 목표고치기(defaultGoals()),
    now: 기준시각,
    isExample: true,
  });
  return {
    ...record,
    settings: { ...record.settings, selected: '월세' },
  };
}

/** 같은 ID 가 있으면 목록을 그대로 둔다. 기존 고객은 덮어쓰지 않는다. */
export function 독신예시없으면추가(clients: ClientRecord[]): { clients: ClientRecord[]; 추가됨: boolean } {
  if (clients.some(c => c.id === 독신예시고객ID)) return { clients, 추가됨: false };
  return { clients: [...clients, 독신예시고객()], 추가됨: true };
}
