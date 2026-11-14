/**
 * 가구 모델 검증 — 저장을 막을 문제만 오류로 돌려준다.
 *
 * 원칙
 * - **빈칸은 저장을 막지 않는다.** 미입력은 「입력 필요」로 표시하고 계산은
 *   「입력 필요」 상태로 둔다 (로드맵 6쪽). 빈칸을 예시 값으로 채우지 않는다.
 * - 저장을 막는 것은 **서로 모순되는 값**뿐이다 — 솔로에 배우자가 둘, 둘째가 첫째보다
 *   앞선 출생 연도, 교원 상세인데 호봉이 범위를 벗어난 경우 등.
 * - 계산을 못 하는 이유는 `부족한입력` 이 목록으로 돌려준다. 화면이 「무엇을 더 받아야
 *   하는지」를 알려 주는 데 쓴다.
 */

import { 가구월생활비, 구성원연세전, 구성원연실수령, 만나이계산, 배우자, 본인, 솔로인가, type HouseholdPlanInput } from './types';

export function 가구검증(h: HouseholdPlanInput): string | null {
  if (h.members.length === 0) return '구성원을 최소 1명 입력해 주세요.';
  if (h.members.length > 2) return '이 버전은 1~2인 가구를 지원합니다.';
  if (h.members.filter(m => m.관계 === '본인').length !== 1) return '본인은 한 명이어야 합니다.';
  if (솔로인가(h) && h.members.length > 1) return '1인 가구에는 배우자를 둘 수 없습니다. 가구 구성을 확인해 주세요.';
  if (h.householdType === 'couple' && h.members.length < 2) return '2인 가구는 배우자 정보가 필요합니다.';

  for (const m of h.members) {
    if (!m.표시명.trim()) return '구성원 표시명을 입력해 주세요.';
    const 나이 = 만나이계산(m, h.asOfDate);
    if (나이 !== null && (나이 < 0 || 나이 > 110)) return `${m.표시명}의 나이를 확인해 주세요.`;
    if (m.은퇴나이 !== null && 나이 !== null && m.은퇴나이 < 0) return `${m.표시명}의 은퇴 나이를 확인해 주세요.`;
    if (m.교원상세) {
      const { 호봉, 임용연도 } = m.교원상세;
      if (호봉 !== null && (호봉 < 1 || 호봉 > 40)) return `${m.표시명}의 호봉은 1~40 범위로 입력해 주세요.`;
      if (임용연도 !== null && 나이 !== null) {
        const 기준연도 = Number(h.asOfDate.slice(0, 4));
        if (임용연도 < 기준연도 - 나이 + 15) return `${m.표시명}의 임용 연도와 나이를 확인해 주세요.`;
      }
    }
    for (const e of m.incomes) {
      if (e.net !== null && e.net < 0) return `${m.표시명}의 실수령액은 0 이상으로 입력해 주세요.`;
      if (e.gross !== null && e.gross < 0) return `${m.표시명}의 세전 금액은 0 이상으로 입력해 주세요.`;
      if (e.시작연도 !== null && e.종료연도 !== null && e.종료연도 < e.시작연도) {
        return `${m.표시명}의 소득 기간을 확인해 주세요. 종료 연도가 시작 연도보다 앞섭니다.`;
      }
    }
  }

  const 자녀들 = h.children.filter(c => c.birthYear !== null);
  for (let i = 1; i < 자녀들.length; i++) {
    const 앞 = 자녀들[i - 1]!.birthYear!;
    const 뒤 = 자녀들[i]!.birthYear!;
    if (뒤 < 앞) return '자녀 출생 연도를 순서대로 입력해 주세요.';
  }
  const 기준연도 = Number(h.asOfDate.slice(0, 4));
  for (const c of h.children) {
    if (c.비용적용종료나이 < c.비용적용시작나이) return `${c.표시명}의 양육비 적용 기간을 확인해 주세요.`;
    if (c.월양육비 !== null && c.월양육비 < 0) return `${c.표시명}의 월 양육비는 0 이상으로 입력해 주세요.`;
    if (c.birthYear === null) continue;
    if (c.birthYear < 1900 || c.birthYear > 기준연도 + 30) return `${c.표시명}의 출생 연도를 확인해 주세요.`;
    // 이미 태어난 자녀는 과거 연도가 맞다. 「계획」인데 과거면 구분을 확인해야 한다.
    if (c.구분 === '계획' && c.birthYear < 기준연도) {
      return `${c.표시명}은 「계획 중」인데 출생 연도가 과거입니다. 「이미 있는 자녀」로 바꿔 주세요.`;
    }
    if (c.구분 === '기존' && c.birthYear > 기준연도) {
      return `${c.표시명}은 「이미 있는 자녀」인데 출생 연도가 미래입니다. 「계획 중」으로 바꿔 주세요.`;
    }
  }

  const ids = new Set<string>();
  for (const a of h.assets) {
    if (ids.has(a.assetId)) return '같은 자산이 두 번 등록되었습니다.';
    ids.add(a.assetId);
    if (a.balance !== null && a.balance < 0) return '자산 평가액은 0 이상으로 입력해 주세요.';
    if (a.ownerId !== null && !h.members.some(m => m.memberId === a.ownerId)) {
      return '자산 소유자가 구성원 목록에 없습니다. 소유자를 다시 골라 주세요.';
    }
  }
  for (const l of h.liabilities) {
    if (l.balance !== null && l.balance < 0) return '부채 잔액은 0 이상으로 입력해 주세요.';
    if (l.월납입액 !== null && l.월납입액 < 0) return '부채 월 납입액은 0 이상으로 입력해 주세요.';
    if (l.ownerId !== null && !h.members.some(m => m.memberId === l.ownerId)) {
      return '부채 소유자가 구성원 목록에 없습니다.';
    }
  }

  if (h.설계시작연도 < 2000 || h.설계시작연도 > 2100) return '설계 시작 연도를 확인해 주세요.';
  if (h.maritalStatus === 'engaged' && !h.marriage) return '결혼 예정 가구는 결혼 계획 항목이 필요합니다.';
  return null;
}

export type 부족입력 = {
  /** 어느 구역인지 — 화면이 그 구역으로 보낼 때 쓴다 */
  구역: string;
  항목: string;
  이유: string;
};

/**
 * 계산을 못 하게 만드는 미입력 항목.
 *
 * 저장은 되지만 결과가 「입력 필요」로 남는다. FAQ·리포트가 숫자를 만들어 답하지
 * 않도록 이 목록을 그대로 보여 준다 (로드맵 11쪽).
 */
export function 부족한입력(h: HouseholdPlanInput): 부족입력[] {
  const out: 부족입력[] = [];
  const me = 본인(h);
  const sp = 배우자(h);

  for (const m of [me, sp].filter((v): v is NonNullable<typeof v> => !!v)) {
    const 나이 = 만나이계산(m, h.asOfDate);
    if (나이 === null) out.push({ 구역: 'members', 항목: `${m.표시명} 나이`, 이유: '생년월 또는 만 나이가 없어 은퇴 연도를 계산할 수 없습니다.' });
    if (m.은퇴나이 === null) out.push({ 구역: 'members', 항목: `${m.표시명} 은퇴 나이`, 이유: '은퇴 시점이 없어 노후 결과를 계산할 수 없습니다.' });
    // 교원 상세는 호봉·임용연도로 소득을 만든다. 그 밖은 실수령액이 필요하다.
    if (m.교원상세) {
      if (m.교원상세.호봉 === null) out.push({ 구역: 'members', 항목: `${m.표시명} 호봉`, 이유: '교원 상세 추정에 호봉이 필요합니다.' });
      if (m.교원상세.임용연도 === null) out.push({ 구역: 'members', 항목: `${m.표시명} 임용 연도`, 이유: '교원 상세 추정과 연금 계산에 임용 연도가 필요합니다.' });
    } else if (m.임금곡선 === null) {
      if (구성원연실수령(m, h.설계시작연도) === null && m.고용유형 !== '무소득' && m.고용유형 !== '은퇴') {
        out.push({ 구역: 'members', 항목: `${m.표시명} 실수령 소득`, 이유: '월 실수령액이 없어 월 가용액을 계산할 수 없습니다. 무소득이면 0 을 입력해 주세요.' });
      }
      if (구성원연세전(m, h.설계시작연도) === null) {
        out.push({ 구역: 'members', 항목: `${m.표시명} 세전 소득`, 이유: '세전 금액이 없어 대출 한도·DSR 을 계산할 수 없습니다.' });
      }
    }
    // 금액이 없어도 「추정」으로 둔 연금은 엔진 산식으로 계산한다 — 입력 필요가 아니다.
    // 「미확인」만 계산을 막는 항목으로 센다.
    if (m.pensions.length > 0 && m.pensions.every(p => p.월수령액 === null && p.확인방법 === '미확인')) {
      out.push({ 구역: 'members', 항목: `${m.표시명} 연금액`, 이유: '예상 월 수령액이 없고 추정 근거도 없어 「연금 미확인」 조건부 결과로 계산합니다.' });
    }
  }

  if (가구월생활비(h) === null) {
    out.push({ 구역: 'expenses', 항목: '가구 월 생활비', 이유: '생활비가 없어 월 가용액과 노후 필요자금을 계산할 수 없습니다.' });
  }
  if (h.assets.length === 0) {
    out.push({ 구역: 'assets', 항목: '자산', 이유: '등록한 자산이 없어 총자산·순자산을 계산할 수 없습니다.' });
  }
  for (const c of h.children) {
    if (c.birthYear === null) out.push({ 구역: 'children', 항목: `${c.표시명} 출생 연도`, 이유: '출생 연도가 없어 양육비 기간을 계산할 수 없습니다.' });
  }
  if (h.housing.희망매매가 === null) {
    out.push({ 구역: 'housing', 항목: '희망 주택 가격', 이유: '주거 대안 비교에 필요합니다. 내 집 마련 목표가 없으면 비워 두어도 됩니다.' });
  }
  if (h.maritalStatus === 'engaged' && h.marriage) {
    if (h.marriage.예정연도 === null) out.push({ 구역: 'housing', 항목: '예식 예정 시점', 이유: '결혼 전 저축 기간을 계산할 수 없습니다.' });
    if (h.marriage.비용 === null) out.push({ 구역: 'housing', 항목: '결혼 비용', 이유: '결혼 자금 목표 금액을 계산할 수 없습니다.' });
  }
  return out;
}
