/**
 * 하나의 입력, 하나의 계산 결과 (2단계 게이트 · 14쪽 불변 조건).
 *
 * 확인하는 것
 * - 같은 고객·시나리오·기준일이면 월 잉여금·목표 부족액·은퇴 공백이 **어디서 읽어도 같다.**
 * - 돈이 두 번 계산되지 않는다: 순자산 = 총자산 − 부채, 공동자산 1회, 계좌 이체는 순자산을
 *   늘리지 않는다, 주택 목표와 노후 목표가 같은 현금을 쓰지 않는다.
 * - 배분 합 ≤ 가용액, 지분 합 ≤ 100%.
 * - 입력이 바뀌면 `inputVersion` 이 바뀐다 (FAQ·AI 캐시 무효화 근거).
 * - 숨은 특례·고정 생활비·고정 은퇴 나이가 일반 고객에게 강제되지 않는다.
 */

import { describe, expect, it } from 'vitest';

import { calculateHouseholdPlan, 배분키slug, 입력버전, 지표찾기, 확정지표 } from '../household/plan-result';
import { defaultSettings, sampleClient, 입력만들기 } from '../plan';
import { 현금흐름 } from '../calc/cashflow';
import { 주거조달 } from '../calc/housing';
import { 금융자산합계, 부채합계, 순자산, 총자산 } from '../household/types';
import { 빈가구, 빈구성원 } from '../household/blank';
import { defaultGoals } from '../goals';
import type { HouseholdPlanInput } from '../household/types';

const 고객 = sampleClient();
const 오늘 = new Date('2026-11-10T00:00:00Z');
const 계산 = (patch: Partial<Parameters<typeof calculateHouseholdPlan>[0]> = {}) =>
  calculateHouseholdPlan({
    clientId: 고객.id,
    household: 고객.household,
    goals: 고객.goals,
    settings: 고객.settings,
    allocation: 고객.allocation,
    오늘,
    ...patch,
  });

const r = 계산();

describe('모든 화면이 같은 결과를 읽는다', () => {
  it('지표의 월 여유가 현금흐름 엔진 값과 같다', () => {
    const cf = 현금흐름(r.input).시나리오[r.scenarioId as '반전세'];
    expect(지표찾기(r, 'cashflow.monthly_surplus.first_year')!.값).toBe(Math.round(cf.첫해월여유));
    expect(지표찾기(r, 'cashflow.monthly_surplus.min')!.값).toBe(Math.round(cf.최저월여유));
    expect(지표찾기(r, 'cashflow.monthly_surplus.min_year')!.값).toBe(cf.최저연도);
    expect(r.cashflow.첫해월여유).toBe(Math.round(cf.첫해월여유));
  });

  it('지표의 주거비가 주거조달 값과 같다', () => {
    const h = 주거조달(r.input);
    for (const key of ['전세', '반전세', '월세', '매수'] as const) {
      const m = r.metrics.find(x => x.metricId === 'housing.monthly_cost' && x.scenarioId === key)!;
      expect(m.값).toBe(Math.round(h[key].월주거비합계));
    }
  });

  it('배분 화면과 리포트가 같은 금액을 쓴다', () => {
    for (const it of r.allocation.보기.항목) {
      const 리포트항목 = r.allocation.리포트.항목.find(x => x.키 === it.키)!;
      expect(리포트항목.추천).toBe(it.추천);
      expect(지표찾기(r, `allocation.${배분키slug[it.키]}.recommended`)!.값).toBe(it.추천);
      expect(지표찾기(r, `allocation.${배분키slug[it.키]}.final`)!.값).toBe(r.allocation.보기.금액[it.키]);
    }
  });

  it('연금 납입 시작 연도가 노후 결론과 같다', () => {
    expect(r.allocation.보기.연금.시작연도).toBe(r.retirement.결론.적립계획.시작연도);
  });

  it('은퇴 공백은 구성원별·가구별로 일관된다', () => {
    const 가구공백 = 지표찾기(r, 'retirement.household_gap_years')!.값;
    expect(가구공백).toBe(r.retirement.연금공백?.연수 ?? null);
    for (const e of r.retirement.사건) {
      expect(지표찾기(r, 'retirement.income_gap_years', e.memberId)!.값).toBe(e.공백연수);
      expect(지표찾기(r, 'retirement.retire_year', e.memberId)!.값).toBe(e.은퇴연도);
    }
  });

  it('모든 지표에 metricId·단위·기간·버전·근거가 붙는다', () => {
    expect(r.metrics.length).toBeGreaterThan(20);
    for (const m of r.metrics) {
      expect(m.metricId, JSON.stringify(m)).toMatch(/^[a-z]+\.[a-z0-9_.]+$/);
      expect(m.단위).toBeTruthy();
      expect(m.기간).toBeTruthy();
      expect(m.근거.length).toBeGreaterThan(0);
      expect(m.inputVersion).toBe(r.inputVersion);
      expect(m.policyVersion).toBe('team-2026.1');
      expect(['계산완료', '입력필요', '해당없음']).toContain(m.상태);
    }
  });

  it('metricId 가 중복되지 않는다 — 같은 대상·시나리오 안에서', () => {
    const 키 = r.metrics.map(m => `${m.metricId}|${m.memberId ?? '-'}|${m.scenarioId}`);
    expect(new Set(키).size).toBe(키.length);
  });

  it('확정 지표만 골라낼 수 있다 — AI 에 넘기는 사실 목록', () => {
    const 확정 = 확정지표(r);
    expect(확정.length).toBeGreaterThan(0);
    expect(확정.every(m => m.값 !== null && m.상태 === '계산완료')).toBe(true);
  });
});

describe('돈이 두 번 계산되지 않는다 (7쪽)', () => {
  it('순자산 = 총자산 − 부채', () => {
    expect(r.순자산.순자산).toBe(r.순자산.총자산 - r.순자산.부채);
    expect(지표찾기(r, 'networth.net_worth')!.값).toBe(r.순자산.순자산);
  });

  it('공동 자산을 두 번 더하지 않는다', () => {
    const 공동: HouseholdPlanInput = {
      ...고객.household,
      assets: [
        { assetId: 'shared', label: '공동 예금', kind: '예금', balance: 50_000_000, ownerId: null, 지분: 0.5, 주거투입가능: true, 금융자산: true },
        // 같은 자산 ID 를 두 번 적어도 한 번만 센다
        { assetId: 'shared', label: '공동 예금 (중복 기재)', kind: '예금', balance: 50_000_000, ownerId: null, 지분: 0.5, 주거투입가능: true, 금융자산: true },
      ],
    };
    expect(총자산(공동)).toBe(50_000_000);
    expect(금융자산합계(공동)).toBe(50_000_000);
  });

  it('금융계좌 이체는 순자산을 늘리지 않는다', () => {
    const 이체후: HouseholdPlanInput = {
      ...고객.household,
      assets: 고객.household.assets.map((a, i) =>
        // 예금 1,000만 원을 투자 계좌로 옮긴다
        i === 0 ? { ...a, balance: (a.balance ?? 0) - 10_000_000 } : i === 1 ? { ...a, balance: (a.balance ?? 0) + 10_000_000 } : a,
      ),
    };
    expect(순자산(이체후)).toBe(순자산(고객.household));
    expect(총자산(이체후)).toBe(총자산(고객.household));
  });

  it('부채 잔액과 월 납입액을 구분한다', () => {
    const 부채있음: HouseholdPlanInput = {
      ...고객.household,
      liabilities: [
        { liabilityId: 'l1', label: '학자금', kind: '학자금', balance: 12_000_000, 월납입액: 300_000, 이자율: 0.02, 종료연도: 2030, ownerId: null },
      ],
    };
    expect(부채합계(부채있음)).toBe(12_000_000);
    // 월 납입액이 잔액에 더해지지 않는다
    expect(순자산(부채있음)).toBe(총자산(부채있음) - 12_000_000);
  });

  it('미래 주택 목표 금액을 현재 자산에 더하지 않는다', () => {
    // 희망매매가 14억이 총자산(1억 4,200만)에 들어가 있지 않다
    expect(r.input.희망매매가).toBe(1_400_000_000);
    expect(r.순자산.총자산).toBe(142_000_000);
  });

  it('주택에 쓴 현금을 노후 재원으로 계속 남기지 않는다', () => {
    // 보유자금 계산에서 보증금으로 묶인 돈은 투자 가능 현금에서 빠진다
    const 보유 = r.allocation.보기.보유;
    expect(보유.묶인자금).toBeGreaterThan(0);
    expect(보유.투자가능현금).toBe(Math.max(0, r.housing.자기자금.합계 - 보유.묶인자금));
    expect(보유.배분대상).toBe(보유.투자가능현금);
  });

  it('비상자금을 두 번 빼지 않는다 — 자기자금 워터폴에서 이미 유보됐다', () => {
    expect(r.allocation.보기.비상.보유).toBe(r.input.비상자금);
    expect(r.allocation.보기.보유.배분대상).toBe(r.allocation.보기.보유.투자가능현금);
  });
});

describe('배분 합과 지분 합 (14쪽 불변 조건)', () => {
  it('배분 합 ≤ 가용액', () => {
    const 합 = r.allocation.보기.항목.reduce((s, it) => s + it.추천, 0);
    expect(합).toBeLessThanOrEqual(r.allocation.보기.예산.배분가능액);
  });

  it('포트폴리오 지분 합은 100% 를 넘지 않는다', () => {
    const 합 = Object.values(r.allocation.보기.포트폴리오.비중).reduce((s, v) => s + v, 0);
    expect(합).toBeLessThanOrEqual(100.000001);
    // 나눌 돈이 있으면 정확히 100% 다. 일반 투자금이 0 이면 비중도 0 이다 —
    // 없는 돈을 나누지 않는다.
    if (r.allocation.보기.금액.일반투자 > 0) expect(합).toBeCloseTo(100, 6);
    else expect(합).toBe(0);
  });

  it('일반 투자금이 있으면 지분 합이 정확히 100% 다', () => {
    const 여유 = 계산({
      household: { ...고객.household, 월생활비직접: 1_500_000 },
    });
    expect(여유.allocation.보기.금액.일반투자).toBeGreaterThan(0);
    const 합 = Object.values(여유.allocation.보기.포트폴리오.비중).reduce((s, v) => s + v, 0);
    expect(합).toBeCloseTo(100, 6);
  });

  it('적자 가구에 자동 저축을 만들지 않는다', () => {
    // 생활비를 소득보다 크게 넣으면 배분 가능액이 0 이 된다
    const 적자가구: HouseholdPlanInput = { ...고객.household, 월생활비직접: 20_000_000 };
    const 적자 = 계산({ household: 적자가구, goals: 고객.goals });
    expect(적자.cashflow.지속가능월액).toBe(0);
    expect(적자.allocation.보기.항목.reduce((s, it) => s + it.추천, 0)).toBe(0);
    expect(적자.warnings.some(w => w.code === 'allocation.not_sustainable')).toBe(true);
  });
});

describe('입력 버전 — FAQ·AI 캐시 무효화 근거', () => {
  it('같은 입력이면 같은 버전이다', () => {
    expect(입력버전(고객.household, 고객.goals, 고객.settings)).toBe(r.inputVersion);
  });

  it('소득이 바뀌면 버전이 바뀐다', () => {
    const 바꾼 = {
      ...고객.household,
      members: 고객.household.members.map(m => (m.관계 === '본인' ? { ...m, incomes: [{ ...m.incomes[0]!, gross: 60_000_000 }] } : m)),
    };
    expect(입력버전(바꾼, 고객.goals, 고객.settings)).not.toBe(r.inputVersion);
  });

  it('목표·주거안이 바뀌면 버전이 바뀐다', () => {
    expect(입력버전(고객.household, defaultGoals(), 고객.settings)).not.toBe(r.inputVersion);
    expect(입력버전(고객.household, 고객.goals, { ...고객.settings, selected: '월세' })).not.toBe(r.inputVersion);
  });
});

describe('숨은 기본값을 일반 고객에게 강제하지 않는다', () => {
  const 솔로가구: HouseholdPlanInput = {
    ...빈가구({ householdType: 'single' }),
    members: [
      {
        ...빈구성원('본인'),
        표시명: '본인',
        만나이: 45,
        직업명: '프리랜서',
        고용유형: '프리랜서',
        은퇴나이: 65,
        incomes: [{ id: 'i', kind: '프리랜서', label: '수입', net: 3_200_000, gross: 3_800_000, period: '월', 상여포함: false, 시작연도: null, 종료연도: null, 비례추정: false }],
        pensions: [{ id: 'p', kind: '국민연금', label: '국민연금', 월수령액: 900_000, 개시나이: 65, 확인방법: '추정' }],
      },
    ],
    월생활비직접: 2_100_000,
    housing: { 희망매매가: 500_000_000, 반전세보증금: 200_000_000, 전세보증금: null, 월세: null, 시도: '서울특별시', 시군구: '', 단지: '', 전용면적: null },
    설계시작연도: 2027,
  };
  const 솔로 = 계산({ household: 솔로가구, goals: defaultGoals().map(g => (g.type === 'retirement' ? { ...g, selected: true } : g)) });

  it('고정 생활비 표(2인 359만 원)를 쓰지 않는다', () => {
    expect(솔로.input.월생활비).toBe(2_100_000);
  });

  it('교원 배우자를 만들지 않는다', () => {
    expect(솔로.input.가구인원).toBe(1);
    expect(솔로.input.아내직접세후연액).toBe(0);
    expect(솔로.cashflow.결과.공통.every(row => row.아내세후 === 0)).toBe(true);
  });

  it('은퇴 나이를 60·62세로 고정하지 않는다', () => {
    expect(솔로.retirement.사건[0]!.은퇴나이).toBe(65);
    expect(솔로.retirement.사건[0]!.은퇴연도).toBe(2046);
    expect(솔로.input.남편은퇴나이).toBe(65);
  });

  it('노후 목표 연도를 2059년으로 고정하지 않는다', () => {
    expect(지표찾기(솔로, 'retirement.pension_start_year', 솔로.retirement.사건[0]!.memberId)!.값).toBe(2046);
  });

  it('신생아 특례 혜택을 기본 계산에 더하지 않는다', () => {
    // 자녀가 없는 솔로 가구에 특례가 적용될 수 없다
    expect(솔로.input.자녀수).toBe(0);
    // 10년 현금흐름에 특례 절감액이 섞이지 않는다
    const 직접 = 현금흐름(솔로.input).시나리오.반전세;
    expect(솔로.cashflow.첫해월여유).toBe(Math.round(직접.첫해월여유));
  });

  it('입력이 모자라면 「입력 필요」로 둔다 — 숫자를 만들지 않는다', () => {
    const 빈 = 계산({ household: 빈가구({ householdType: 'single' }), goals: defaultGoals().map(g => (g.type === 'retirement' ? { ...g, selected: true } : g)) });
    expect(빈.상태).toBe('입력필요');
    expect(빈.입력필요.length).toBeGreaterThan(0);
    expect(지표찾기(빈, 'retirement.retire_year', 빈.retirement.사건[0]!.memberId)!.값).toBeNull();
    expect(지표찾기(빈, 'retirement.retire_year', 빈.retirement.사건[0]!.memberId)!.상태).toBe('입력필요');
  });
});

describe('김OO 부부 — 기존 결과가 그대로 나온다', () => {
  it('엔진 입력이 저장된 입력과 같다', () => {
    expect(r.input).toEqual(입력만들기(고객.household, 고객.goals));
    expect(r.input).toEqual(고객.input);
  });

  it('기본 설정에서 10년 현금흐름이 기준값과 같다', () => {
    expect(r.cashflow.첫해월여유).toBe(1_495_996);
    expect(r.cashflow.최저월여유).toBe(-624_919);
    expect(r.cashflow.최저연도).toBe(2031);
    expect(r.cashflow.누적10년).toBe(116_158_048);
  });

  it('90세 잔액이 기준값과 같다', () => {
    expect(지표찾기(r, 'retirement.final_balance')!.실질).toBe(556_254_318);
    expect(지표찾기(r, 'retirement.final_balance')!.값).toBe(1_754_217_170);
  });

  it('기본 설정은 defaultSettings 와 같다', () => {
    expect(고객.settings).toEqual(defaultSettings());
  });
});
