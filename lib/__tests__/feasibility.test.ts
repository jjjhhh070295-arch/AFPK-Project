/**
 * 주거·양육·노후 **통합 실행가능성 판정** — 실행가능성 지시서 10절의 필수 검증.
 *
 * 전에는 「가능/불가」가 초기 조달만 보았다. 그래서
 *
 * - 월세는 대출이 없으면 월세가 소득을 넘어도 「가능 — 부채 없음」,
 * - 전세는 부족분이 신용대출로 메워지면 「가능」(2031년 월 −366만인데도),
 * - 조달이 안 되는 매수안도 월 부담을 그려 설계안으로 고를 수 있었다.
 *
 * 이 파일은 그 판정이 **생활·양육·노후까지 보고 나온다는 것**을 고정한다.
 * 기대값이 옛 「가능」이면 그 기대값을 고치는 쪽이 맞다 (지시서 10절 마지막 문단).
 */

import { describe, expect, it } from 'vitest';

import { defaultInput } from '../data/persona';
import { 판정라벨, 판정수준, type 판정코드 } from '../household/feasibility';
import { householdFromPersona } from '../household/project';
import { calculateHouseholdPlan } from '../household/plan-result';
import { 빈가구 } from '../household/blank';
import { defaultGoals } from '../goals';
import { defaultSettings, sampleClient } from '../plan';
import { 현금흐름 } from '../calc/cashflow';
import { formatKRW } from '../format';
import { 주거조달 } from '../calc/housing';
import { T1, T2, T3, T8 } from './fixtures/households';
import type { HouseholdPlanInput } from '../household/types';
import type { ScenarioKey } from '../calc/housing';

const 오늘 = new Date('2026-11-15T00:00:00Z');
const 고객 = sampleClient();

function 계산(household: HouseholdPlanInput, 옵션: { goals?: typeof 고객.goals; selected?: Exclude<ScenarioKey, '매수'> } = {}) {
  return calculateHouseholdPlan({
    clientId: 'T',
    household,
    goals: 옵션.goals ?? 고객.goals,
    settings: { ...defaultSettings(), selected: 옵션.selected ?? '반전세' },
    오늘,
  });
}

function 판정(household: HouseholdPlanInput, key: ScenarioKey, 옵션: Parameters<typeof 계산>[1] = {}) {
  return 계산(household, 옵션).feasibility.시나리오[key];
}

// ---------------------------------------------------------------------------
// 0. 김OO — 네 안의 판정이 갈린다
// ---------------------------------------------------------------------------

describe('김OO 부부 — 주거안별 종합 판정', () => {
  const plan = 계산(고객.household, { goals: 고객.goals });

  it('전세는 「생활·목표 예산 초과」다 — 초기 조달이 되어도 10년을 못 버틴다', () => {
    const v = plan.feasibility.시나리오['전세'];
    // 초기자금은 신용대출까지 가정하면 채워진다(A 충족). 그런데도 불가다.
    expect(v.A.충족).toBe(true);
    expect(v.종합).toBe<판정코드>('예산초과');
    expect(v.실행가능).toBe(false);
    // 2031년에 비상자금까지 써도 모자란다
    expect(v.C!.최저누적).toBeLessThan(0);
    expect(v.C!.지속가능월액).toBe(0);
    expect(v.이유.join(' ')).toContain('비상자금');
  });

  it('반전세는 「입력한 조건에서 유지 가능」이고 적자 연도를 어떻게 메우는지 밝힌다', () => {
    const v = plan.feasibility.시나리오['반전세'];
    expect(v.종합).toBe<판정코드>('유지가능');
    expect(v.실행가능).toBe(true);
    expect(v.C!.적자연도).toEqual([2029, 2031]);
    expect(v.C!.흑자연도의존).toBe(true);
    // 최저 누적 +2,795만은 유보 비상자금 1,000만을 빼도 0 이상이다 → 비상자금을 쓰지 않는다
    expect(v.C!.비상자금필요).toBe(false);
    expect(v.이유.join(' ')).toContain('앞선 흑자 연도의 여유로 메우며, 유보한 비상자금은 쓰지 않습니다');
    expect(v.이유.join(' ')).not.toContain('비상자금과 앞선 흑자 연도의 여유로 메우는 전제');
  });

  it('비상자금을 실제로 써야 할 때만 비상자금을 언급한다', () => {
    /*
     * 비상자금 유보액을 올려도 판정은 달라지지 않는다 — 누적 잔액에 그 금액이 그대로
     * 더해지기 때문이다. 비상자금을 쓰게 되는 것은 **흑자 연도의 여유만으로 적자를
     * 못 메울 때**다. 양육비를 월 130만으로 올리면 그 상태가 된다.
     */
    const 빡빡한가구 = householdFromPersona({ ...defaultInput, 자녀월양육비: 1_300_000 });
    const v = 판정(빡빡한가구, '반전세');
    expect(v.C!.최저누적).toBeLessThan(10_000_000); // 유보 비상자금보다 적다
    expect(v.C!.비상자금필요).toBe(true);
    expect(v.이유.join(' ')).toContain('유보한 비상자금과 앞선 흑자 연도의 여유로 메우는 전제');
  });

  it('카드에 쓰는 최저 누적 금액과 판정 이유의 금액이 같다', () => {
    for (const key of ['전세', '반전세', '월세'] as const) {
      const v = plan.feasibility.시나리오[key];
      const 누적 = v.C!.최저누적;
      const 글 = v.이유.join(' ');
      // 예산 초과 안은 「비상자금까지 써도 X 모자랍니다」로, 유지 가능 안은
      // 「최저 누적 여유는 X 입니다」로 **같은 값**을 적는다.
      expect(글, key).toContain(formatKRW(Math.abs(누적)).replace('−', ''));
      expect(글, key).toContain(String(v.C!.최저누적연도));
    }
  });

  it('월세는 적자 연도 없이 유지 가능하다', () => {
    const v = plan.feasibility.시나리오['월세'];
    expect(v.종합).toBe<판정코드>('유지가능');
    expect(v.C!.적자연도).toEqual([]);
    expect(v.C!.흑자연도의존).toBe(false);
    expect(v.C!.비상자금필요).toBe(false);
  });

  it('매수는 「자금 부족」이고 부족액을 금액으로 적는다', () => {
    const v = plan.feasibility.시나리오['매수'];
    expect(v.종합).toBe<판정코드>('자금부족');
    expect(v.실행가능).toBe(false);
    expect(v.A.부족액).toBe(860_896_889);
    expect(v.시뮬레이션전용).toBe(true);
    expect(v.이유.join(' ')).toContain('출처 없는 현금');
  });

  it('실행안으로 확정할 수 있는 안만 모은다', () => {
    expect(plan.feasibility.실행가능안).toEqual(['반전세', '월세']);
  });
});

// ---------------------------------------------------------------------------
// 1. 초기 보증금이 부족한 전세 (10절 1 · 2절 재현 사례)
// ---------------------------------------------------------------------------

describe('10절 1 — 초기 보증금이 부족한 전세', () => {
  /**
   * 2절의 재현 사례: 전세보증금 약 35억 6,440만, 자기자금 약 1억 1,746만.
   * **fixture 로만 쓴다** — 김OO 기본값에는 넣지 않는다 (머리말 2절).
   */
  const 초고가 = householdFromPersona({ ...defaultInput, 희망매매가: 7_000_000_000 });

  it('월 이자만 계산됐다고 실행 가능으로 판정하지 않는다', () => {
    const v = 판정(초고가, '전세');
    expect(v.A.충족).toBe(false);
    expect(v.A.부족액).toBeGreaterThan(2_000_000_000);
    expect(v.종합).toBe<판정코드>('자금부족');
    expect(v.실행가능).toBe(false);
  });

  it('조달이 안 되는 안의 현금흐름은 「비교용 시뮬레이션」으로만 둔다', () => {
    const v = 판정(초고가, '전세');
    expect(v.시뮬레이션전용).toBe(true);
    // 숫자는 비교용으로 남아 있다 — 지우지 않고 구분만 한다
    expect(v.C).not.toBeNull();
  });

  it('고른 안이 불가능해지면 자동으로 다른 안을 고르지 않고 재검토를 요청한다', () => {
    const plan = 계산(초고가, { selected: '전세' });
    expect(plan.feasibility.재검토필요).toBe(true);
    expect(plan.warnings.map(w => w.code)).toContain('feasibility.selected_needs_review');
    expect(plan.warnings.find(w => w.code === 'feasibility.selected_needs_review')!.문구).toContain(
      '현재 선택안 재검토 필요',
    );
    // 선택 자체는 바뀌지 않는다
    expect(plan.scenarioId).toBe('전세');
  });
});

// ---------------------------------------------------------------------------
// 2. 월소득보다 월세가 큰 가구 (10절 2)
// ---------------------------------------------------------------------------

describe('10절 2 — 월소득보다 월세가 큰 가구', () => {
  // 월세는 전세가에서 보증금을 뺀 금액으로 환산한다. 집값을 올리면 월세가 소득을 넘는다.
  const 비싼월세 = householdFromPersona({ ...defaultInput, 희망매매가: 7_000_000_000 });

  it('대출이 없어도 유지 불가로 판정한다', () => {
    const v = 판정(비싼월세, '월세');
    expect(v.B.추정대출합계).toBe(0);
    expect(v.C!.월주거비).toBeGreaterThan(v.C!.세후월소득);
    expect(v.C!.주거비초과).toBe(true);
    expect(v.종합).toBe<판정코드>('예산초과');
    expect(v.이유.join(' ')).toContain('세후 월소득');
  });

  it('「부채 없음」만으로 가능하다고 적지 않는다', () => {
    const v = 판정(비싼월세, '월세');
    expect(판정라벨[v.종합]).toBe('생활·목표 예산 초과');
    expect(v.이유.join(' ')).not.toContain('부채 없음');
  });
});

// ---------------------------------------------------------------------------
// 3·4. 양육비·출산 뒤 적자 (10절 3·4)
// ---------------------------------------------------------------------------

describe('10절 3·4 — 양육비를 넣으면 적자인 가구, 첫해만 흑자인 가구', () => {
  it('첫해가 흑자여도 뒤에 적자가 나면 그 연도를 판정에 넣는다', () => {
    const v = 판정(고객.household, '반전세');
    expect(v.C!.첫해월여유).toBeGreaterThan(0);
    expect(v.C!.적자연도.length).toBeGreaterThan(0);
    // 첫해 흑자를 근거로 「유지 가능」이라고만 적지 않는다
    expect(v.이유.join(' ')).toContain('음수');
  });

  it('양육비를 크게 넣으면 누적이 깎여 예산 초과로 바뀐다', () => {
    const 비싼양육 = householdFromPersona({ ...defaultInput, 자녀월양육비: 6_000_000 });
    const v = 판정(비싼양육, '반전세');
    expect(v.종합).toBe<판정코드>('예산초과');
    expect(v.C!.최저누적).toBeLessThan(0);
  });

  it('양육비를 올리면 10년 유지 가능 금액이 줄어든다 — 양육비가 판정에 들어간다', () => {
    const 기본 = 판정(고객.household, '반전세');
    const 더비싼양육 = householdFromPersona({ ...defaultInput, 자녀월양육비: 1_500_000 });
    const v = 판정(더비싼양육, '반전세');
    expect(v.C!.지속가능월액).toBeLessThan(기본.C!.지속가능월액);
  });

  it('자녀가 없는 가구에는 양육비가 생기지 않는다 (5절)', () => {
    // T1 은 20세 솔로 가구다 — 예시 고객의 양육비가 따라붙지 않아야 한다.
    const plan = calculateHouseholdPlan({
      clientId: T1.id,
      household: T1.household,
      goals: T1.goals,
      settings: defaultSettings(),
      오늘,
    });
    expect(plan.input.자녀수).toBe(0);
    expect(plan.cashflow.결과.공통.every(c => c.양육비 === 0)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 5·6. 노후 적립 (10절 5·6)
// ---------------------------------------------------------------------------

describe('10절 5·6 — 노후 적립 부족을 숨기지 않는다', () => {
  it('필요 적립액·가능 적립액·부족액을 모두 돌려준다', () => {
    const v = 판정(고객.household, '반전세');
    const 노후 = v.C!.노후;
    expect(노후.필요월적립).not.toBeNull();
    expect(노후.가능월적립).not.toBeNull();
    expect(노후.부족월적립).not.toBeNull();
    // 필요 = 가능 + 부족
    expect(노후.필요월적립).toBe((노후.가능월적립 ?? 0) + (노후.부족월적립 ?? 0));
  });

  it('적립 여력이 없으면 노후를 「충족」으로 적지 않는다', () => {
    const v = 판정(고객.household, '전세');
    expect(v.C!.지속가능월액).toBe(0);
    expect(v.C!.노후.충족).toBe(false);
    expect(v.C!.노후.근거).toContain('적립액이 없어');
  });

  it('지표로도 필요·가능·부족 적립액을 내려보낸다', () => {
    const plan = 계산(고객.household);
    for (const id of [
      'retirement.required_monthly_saving',
      'retirement.possible_monthly_saving',
      'retirement.saving_shortfall',
    ]) {
      expect(plan.metrics.some(m => m.metricId === id), id).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// 7. 둘 다 충분한 가구 (10절 7)
// ---------------------------------------------------------------------------

describe('10절 7 — 초기자금과 월 예산이 모두 충분한 가구', () => {
  it('근거와 조건을 함께 적으며 유지 가능으로 판정한다', () => {
    const v = 판정(고객.household, '월세');
    expect(v.종합).toBe<판정코드>('유지가능');
    expect(판정수준[v.종합]).toBe('가능');
    // 「충분합니다」로 끝내지 않는다 — 월 부담·소득 대비·유지 가능 금액을 적는다
    expect(v.이유[0]).toContain('월 주거비');
    expect(v.이유[0]).toContain('10년 내내 낼 수 있는 금액');
  });
});

// ---------------------------------------------------------------------------
// 8. 일부 미입력 (10절 8)
// ---------------------------------------------------------------------------

describe('10절 8 — 소득·연금·대출 정보 일부가 미입력', () => {
  it('예시값으로 채우지 않고 「입력 필요」로 둔다', () => {
    const plan = calculateHouseholdPlan({
      clientId: 'EMPTY',
      household: 빈가구({ householdType: 'single' }),
      goals: defaultGoals(),
      settings: defaultSettings(),
      오늘,
    });
    for (const key of ['전세', '반전세', '월세', '매수'] as ScenarioKey[]) {
      expect(plan.feasibility.시나리오[key].종합, key).toBe<판정코드>('입력필요');
    }
    expect(plan.feasibility.선택판정.이유.join(' ')).toContain('값을 만들어 채우지 않습니다');
    expect(plan.feasibility.실행가능안).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 9. 가구 종류별 (10절 9)
// ---------------------------------------------------------------------------

describe('10절 9 — 솔로·프리랜서·외벌이·은퇴 가구', () => {
  for (const 가구 of [T1, T2, T3, T8]) {
    it(`${가구.id} ${가구.이름} — 판정이 네 상태 중 하나로 나온다`, () => {
      const plan = calculateHouseholdPlan({
        clientId: 가구.id,
        household: 가구.household,
        goals: 가구.goals,
        settings: defaultSettings(),
        오늘,
      });
      for (const key of ['전세', '반전세', '월세', '매수'] as ScenarioKey[]) {
        const v = plan.feasibility.시나리오[key];
        expect(['입력필요', '자금부족', '예산초과', '대출확인필요', '유지가능'], `${가구.id} ${key}`).toContain(v.종합);
        // 판정이 「유지 가능」이면 반드시 이유가 붙는다
        if (v.종합 === '유지가능') expect(v.이유.length, `${가구.id} ${key}`).toBeGreaterThan(0);
        // 불가 판정은 확정할 수 없다
        if (v.종합 === '자금부족' || v.종합 === '예산초과') expect(v.실행가능).toBe(false);
      }
    });
  }
});

// ---------------------------------------------------------------------------
// 10. 반전세 신용대출 (10절 10 · 2절 마지막 확인 항목)
// ---------------------------------------------------------------------------

describe('10절 10 — 반전세에 신용대출이 필요한 경우', () => {
  // 반전세 보증금을 자기자금 + HUG 한도보다 크게 잡으면 신용대출이 생긴다.
  const p = { ...defaultInput, 반전세보증금: 600_000_000 };

  it('조달에 신용대출이 생긴다', () => {
    expect(주거조달(p).반전세.신용대출).toBeGreaterThan(0);
  });

  it('현금흐름에도 같은 상환이 들어간다 — 전에는 전세에서만 뺐다', () => {
    const cf = 현금흐름(p);
    const 첫해 = cf.시나리오.반전세.연도별[0]!;
    expect(첫해.신용대출원리금).toBeGreaterThan(0);
    expect(첫해.신용대출원리금).toBeCloseTo(주거조달(p).반전세.신용대출월원리금 * 12, 6);
  });

  it('부채 잔액에도 신용대출 잔액이 남는다', () => {
    const cf = 현금흐름(p);
    const 첫해 = cf.시나리오.반전세.연도별[0]!;
    expect(첫해.부채잔액).toBeGreaterThan(주거조달(p).반전세.주대출실행액);
  });

  it('전세대출과 신용대출을 함께 받는 가정은 「대출 조건 확인 필요」로 표시한다', () => {
    const v = 판정(householdFromPersona(p), '반전세');
    expect(v.B.동시최대가정).toBe(true);
    expect(v.B.확인필요).toBe(true);
    expect(v.B.사유.join(' ')).toContain('동시에 한도까지');
  });

  it('추정 대출액은 「실행액」이라고 부르지 않는다', () => {
    const v = 판정(householdFromPersona(p), '반전세');
    for (const it of v.B.항목) {
      expect(it.이름).toContain('추정');
      expect(it.확인상태).not.toBe('확인됨');
    }
  });
});

// ---------------------------------------------------------------------------
// 11. 주거안 변경 — 모든 화면이 같은 판정을 읽는다 (10절 11)
// ---------------------------------------------------------------------------

describe('10절 11 — 주거안을 바꾸면 판정·FAQ·경고가 같이 바뀐다', () => {
  it('선택안에 따라 선택판정과 재검토 여부가 함께 움직인다', () => {
    const 월세plan = 계산(고객.household, { selected: '월세' });
    const 전세plan = 계산(고객.household, { selected: '전세' });
    expect(월세plan.feasibility.선택판정.종합).toBe<판정코드>('유지가능');
    expect(월세plan.feasibility.재검토필요).toBe(false);
    expect(전세plan.feasibility.선택판정.종합).toBe<판정코드>('예산초과');
    expect(전세plan.feasibility.재검토필요).toBe(true);
  });

  it('FAQ 주거 비교 답이 같은 판정 문구를 쓴다', async () => {
    const { faq답 } = await import('../household/faq');
    const plan = 계산(고객.household, { selected: '전세' });
    const f5 = faq답(plan, 'F5')!;
    const 글 = f5.본문.join(' ');
    expect(글).toContain(판정라벨['예산초과']);
    expect(글).toContain('실행안으로 확정할 수 없습니다');
  });

  it('AI 에 넘기는 사실에 판정과 「추천 금지」 규칙이 들어간다', async () => {
    const { 사실컨텍스트 } = await import('../advisor-facts');
    const ctx = 사실컨텍스트(계산(고객.household, { selected: '전세' })) as Record<string, unknown>;
    expect(String(ctx['판정규칙'])).toContain('추천하거나 실행 가능하다고 설명하지 마세요');
    const f = ctx['실행가능성'] as { 선택한안판정: string; 재검토필요: boolean };
    expect(f.선택한안판정).toBe('예산초과');
    expect(f.재검토필요).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 4절 — 카드와 현금흐름이 같은 조건·같은 연도를 쓴다
// ---------------------------------------------------------------------------

describe('4절 — 카드 월 부담 = 현금흐름 첫해 월 부담', () => {
  for (const key of ['전세', '반전세', '월세'] as const) {
    it(`${key} — 두 값이 같다`, () => {
      const plan = 계산(고객.household);
      const v = plan.feasibility.시나리오[key];
      const 첫해 = plan.cashflow.결과.시나리오[key].연도별[0]!;
      expect(v.C!.월주거비).toBe(Math.round(첫해.주거비합계 / 12));
      // 조달 카드의 월 부담과도 같다 (반올림 차이만 허용)
      expect(Math.abs(v.C!.월주거비 - Math.round(plan.housing.조달[key].월주거비합계))).toBeLessThanOrEqual(1);
    });
  }

  it('소득 대비 비율은 설계 시작 연도의 세후 월소득 기준이다', () => {
    const plan = 계산(고객.household);
    const v = plan.feasibility.시나리오['반전세'];
    expect(v.C!.세후월소득).toBe(plan.allocation.보기.예산.세후월소득);
    expect(v.C!.소득대비).toBeCloseTo(v.C!.월주거비 / v.C!.세후월소득, 10);
  });
});

// ---------------------------------------------------------------------------
// 8절 — 추정 임대료와 직접 입력 구분
// ---------------------------------------------------------------------------

describe('8절 — 전세보증금·월세는 직접 입력이 먼저다', () => {
  it('직접 입력한 전세보증금이 그대로 쓰인다', async () => {
    const { personaFromHousehold, 임대조건출처 } = await import('../household/project');
    const 가구: HouseholdPlanInput = {
      ...고객.household,
      housing: { ...고객.household.housing, 전세보증금: 500_000_000 },
    };
    const p = personaFromHousehold(가구);
    expect(p.희망매매가 * p.전세가율).toBeCloseTo(500_000_000, 0);
    expect(임대조건출처(가구).전세).toBe('직접입력');
  });

  it('직접 입력한 월세가 그대로 쓰인다', async () => {
    const { personaFromHousehold, 임대조건출처 } = await import('../household/project');
    const 가구: HouseholdPlanInput = {
      ...고객.household,
      housing: { ...고객.household.housing, 월세: 1_200_000 },
    };
    const p = personaFromHousehold(가구);
    expect(주거조달(p).반전세.월세).toBeCloseTo(1_200_000, 0);
    expect(임대조건출처(가구).월세).toBe('직접입력');
  });

  it('비워 두면 추정으로 표시한다 — 김OO 기본값은 추정이다', async () => {
    const { 임대조건출처 } = await import('../household/project');
    expect(임대조건출처(고객.household)).toEqual({ 전세: '추정', 월세: '추정' });
  });
});
