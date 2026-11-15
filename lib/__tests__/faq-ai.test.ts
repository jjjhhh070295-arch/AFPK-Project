/**
 * 5단계 게이트 — FAQ 와 AI 검증 (로드맵 A4 · 11쪽).
 *
 * 확인하는 것
 * - 11쪽이 허용한 **6개 질문만** 추천한다. 검증 불가 질문은 제외 목록에 이유와 함께 있다.
 * - 답은 전부 `PlanResult` 지표에서 나온다 — FAQ 와 리포트 수치가 일치한다.
 * - 필요한 입력이 없으면 **숫자를 만들지 않고** 누락 항목과 입력 구역을 알려 준다.
 * - AI 검증: 값이 맞아도 **다른 대상**으로 설명하면 폐기한다.
 * - 입력이 바뀌면 지난 답변을 「그때 조건」으로 분리한다.
 */

import { describe, expect, it } from 'vitest';

import { faq답, faq답들, faqList, 숨긴faq, 제외질문 } from '../household/faq';
import { 사실검증, 사실목록, 사실컨텍스트, 오래된기록, 최신인가, 토큰뽑기, type 대화기록 } from '../advisor-facts';
import { calculateHouseholdPlan, 지표찾기 } from '../household/plan-result';
import { sampleClient } from '../plan';
import { defaultGoals } from '../goals';
import { 빈가구 } from '../household/blank';

const 고객 = sampleClient();
const plan = calculateHouseholdPlan({
  clientId: 고객.id,
  household: 고객.household,
  goals: 고객.goals,
  settings: 고객.settings,
  allocation: 고객.allocation,
  오늘: new Date('2026-11-10T00:00:00Z'),
});

describe('FAQ — 상담 화면에 띄우는 5개 질문만', () => {
  it('목록이 5개다', () => {
    expect(faqList).toHaveLength(5);
    expect(faqList.map(f => f.id)).toEqual(['F1', 'F2', 'F3', 'F4', 'F5']);
  });

  it('배분 실행 가능 여부는 상담 질문에 없다 — 자산배분 화면이 보여 준다', () => {
    expect(faqList.map(f => f.질문)).not.toContain('이 배분안을 실행할 수 있나요?');
    expect(faqList.map(f => f.id as string)).not.toContain('F6');
  });

  it('11쪽이 적은 질문과 같다', () => {
    expect(faqList.map(f => f.질문)).toEqual([
      '이번 달 얼마를 저축할 수 있나요?',
      '우리 집 순자산은 얼마인가요?',
      '목표까지 매달 얼마가 필요하나요?',
      '은퇴 후 소득 공백이 있나요?',
      '현재 주거안과 다른 안은 얼마나 차이나나요?',
    ]);
  });

  it('검증할 수 없는 질문은 이유와 함께 제외한다', () => {
    const 글 = 제외질문.map(q => `${q.질문} ${q.이유}`).join(' ');
    expect(글).toContain('동년배');
    expect(글).toContain('주가');
    expect(글).toContain('증여');
    expect(글).toContain('승인');
    expect(글).toContain('정책');
    expect(제외질문.every(q => q.이유.length > 10)).toBe(true);
  });

  it('답변 수치가 지표와 같다 — FAQ 와 리포트가 어긋나지 않는다', () => {
    const f1 = faq답(plan, 'F1')!;
    expect(f1.상태).toBe('계산완료');
    const 첫해 = 지표찾기(plan, 'cashflow.monthly_surplus.first_year')!;
    expect(f1.인용.some(m => m.metricId === 첫해.metricId && m.값 === 첫해.값)).toBe(true);
    // 본문에 그 값의 만원 표기가 들어 있다
    expect(f1.본문.join(' ')).toContain('149.6만 원');
  });

  it('순자산 답변이 총자산 − 부채와 같다', () => {
    const f2 = faq답(plan, 'F2')!;
    expect(f2.상태).toBe('계산완료');
    const 순 = 지표찾기(plan, 'networth.net_worth')!.값;
    expect(순).toBe(plan.순자산.총자산 - plan.순자산.부채);
    expect(f2.본문.join(' ')).toContain('1억 4,200만 원');
  });

  it('은퇴 공백 답변이 구성원별 사건과 같다', () => {
    const f4 = faq답(plan, 'F4')!;
    const 글 = f4.본문.join(' ');
    for (const e of plan.retirement.사건) {
      if (e.은퇴연도 !== null) expect(글).toContain(String(e.은퇴연도));
    }
  });

  it('배분 실행 가능 여부 계산은 그대로 남아 있다 — 자산배분 화면이 쓴다', () => {
    // 상담 FAQ 에서는 뺐지만 `allocation` 의 값과 판정은 바뀌지 않았다.
    const 합계 = plan.allocation.보기.항목.reduce((s, it) => s + plan.allocation.보기.금액[it.키], 0);
    expect(합계).toBeLessThanOrEqual(plan.allocation.보기.예산.배분가능액);
    expect(plan.allocation.보기.예산.배분가능액).toBeGreaterThan(0);
  });

  it('모든 답변에 인용 지표가 붙는다', () => {
    for (const a of faq답들(plan)) {
      if (a.상태 !== '계산완료') continue;
      expect(a.인용.length, a.id).toBeGreaterThan(0);
      for (const m of a.인용) {
        expect(m.단위).toBeTruthy();
        expect(m.기간).toBeTruthy();
        expect(m.inputVersion).toBe(plan.inputVersion);
      }
    }
  });
});

describe('FAQ — 입력이 없으면 숫자를 만들지 않는다', () => {
  const 빈 = calculateHouseholdPlan({
    clientId: 'LP-EMPTY',
    household: 빈가구({ householdType: 'single' }),
    goals: defaultGoals(),
    settings: 고객.settings,
  });

  it('목표를 고르지 않으면 목표 질문을 목록에서 뺀다', () => {
    const ids = faq답들(빈).map(a => a.id);
    expect(ids).not.toContain('F3');
    expect(숨긴faq(빈).some(q => q.질문.includes('목표까지'))).toBe(true);
  });

  it('은퇴 입력이 없으면 누락 항목을 알려 준다', () => {
    const f4 = faq답(빈, 'F4')!;
    expect(f4.상태).toBe('입력필요');
    expect(f4.누락.length).toBeGreaterThan(0);
    expect(f4.본문[0]).toContain('값을 만들어 답하지 않습니다');
    // 입력 구역을 알려 준다
    expect(f4.누락[0]!.구역).toBe('members');
  });

  it('입력 필요 상태에서는 인용 지표가 없다', () => {
    expect(faq답(빈, 'F4')!.인용).toEqual([]);
  });
});

describe('AI 검증 — 같은 대상의 사실과 맞춰 본다', () => {
  const 사실들 = 사실목록(plan);

  it('사실마다 metricId·대상·단위·기간·시나리오·기준일이 붙는다', () => {
    expect(사실들.length).toBeGreaterThan(20);
    for (const f of 사실들) {
      expect(f.metricId).toBeTruthy();
      expect(f.대상).toBeTruthy();
      expect(f.단위).toBeTruthy();
      expect(f.기간).toBeTruthy();
      expect(f.scenarioId).toBeTruthy();
      expect(f.기준일).toBe('2026-10-28');
      expect(f.표기.length).toBeGreaterThan(0);
    }
  });

  it('컨텍스트에 개인 식별 정보를 넣지 않는다', () => {
    const 글 = JSON.stringify(사실컨텍스트(plan));
    expect(글).not.toContain(고객.name);
    expect(글).not.toContain(고객.id);
  });

  it('맞는 값을 맞는 대상으로 쓰면 통과한다', () => {
    const 월여유 = 사실들.find(f => f.metricId === 'cashflow.monthly_surplus.first_year')!;
    const 답변 = `첫해 월 여유자금은 ${월여유.값.toLocaleString('ko-KR')}원입니다.`;
    const r = 사실검증(답변, 사실들);
    if (!r.ok) throw new Error(`폐기됨: ${r.사유}`);
    expect(r.ok).toBe(true);
  });

  it('값이 없는 숫자는 폐기한다', () => {
    const r = 사실검증('첫해 월 여유자금은 9,999,999원입니다.', 사실들);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.값불일치).toContain('9999999원');
  });

  it('값은 맞지만 다른 대상으로 설명하면 폐기한다', () => {
    // 은퇴 시점 자산 금액을 「연금 월 수령액」이라고 설명한다
    const 자산 = 사실들.find(f => f.metricId === 'retirement.assets_at_retirement')!;
    const 답변 = `배우자의 월 연금 수령액은 ${자산.값.toLocaleString('ko-KR')}원입니다.`;
    const r = 사실검증(답변, 사실들);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.대상불일치.length).toBeGreaterThan(0);
      expect(r.대상불일치[0]!.맞는사실.join(' ')).toContain('은퇴 시점 자산');
    }
  });

  it('숫자가 있다는 이유만으로 통과시키지 않는다', () => {
    // 같은 금액이 다른 지표에 있어도, 그 문장이 가리키는 대상과 맞아야 한다
    const 총자산 = 사실들.find(f => f.metricId === 'networth.total_assets')!;
    const 틀린답 = `개인연금 추천 배분은 ${총자산.값.toLocaleString('ko-KR')}원입니다.`;
    expect(사실검증(틀린답, 사실들).ok).toBe(false);
    const 맞는답 = `총자산은 ${총자산.값.toLocaleString('ko-KR')}원입니다.`;
    expect(사실검증(맞는답, 사실들).ok).toBe(true);
  });

  it('문장 단위로 본다 — 다른 문장의 낱말로 통과시키지 않는다', () => {
    const 자산 = 사실들.find(f => f.metricId === 'retirement.assets_at_retirement')!;
    const 답변 = `은퇴 시점 자산을 보겠습니다. 배우자 연금은 ${자산.값.toLocaleString('ko-KR')}원입니다.`;
    expect(사실검증(답변, 사실들).ok).toBe(false);
  });

  it('토큰을 문장과 함께 뽑는다', () => {
    const r = 토큰뽑기('첫해는 149.6만 원입니다. 2031년이 가장 낮습니다. 비율은 52.9%입니다.');
    expect(r.map(t => t.종류)).toEqual(['금액', '연도', '비율']);
    expect(r[1]!.문장).toContain('2031년');
  });

  it('제도 설명 상수는 추가 허용으로 통과시킨다', () => {
    const r = 사실검증('실거주 의무는 2년입니다.', 사실들, new Set(['2년']));
    expect(r.ok).toBe(true);
  });
});

describe('대화 기록 — 입력이 바뀌면 그때 조건으로 분리한다', () => {
  const 기록: 대화전역 = {
    질문: '전세로 가면 언제 가장 힘들어요?',
    답변: '2031년입니다.',
    inputVersion: plan.inputVersion,
    policyVersion: plan.policyVersion,
    기준일: plan.asOfDate,
    scenarioId: plan.scenarioId,
    모델: 'test',
    검증: '통과',
    시각: '2026-11-10T00:00:00.000Z',
  };

  it('같은 조건이면 최신이다', () => {
    expect(최신인가(기록, plan)).toBe(true);
    expect(오래된기록([기록], plan)).toEqual([]);
  });

  it('입력이 바뀌면 최신이 아니다', () => {
    const 바뀐 = calculateHouseholdPlan({
      clientId: 고객.id,
      household: { ...고객.household, 월생활비직접: 3_000_000 },
      goals: 고객.goals,
      settings: 고객.settings,
      allocation: 고객.allocation,
    });
    expect(바뀐.inputVersion).not.toBe(plan.inputVersion);
    expect(최신인가(기록, 바뀐)).toBe(false);
    expect(오래된기록([기록], 바뀐)).toHaveLength(1);
  });

  it('주거안을 바꿔도 최신이 아니다', () => {
    const 바뀐 = calculateHouseholdPlan({
      clientId: 고객.id,
      household: 고객.household,
      goals: 고객.goals,
      settings: { ...고객.settings, selected: '월세' },
      allocation: 고객.allocation,
    });
    expect(최신인가(기록, 바뀐)).toBe(false);
  });
});

type 대화전역 = 대화기록;
