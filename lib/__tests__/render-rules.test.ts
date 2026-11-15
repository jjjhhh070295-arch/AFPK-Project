/**
 * 화면 표기 규칙 — 내장 브라우저 점검에서 나온 결함의 재발 방지.
 *
 * 1. 화면 번호 1~7 이 중복되지 않는다 (실행·점검과 자산배분이 둘 다 STEP 5 였다).
 * 2. 답변·경고 문구에 **마크다운 별표가 그대로 보이지 않는다.**
 * 3. 사실 표의 금액이 **만원 단위 공통 formatter** 를 쓴다 (「1,495,996 원/월」이었다).
 * 4. FAQ 출처는 **그 답이 실제로 쓴 값의 출처만** 담는다 (저축 질문에 전세대출
 *    블로그 링크가 붙었다).
 * 5. 신생아 특례 출처·규정 행이 어디에도 남아 있지 않다.
 * 6. 월 양육비 우선순위: 자녀별 입력 > 재무목표 직접 설정 > 연령별 표.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { steps } from '../../components/screens/previewData';
import { 레거시순서, stepFromParam } from '../steps';
import { 강조뗀글, 강조조각 } from '../format';
import { faq답들, faqList, 제외질문 } from '../household/faq';
import { calculateHouseholdPlan, 지표표시 } from '../household/plan-result';
import { ruleBasedAdvisor, 사전질문 } from '../advisor';
import { sampleClient, 입력만들기 } from '../plan';
import { defaultInput } from '../data/persona';
import { sources } from '../data/sources';
import { regulations } from '../data/regulations';
import { 연양육비 } from '../calc/cashflow';
import { householdFromPersona, personaFromHousehold } from '../household/project';
import {
  applyChildcareAverage,
  applyGoalsToInput,
  findGoal,
  sampleGoals,
  updateGoal,
  영유아월양육비참고값,
  type FinancialGoal,
} from '../goals';
import { formatKRW } from '../format';
import { 만원라벨, 만원표시 } from '../money';

const 고객 = sampleClient();
const plan = calculateHouseholdPlan({
  clientId: 고객.id,
  household: 고객.household,
  goals: 고객.goals,
  settings: 고객.settings,
  allocation: 고객.allocation,
  오늘: new Date('2026-11-14T00:00:00Z'),
});

// ---------------------------------------------------------------------------
// 1. 화면 번호
// ---------------------------------------------------------------------------

describe('화면 번호 1~7', () => {
  it('번호가 중복되지 않고 1부터 연속이다', () => {
    const 번호 = steps.map(s => s.단계);
    expect(번호).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(new Set(번호).size).toBe(번호.length);
  });

  it('eyebrow 의 STEP 번호가 화면 번호와 같다', () => {
    for (const s of steps) {
      expect(s.eyebrow, s.키).toMatch(new RegExp(`^STEP ${s.단계} `));
    }
  });

  it('재무설계 6단계 매핑은 1~6 안에 있고 순서가 뒤집히지 않는다', () => {
    const afpk = steps.map(s => s.재무설계단계);
    expect(Math.min(...afpk)).toBe(1);
    expect(Math.max(...afpk)).toBe(6);
    for (let i = 1; i < afpk.length; i++) expect(afpk[i]!).toBeGreaterThanOrEqual(afpk[i - 1]!);
    // 자산배분은 「실행」 단계에 속한다
    expect(steps.find(s => s.키 === 'allocation')!.재무설계단계).toBe(5);
    expect(steps.find(s => s.키 === 'execution')!.재무설계단계).toBe(5);
  });

  it('`?step=` 기존 링크는 그대로다 — 표시 번호를 바꿔도 깨지지 않는다', () => {
    expect(레거시순서.indexOf('report')).toBe(5);
    expect(레거시순서.indexOf('allocation')).toBe(6);
    expect(steps[stepFromParam('5')]!.키).toBe('report');
    expect(steps[stepFromParam('6')]!.키).toBe('allocation');
    expect(steps[stepFromParam('1')]!.키).toBe('info');
  });
});

// ---------------------------------------------------------------------------
// 2. 마크다운 별표
// ---------------------------------------------------------------------------

describe('답변·경고에 별표가 보이지 않는다', () => {
  it('강조조각이 별표를 떼고 강조 여부로 바꾼다', () => {
    expect(강조조각('매달 **79.8만 원** 입니다')).toEqual([
      { 글: '매달 ', 강조: false },
      { 글: '79.8만 원', 강조: true },
      { 글: ' 입니다', 강조: false },
    ]);
    expect(강조뗀글('매달 **79.8만 원** 입니다')).toBe('매달 79.8만 원 입니다');
  });

  it('짝이 없는 별표도 화면에 남기지 않는다', () => {
    expect(강조뗀글('**열렸지만 닫히지 않음')).toBe('열렸지만 닫히지 않음');
    expect(강조뗀글('별표 **하나')).toBe('별표 하나');
    expect(강조뗀글('')).toBe('');
  });

  it('FAQ 6개 답변에 별표가 남지 않는다', () => {
    for (const a of faq답들(plan)) {
      for (const 줄 of a.본문) {
        expect(강조뗀글(줄), `${a.id}: ${줄}`).not.toContain('*');
      }
    }
  });

  it('PlanResult 경고 문구에 별표가 남지 않는다', () => {
    for (const w of plan.warnings) {
      expect(강조뗀글(w.문구), w.code).not.toContain('*');
    }
  });

  it('자산배분 주의·안내 문구에도 별표가 남지 않는다', () => {
    const 보기 = plan.allocation.보기;
    const 문구들 = [
      ...보기.주의,
      ...보기.안전.주의,
      ...보기.포트폴리오.지표.주의,
      ...보기.항목.map(it => it.안내 ?? ''),
      ...plan.allocation.리포트.미충족.map(m => m.설명),
      ...plan.allocation.노후연결.주의,
    ];
    for (const 줄 of 문구들) {
      expect(강조뗀글(줄), 줄.slice(0, 40)).not.toContain('*');
    }
  });

  it('규칙 기반 답변에도 별표가 남지 않는다', () => {
    const ctx = { input: defaultInput, goals: 고객.goals, selected: '반전세' as const };
    for (const q of 사전질문) {
      const a = q.answer(ctx);
      for (const 줄 of [...a.본문, ...a.근거.map(g => `${g.라벨} ${g.값}`)]) {
        expect(강조뗀글(줄), q.id).not.toContain('*');
      }
    }
    for (const q of ruleBasedAdvisor.질문목록(ctx)) {
      expect(강조뗀글(q.질문)).not.toContain('*');
    }
  });
});

// ---------------------------------------------------------------------------
// 3. 사실 표의 금액 표기
// ---------------------------------------------------------------------------

describe('사실 표는 만원 단위 공통 formatter 를 쓴다', () => {
  it('금액 지표가 만원으로 보인다 — 원 단위가 아니다', () => {
    const m = plan.metrics.find(x => x.metricId === 'cashflow.monthly_surplus.first_year' && x.scenarioId === '반전세')!;
    expect(m.값).toBe(1_495_996);
    expect(지표표시(m)).toBe('149.6만원 (월)');
    expect(지표표시(m)).not.toContain('1,495,996');
  });

  it('단위마다 맞는 표기를 쓴다', () => {
    const 표기 = (id: string) => {
      const m = plan.metrics.find(x => x.metricId === id)!;
      return { 단위: m.단위, 글: 지표표시(m) };
    };
    expect(표기('networth.net_worth').글).toBe(만원라벨(142_000_000));
    expect(표기('cashflow.monthly_surplus.min_year').글).toBe('2031년');
    expect(표기('cashflow.deficit_years').글).toBe('2건');
    expect(표기('retirement.depletion_age').글).toBe('미입력');
  });

  it('모든 금액 지표 표기에 「원」 단위 긴 숫자가 남지 않는다', () => {
    for (const m of plan.metrics) {
      if (m.단위 !== '원' && m.단위 !== '원/월' && m.단위 !== '원/년') continue;
      if (m.값 === null) continue;
      // 1,495,996 처럼 쉼표 세 묶음 이상이 나오면 원 단위 표기다
      expect(지표표시(m), m.metricId).not.toMatch(/\d{1,3}(,\d{3}){2,}/);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. FAQ 출처
// ---------------------------------------------------------------------------

describe('FAQ 출처는 실제로 쓴 값의 출처만', () => {
  const 답들 = faq답들(plan);

  it('현금흐름·순자산·배분 질문에는 외부 출처를 달지 않는다', () => {
    for (const id of ['F1', 'F2', 'F3'] as const) {
      const a = 답들.find(x => x.id === id)!;
      expect(a.출처, id).toEqual([]);
      // 대신 계산 근거를 적는다
      expect(a.계산근거.length, id).toBeGreaterThan(0);
    }
  });

  it('전세대출 보증 비교 링크(S12·S13)가 저축 질문에 붙지 않는다', () => {
    const f1 = 답들.find(x => x.id === 'F1')!;
    expect(f1.출처).not.toContain('S12');
    expect(f1.출처).not.toContain('S13');
  });

  it('연금 공백 질문에는 연금 산식 출처를 단다', () => {
    const f4 = 답들.find(x => x.id === 'F4')!;
    expect(f4.출처).toContain('S30'); // 국민연금 산식
    expect(f4.출처).toContain('S32'); // 공무원연금 산식 (교원 상세 모드)
  });

  it('주거 비교 질문에는 대출 금리 출처만 단다', () => {
    const f5 = 답들.find(x => x.id === 'F5')!;
    expect(f5.출처).toEqual(['S19']);
  });

  it('모든 출처 id 가 출처 목록에 실제로 있다', () => {
    const 있는id = new Set(sources.map(s => s.id));
    for (const a of 답들) {
      for (const id of a.출처) expect(있는id.has(id), `${a.id} → ${id}`).toBe(true);
    }
  });

  it('계산하지 못한 질문에는 출처·계산근거를 달지 않는다', () => {
    const 빈 = calculateHouseholdPlan({
      clientId: 'X',
      household: { ...고객.household, members: [{ ...고객.household.members[0]!, 만나이: null, 은퇴나이: null }] },
      goals: 고객.goals,
      settings: 고객.settings,
    });
    const f4 = faq답들(빈).find(x => x.id === 'F4')!;
    expect(f4.상태).toBe('입력필요');
    expect(f4.출처).toEqual([]);
    expect(f4.계산근거).toEqual([]);
  });

  it('제외 질문은 추천 목록에 들어오지 않는다', () => {
    const 질문들 = faqList.map(f => f.질문);
    for (const q of 제외질문) expect(질문들).not.toContain(q.질문);
  });
});

// ---------------------------------------------------------------------------
// 4-1. 참고값 안내 금액 = 평균값 적용이 넣는 금액
// ---------------------------------------------------------------------------

describe('참고값 안내와 적용 금액이 같다', () => {
  it('양육비 참고값 안내가 80.7만원이다 — 81만 원이 아니다', () => {
    // formatKRW 는 만원 미만을 버려 807,000원을 「81만 원」으로 보여 줬다.
    expect(formatKRW(영유아월양육비참고값.금액)).toBe('81만 원');
    expect(만원라벨(영유아월양육비참고값.금액, '월')).toBe('80.7만원 (월)');
  });

  it('「평균값 적용」이 넣는 금액과 안내 금액이 같다', () => {
    let goals = sampleGoals(defaultInput);
    goals = updateGoal(goals, 'goal-childcare', applyChildcareAverage);
    const 자녀 = findGoal(goals, 'childcare')!;
    if (자녀.type !== 'childcare') throw new Error('타입 오류');
    expect(자녀.details.월양육비).toBe(영유아월양육비참고값.금액);
    expect(만원표시(자녀.details.월양육비)).toBe('80.7');
  });
});

// ---------------------------------------------------------------------------
// 5. 신생아 특례 잔존물
// ---------------------------------------------------------------------------

describe('신생아 특례가 출처·규정에 남아 있지 않다', () => {
  it('출처 목록에 특례 항목이 없다', () => {
    for (const s of sources) {
      expect(s.제목, s.id).not.toContain('신생아');
    }
    expect(sources.some(s => s.id === 'S15')).toBe(false);
  });

  it('규정 대조표에 특례 수단 행이 없다', () => {
    for (const r of regulations) {
      expect(r.수단, r.수단).not.toContain('신생아');
      expect(r.핵심내용 ?? '', r.수단).not.toContain('신생아');
    }
  });

  it('규정 행이 가리키는 출처 id 가 모두 존재한다', () => {
    const 있는id = new Set(sources.map(s => s.id));
    for (const r of regulations) {
      for (const id of r.출처 ?? []) expect(있는id.has(id), `${r.수단} → ${id}`).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// 6. 월 양육비 우선순위
// ---------------------------------------------------------------------------

describe('월 양육비 우선순위 — 자녀별 > 재무목표 > 연령별 표', () => {
  const 기준 = 연양육비(defaultInput, 2031);

  it('아무것도 입력하지 않으면 연령별 표를 쓴다', () => {
    expect(defaultInput.자녀월양육비).toBeNull();
    expect(기준).toBeGreaterThan(0);
  });

  it('재무목표의 직접 설정이 표를 대체한다', () => {
    let goals = sampleGoals(defaultInput);
    goals = updateGoal(goals, 'goal-childcare', g =>
      g.type === 'childcare'
        ? ({ ...g, details: { ...g.details, 월양육비직접설정: true, 월양육비: 500_000 } } as FinancialGoal)
        : g,
    );
    const input = applyGoalsToInput(defaultInput, goals);
    expect(input.자녀월양육비).toBe(500_000);
    expect(연양육비(input, 2031)).not.toBe(기준);
    // 자녀 2명 × 50만원 × 12개월에 물가(2031-2027=4년)를 얹은 값
    expect(연양육비(input, 2031)).toBeCloseTo(2 * 500_000 * 12 * Math.pow(1.02, 4), 0);
  });

  it('직접 설정을 켜지 않으면 금액이 있어도 쓰지 않는다', () => {
    let goals = sampleGoals(defaultInput);
    goals = updateGoal(goals, 'goal-childcare', g =>
      g.type === 'childcare'
        ? ({ ...g, details: { ...g.details, 월양육비직접설정: false, 월양육비: 500_000 } } as FinancialGoal)
        : g,
    );
    expect(applyGoalsToInput(defaultInput, goals).자녀월양육비).toBeNull();
  });

  it('자녀별 입력이 재무목표 설정보다 먼저다', () => {
    const h = householdFromPersona(defaultInput);
    const 자녀별 = {
      ...h,
      children: h.children.map(c => ({ ...c, 월양육비: 700_000 })),
      엔진보정: undefined,
    };
    let goals = sampleGoals(defaultInput);
    goals = updateGoal(goals, 'goal-childcare', g =>
      g.type === 'childcare'
        ? ({ ...g, details: { ...g.details, 월양육비직접설정: true, 월양육비: 500_000 } } as FinancialGoal)
        : g,
    );
    // 투영이 자녀별 값을 넣고, 목표 동기화는 그것을 덮지 않는다
    expect(personaFromHousehold(자녀별).자녀월양육비).toBe(700_000);
    expect(입력만들기(자녀별, goals).자녀월양육비).toBe(700_000);
  });

  it('자녀마다 다르면 가장 큰 값을 쓴다 — 비용을 낮추지 않는다', () => {
    const h = householdFromPersona(defaultInput);
    const 다름 = {
      ...h,
      children: h.children.map((c, i) => ({ ...c, 월양육비: i === 0 ? 400_000 : 900_000 })),
      엔진보정: undefined,
    };
    expect(personaFromHousehold(다름).자녀월양육비).toBe(900_000);
  });

  it('직접 입력값을 쓰면 「6세 금액 유지」 가정 경고가 사라진다', () => {
    const 직접 = { ...defaultInput, 자녀월양육비: 500_000 };
    const r = calculateHouseholdPlan({
      clientId: 'X',
      household: householdFromPersona(직접),
      goals: 고객.goals,
      settings: 고객.settings,
    });
    expect(r.warnings.some(w => w.code === 'children.cost_assumed')).toBe(false);
  });

  it('김OO 기본값은 영향을 받지 않는다', () => {
    expect(입력만들기(고객.household, 고객.goals).자녀월양육비).toBeNull();
    expect(연양육비(입력만들기(고객.household, 고객.goals), 2031)).toBe(기준);
  });
});

// ---------------------------------------------------------------------------
// 7. 상담 화면(1단계) 「계산 결과로 답할 수 있는 질문」 영역
//    — 질문 5개만, 답할 수 없는 질문 목록은 화면에서 뺐다
// ---------------------------------------------------------------------------

describe('상담 화면 질문 영역', () => {
  const Chat = readFileSync(resolve(__dirname, '../../components/screens/Chat.tsx'), 'utf8');
  const uiCss = readFileSync(resolve(__dirname, '../../components/ui/ui.module.css'), 'utf8');

  it('질문 버튼이 5개이고 요청받은 다섯 질문이다', () => {
    const 답들 = faq답들(plan);
    expect(답들).toHaveLength(5);
    expect(답들.map(a => a.질문)).toEqual([
      '이번 달 얼마를 저축할 수 있나요?',
      '우리 집 순자산은 얼마인가요?',
      '목표까지 매달 얼마가 필요하나요?',
      '은퇴 후 소득 공백이 있나요?',
      '현재 주거안과 다른 안은 얼마나 차이나나요?',
    ]);
  });

  it('답할 수 없는 질문 목록(취소선)을 화면에 그리지 않는다', () => {
    expect(Chat).not.toContain('제외질문');
    expect(Chat).not.toContain('숨긴faq');
    expect(Chat).not.toContain('hiddenQuestions');
    // 스타일도 남기지 않는다
    expect(uiCss).not.toContain('hiddenQuestions');
    // 제외 질문 문구가 화면 어디에도 없다
    for (const q of 제외질문) expect(Chat).not.toContain(q.질문);
  });

  it('배지 문항 수는 목록 길이에서 계산한다 — 하드코딩하지 않는다', () => {
    expect(Chat).toContain('{질문들.length}문항');
    expect(Chat).not.toMatch(/·\s*\d+문항/);
  });

  it('질문 버튼 줄은 한 줄로 두고 줄바꿈만 허용한다', () => {
    // s.chips = display:flex; flex-wrap:wrap
    const 버튼줄 = Chat.split('\n').find(l => l.includes('className={s.chips}'));
    expect(버튼줄).toBeDefined();
    const chips = readFileSync(resolve(__dirname, '../../components/preview/preview.module.css'), 'utf8');
    expect(chips).toContain('.chips{display:flex;flex-wrap:wrap');
  });

  it('자유 질문 입력칸은 버튼 줄 안이 아니라 답변 아래에 둔다', () => {
    const 줄들 = Chat.split('\n');
    const 버튼줄 = 줄들.findIndex(l => l.includes('className={s.chips}'));
    const 답변줄 = 줄들.findIndex(l => l.includes('{답 && ('));
    const 자유질문 = 줄들.findIndex(l => l.includes('<AdvisorAsk />'));
    expect(버튼줄).toBeGreaterThan(-1);
    expect(답변줄).toBeGreaterThan(버튼줄);
    expect(자유질문).toBeGreaterThan(답변줄);
  });

  it('배분 실행 가능 여부는 자산배분 화면이 계속 쓴다', () => {
    const Allocation = readFileSync(resolve(__dirname, '../../components/screens/Allocation.tsx'), 'utf8');
    expect(Allocation).toContain('배분가능액');
  });
});
