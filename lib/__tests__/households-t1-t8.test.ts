/**
 * 6단계 — 검수 가구 T1~T8 (로드맵 14쪽 표의 확인 항목 그대로).
 *
 * 이 fixture 는 **테스트 전용**이고 고객 목록에 넣지 않는다 (D6).
 */

import { describe, expect, it } from 'vitest';

import { 검수가구들, T1, T2, T3, T4, T5, T6, T7, T8 } from './fixtures/households';
import { calculateHouseholdPlan, 지표찾기 } from '../household/plan-result';
import { 프로필만들기, 한줄소개 } from '../household/profile';
import { 소득조정읽기, 합산배분 } from '../household/income-adjust';
import { faq답들 } from '../household/faq';
import { 사실검증, 사실목록 } from '../advisor-facts';
import { defaultSettings, 새고객만들기 } from '../plan';
import { migrateStored, serialize } from '../client-migrate';
import { 가구검증 } from '../household/validate';
import { 금융자산합계, 부채합계, 순자산, 총자산, 월부채상환 } from '../household/types';
import { 연양육비 } from '../calc/cashflow';
import { 고객요약만들기 } from '../client-list';

const 오늘 = new Date('2026-11-14T00:00:00Z');
const 계산 = (g: (typeof 검수가구들)[number], settings = defaultSettings()) =>
  calculateHouseholdPlan({
    clientId: g.id,
    household: g.household,
    goals: g.goals,
    settings,
    오늘,
  });

describe('T1~T8 공통 — 모든 가구가 오류 없이 계산된다', () => {
  for (const g of 검수가구들) {
    it(`${g.id} ${g.이름}`, () => {
      expect(가구검증(g.household), `${g.id} 저장 검증`).toBeNull();
      const r = 계산(g);
      // 숫자가 NaN·Infinity 로 새지 않는다
      for (const m of r.metrics) {
        if (m.값 === null) continue;
        expect(Number.isFinite(m.값), `${g.id} ${m.metricId}`).toBe(true);
      }
      // FAQ 답변에 undefined·NaN 이 섞이지 않는다
      for (const a of faq답들(r)) {
        const 글 = a.본문.join(' ');
        expect(글, `${g.id} ${a.id}`).not.toContain('undefined');
        expect(글, `${g.id} ${a.id}`).not.toContain('NaN');
      }
    });
  }

  it('저장 → 재진입 후에도 금액이 같다', () => {
    for (const g of 검수가구들) {
      const 고객 = 새고객만들기({ id: g.id, name: g.이름, household: g.household, goals: g.goals, now: 오늘.toISOString() });
      const 다시 = migrateStored(serialize([고객]), null, null, null, null).clients[0]!;
      expect(다시.input, g.id).toEqual(고객.input);
      expect(총자산(다시.household), g.id).toBe(총자산(g.household));
      expect(순자산(다시.household), g.id).toBe(순자산(g.household));
    }
  });
});

describe('T1 — 20세 솔로 근로자', () => {
  const r = 계산(T1);

  it('배우자·교원·결혼 문구가 없다', () => {
    const p = 프로필만들기(T1.household, T1.goals);
    const 글 = [p.가구줄, ...p.구성원줄, ...p.항목.map(a => `${a.라벨} ${a.값}`), 한줄소개(T1.household)].join(' ');
    expect(글).not.toContain('배우자');
    expect(글).not.toContain('교원');
    expect(글).not.toContain('교사');
    expect(글).not.toContain('결혼');
  });

  it('본인 소득·나이만 쓴다', () => {
    expect(r.input.가구인원).toBe(1);
    expect(r.input.남편나이).toBe(20);
    expect(r.input.남편직접세후연액).toBe(2_100_000 * 12);
    expect(r.input.아내직접세후연액).toBe(0);
    expect(r.cashflow.결과.공통.every(row => row.아내세후 === 0)).toBe(true);
  });

  it('은퇴·연금 사건이 본인 하나다', () => {
    expect(r.retirement.사건).toHaveLength(1);
    expect(r.retirement.사건[0]!.은퇴연도).toBe(2066);
    expect(r.retirement.사건[0]!.연금개시연도).toBe(2071);
    expect(r.retirement.사건[0]!.공백연수).toBe(5);
  });

  it('1인 생활비를 쓴다 — 2인 표를 강제하지 않는다', () => {
    expect(r.input.월생활비).toBe(1_300_000);
  });
});

describe('T2 — 45세 솔로 프리랜서', () => {
  const r = 계산(T2);

  it('직접 입력 순소득으로 계산한다', () => {
    expect(r.input.남편소득모드).toBe('직접입력');
    expect(r.input.남편직접세후연액).toBe(3_200_000 * 12);
    expect(r.input.남편직접세전연액).toBe(3_800_000 * 12);
  });

  it('교직 수당·공무원연금이 생기지 않는다', () => {
    expect(r.input.아내소득모드).toBe('직접입력');
    expect(r.input.담임수당).toBe(0);
    expect(r.input.아내직접세전연액).toBe(0);
    // 공무원연금 지표가 사실 목록에 없다 (배우자가 없다)
    expect(r.retirement.사건.some(e => e.표시명.includes('배우자'))).toBe(false);
  });

  it('프리랜서 수입이 현금흐름에 들어간다', () => {
    const 첫해 = r.cashflow.결과.공통[0]!;
    expect(첫해.남편세후).toBeCloseTo(3_200_000 * 12 * (1 + r.input.물가상승률), 0);
  });
});

describe('T3 — 32/30세 맞벌이 부부', () => {
  const r = 계산(T3);

  it('합산 슬라이더와 각자 소득 합이 일치한다', () => {
    const 상태 = 소득조정읽기(T3.household);
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    expect(상태.합산세전).toBe((5_000_000 + 3_600_000) * 12);
    const 배분 = 합산배분(상태.칸, 상태.합산세전);
    // 같은 금액을 다시 배분하면 각자 금액이 그대로다
    expect(배분.칸[0]!.세전).toBe(5_000_000 * 12);
    expect(배분.칸[1]!.세전).toBe(3_600_000 * 12);
    expect(배분.칸.reduce((s, c) => s + (c.세전 ?? 0), 0)).toBe(상태.합산세전);
  });

  it('공통 자산을 중복해서 세지 않는다', () => {
    // 공동 예금 7,000만 + 본인 투자 3,000만 = 1억
    expect(총자산(T3.household)).toBe(100_000_000);
    expect(금융자산합계(T3.household)).toBe(100_000_000);
    expect(지표찾기(r, 'networth.total_assets')!.값).toBe(100_000_000);
  });

  it('두 사람의 은퇴·연금을 각각 다룬다', () => {
    expect(r.retirement.사건).toHaveLength(2);
    expect(r.retirement.사건[0]!.은퇴연도).toBe(2054);
    expect(r.retirement.사건[1]!.은퇴연도).toBe(2056);
    expect(r.retirement.은퇴시작연도).toBe(2054);
  });
});

describe('T4 — 45/43세 외벌이 부부', () => {
  const r = 계산(T4);

  it('배우자 0 소득을 유지한다 — 급여를 만들어 내지 않는다', () => {
    expect(r.input.아내직접세후연액).toBe(0);
    expect(r.input.아내직접세전연액).toBe(0);
    const 상태 = 소득조정읽기(T4.household);
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    const 배분 = 합산배분(상태.칸, 상태.합산세전 * 2);
    expect(배분.칸[1]!.세전).toBe(0);
  });

  it('가구 생활비와 각자 연금이 독립이다', () => {
    expect(r.input.월생활비).toBe(3_800_000);
    const 연금들 = r.retirement.사건.map(e => e.연금월액);
    expect(연금들).toEqual([1_500_000, 350_000]);
    // 가구 생활비가 연금액에 영향을 주지 않는다
    expect(연금들[1]).not.toBe(연금들[0]);
  });

  it('이미 있는 자녀의 양육비가 들어간다', () => {
    expect(r.input.자녀수).toBe(2);
    expect(연양육비(r.input, 2027)).toBeGreaterThan(0);
  });
});

describe('T5 — 기존 교원 예시 부부', () => {
  const r = 계산(T5);

  it('v3 데이터·목표·사용자 설정이 보존된다', () => {
    expect(r.household.members).toHaveLength(2);
    expect(r.household.members[1]!.교원상세).not.toBeNull();
    expect(r.goals.filter(g => g.selected).length).toBeGreaterThan(0);
  });

  it('김OO 기준값이 그대로 나온다', () => {
    expect(r.cashflow.첫해월여유).toBe(1_495_996);
    expect(r.cashflow.최저월여유).toBe(-624_919);
    expect(r.cashflow.누적10년).toBe(116_158_048);
    expect(지표찾기(r, 'retirement.final_balance')!.실질).toBe(556_254_318);
  });

  it('교원 상세 모드에서만 호봉·수당을 쓴다', () => {
    expect(r.input.아내소득모드).toBe('교원상세');
    expect(r.input.아내호봉2026).toBe(14);
    expect(r.input.담임수당).toBe(200_000);
  });
});

describe('T6 — 70세 은퇴 솔로', () => {
  const r = 계산(T6);

  it('과거 은퇴 연도를 받아들인다', () => {
    const e = r.retirement.사건[0]!;
    expect(e.은퇴연도).toBe(2016);
    expect(e.이미은퇴).toBe(true);
    expect(r.warnings.some(w => w.code === 'retirement.already_retired')).toBe(true);
  });

  it('음수 적립기간을 만들지 않는다', () => {
    expect(r.retirement.적립.적립연수).toBe(0);
    expect(r.retirement.적립.적립연수).toBeGreaterThanOrEqual(0);
  });

  it('미래 급여를 만들지 않는다', () => {
    expect(r.input.남편직접세후연액).toBe(0);
    expect(r.cashflow.결과.공통.every(row => row.남편세후 === 0)).toBe(true);
  });

  it('부부 생활비를 쓰지 않는다 — 1인 가구다', () => {
    expect(r.input.가구인원).toBe(1);
    expect(r.input.월생활비).toBe(1_700_000);
  });

  it('부동산을 금융자산에 넣지 않는다', () => {
    expect(총자산(T6.household)).toBe(500_000_000);
    expect(금융자산합계(T6.household)).toBe(150_000_000);
  });

  it('노후 결과가 숫자로 나온다', () => {
    expect(Number.isFinite(r.retirement.시뮬레이션.최종잔액)).toBe(true);
    expect(Number.isFinite(r.retirement.시뮬레이션.최종잔액실질)).toBe(true);
  });
});

describe('T7 — 61/56세 부부, 한 명 은퇴', () => {
  const r = 계산(T7);

  it('서로 다른 은퇴 연도와 연금 개시를 반영한다', () => {
    const [a, b] = r.retirement.사건;
    expect(a!.은퇴연도).toBe(2027);
    expect(b!.은퇴연도).toBe(2030);
    expect(a!.연금개시연도).toBe(2030);
    expect(b!.연금개시연도).toBe(2035);
    expect(a!.공백연수).toBe(3);
    expect(b!.공백연수).toBe(5);
  });

  it('가구 연금 공백은 마지막 개시까지다', () => {
    expect(r.retirement.연금공백).toEqual({ 시작: 2027, 끝: 2035, 연수: 8 });
    expect(지표찾기(r, 'retirement.household_gap_years')!.값).toBe(8);
  });

  it('근로를 계속하는 구성원의 소득이 남는다', () => {
    // 본인 소득은 2027년까지, 배우자는 계속
    expect(r.household.members[0]!.incomes[0]!.종료연도).toBe(2027);
    expect(r.household.members[1]!.incomes[0]!.종료연도).toBeNull();
  });
});

describe('T8 — 기존 자녀·부채, 주택 목표 없음', () => {
  const r = 계산(T8);

  it('자녀 비용 적용 기간이 끝나면 양육비가 끝난다', () => {
    // 첫째(2004년생)는 2027년에 만 23세 — 비용 적용 종료(18세)를 넘어 0 이다.
    // 그래서 두 자녀 가구의 양육비가 **둘째(2020년생) 한 명분**과 같아야 한다.
    const 둘째만 = 연양육비({ ...r.input, 자녀수: 1, 첫째출생연도: 2020 }, 2027);
    expect(연양육비(r.input, 2027)).toBeCloseTo(둘째만, 0);
    expect(둘째만).toBeGreaterThan(0);
    // 종료 나이를 없애면(레거시) 첫째 양육비가 되살아나 금액이 커진다
    expect(연양육비({ ...r.input, 양육비적용종료나이: null }, 2027)).toBeGreaterThan(연양육비(r.input, 2027));
  });

  it('부채 월 납입액을 현금흐름에, 잔액을 순자산에 반영한다', () => {
    expect(월부채상환(T8.household)).toBe(540_000 + 300_000);
    expect(부채합계(T8.household)).toBe(150_000_000 + 12_000_000);
    expect(순자산(T8.household)).toBe(45_000_000 - 162_000_000);
    expect(지표찾기(r, 'networth.monthly_debt_payment')!.값).toBe(840_000);
  });

  it('주택 목표를 고르지 않았으면 주거 추천을 강제하지 않는다', () => {
    expect(T8.goals.find(g => g.type === 'housing')?.selected).toBe(false);
    expect(r.allocation.보기.주택상태).toBe('미선택');
    expect(r.allocation.보기.추천금액.주택).toBe(0);
  });

  it('현재 주거비는 현금흐름에 남는다', () => {
    // 반전세 보증금이 있어 주거비가 0 이 아니다
    expect(r.housing.조달.반전세.월주거비합계).toBeGreaterThan(0);
  });
});

describe('고객 목록 표시 — 검수 가구', () => {
  it('가구 구성·자산이 목록 요약에 바르게 나온다', () => {
    const 요약 = 검수가구들.map(g =>
      고객요약만들기(새고객만들기({ id: g.id, name: g.이름, household: g.household, goals: g.goals, now: 오늘.toISOString() })),
    );
    expect(요약.find(r => r.id === 'T1')!.가구).toBe('1인');
    expect(요약.find(r => r.id === 'T3')!.가구).toBe('2인');
    expect(요약.find(r => r.id === 'T3')!.총자산).toBe(100_000_000);
    expect(요약.find(r => r.id === 'T8')!.순자산).toBe(45_000_000 - 162_000_000);
    // 검수 가구는 제출 사례가 아니다
    expect(요약.every(r => !r.submissionCase)).toBe(true);
  });
});

describe('AI 사실 검증 — 모든 검수 가구', () => {
  it('각 가구의 사실에 대상·단위·기간이 붙는다', () => {
    for (const g of 검수가구들) {
      const 사실들 = 사실목록(계산(g));
      expect(사실들.length, g.id).toBeGreaterThan(10);
      for (const f of 사실들) {
        expect(f.대상, `${g.id} ${f.metricId}`).toBeTruthy();
        expect(f.단위, `${g.id} ${f.metricId}`).toBeTruthy();
      }
    }
  });

  it('다른 가구의 수치를 끌어다 쓰면 폐기한다', () => {
    const t3 = 사실목록(계산(T3));
    const t4 = 사실목록(계산(T4));
    const t4순자산 = t4.find(f => f.metricId === 'networth.total_assets')!;
    // T4 의 총자산 금액을 T3 의 답변에서 총자산이라고 쓰면 값 자체가 없다
    const r = 사실검증(`총자산은 ${t4순자산.값.toLocaleString('ko-KR')}원입니다.`, t3);
    expect(r.ok).toBe(false);
  });
});
