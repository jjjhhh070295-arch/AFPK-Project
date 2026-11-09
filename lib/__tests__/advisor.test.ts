/**
 * AI 상담(규칙 기반) 고객별 동작 테스트.
 *
 * 지키는 것
 *   1. 김OO 부부 답변 10개 **스냅샷 유지** — 문장이 바뀌면 테스트가 깨진다.
 *   2. 새 고객 3명 시나리오에서 **하드코딩 문장 0건**.
 *   3. 의미 없는 질문은 목록에서 빠지고 이유가 붙는다.
 *   4. 데이터가 없으면 지어내지 않고 입력을 요청한다.
 *   5. 「현금흐름 반영 전」 목표는 정직하게 알린다.
 *   6. 매수 답변에 토허제 판정이 반영된다.
 *
 * 점검 기록: `docs/ADVISOR-AUDIT.md`
 */

import { describe, expect, it } from 'vitest';

import { ruleBasedAdvisor, 사전질문, type AdvisorContext } from '../advisor';
import { defaultInput } from '../data/persona';
import { defaultGoals, sampleGoals, type FinancialGoal } from '../goals';
import { 테스트고객들, 고객1_자녀없음, 고객2_자녀하나_월세, 고객3_고소득 } from './advisor-clients';

const 오늘 = new Date('2026-11-09T00:00:00+09:00');

/** 김OO 부부 */
const 김OO: AdvisorContext = {
  input: defaultInput,
  goals: sampleGoals(defaultInput),
  selected: '반전세',
  오늘,
};

const ctx = (c: (typeof 테스트고객들)[number]): AdvisorContext => ({
  input: c.input,
  goals: c.goals,
  selected: c.selected,
  오늘,
});

/** 답변 전체를 한 문자열로 — 문장 검사용 */
const 전문 = (c: AdvisorContext, id: string) =>
  (ruleBasedAdvisor.답하기(id, c)?.본문 ?? []).join(' ');

const 모든답변 = (c: AdvisorContext) =>
  ruleBasedAdvisor.질문목록(c).map(q => q.answer(c));

// ---------------------------------------------------------------------------
// 1. 김OO 부부 스냅샷
// ---------------------------------------------------------------------------

describe('김OO 부부 답변 스냅샷', () => {
  it('질문 목록이 그대로다', () => {
    // 선택 목표에 '반영 전' 목표가 없으므로 Q11 은 빠진다.
    expect(ruleBasedAdvisor.질문목록(김OO).map(q => q.id)).toEqual([
      'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10',
    ]);
  });

  it('답변 10개 본문·근거가 그대로다', () => {
    const 결과 = ruleBasedAdvisor.질문목록(김OO).map(q => ({
      id: q.id,
      본문: q.answer(김OO).본문,
      근거: q.answer(김OO).근거,
    }));
    expect(결과).toMatchSnapshot();
  });

  it('핵심 수치가 답변에 그대로 인용된다', () => {
    expect(전문(김OO, 'Q1')).toContain('2031년');
    expect(전문(김OO, 'Q2')).toContain('8억 6,090만 원');
    expect(전문(김OO, 'Q10')).toContain('1억 1,746만 원');
  });

  it('매수 답변에 토허제 안내가 붙는다 — 금액·판정은 그대로', () => {
    const q2 = 전문(김OO, 'Q2');
    expect(q2).toContain('토지거래허가구역');
    expect(q2).toContain('2년 실거주');
    // 기존 판정 문장은 유지된다
    expect(q2).toContain('지금 조건으로는 어렵습니다');
    expect(q2).toContain('8억 6,090만 원');
  });
});

// ---------------------------------------------------------------------------
// 2. 하드코딩 문장 0건
// ---------------------------------------------------------------------------

/**
 * 김OO 부부 전제로 박혀 있던 문장들. 다른 고객 답변에 나오면 하드코딩이다.
 * (`docs/ADVISOR-AUDIT.md` 요약표)
 */
const 금지문구: { 문구: string; 왜: string }[] = [
  { 문구: '아내가 7개월 육아휴직', 왜: '휴직 개월을 글에 박았다 (지금은 엔진이 계산)' },
  { 문구: '49,680,090', 왜: '아내 소득을 숫자로 박았다' },
  { 문구: '대졸·남·30~34세·100~299인', 왜: '회사 규모·학력을 박았다' },
  { 문구: 'SGI 전세대출 5억', 왜: '전세대출 금액을 박았다' },
  { 문구: '반전세 기준으로', 왜: '고객이 고른 주거안을 무시했다' },
  { 문구: '나머지 세 안은 30% 안팎', 왜: '비중을 글에 박았다' },
];

describe('새 고객 3명 — 하드코딩 문장 0건', () => {
  for (const 고객 of 테스트고객들) {
    describe(고객.이름, () => {
      const c = ctx(고객);

      it('금지 문구가 하나도 나오지 않는다', () => {
        const 전체 = 모든답변(c).flatMap(a => a.본문).join(' ');
        for (const { 문구, 왜 } of 금지문구) {
          expect(전체, `${문구} — ${왜}`).not.toContain(문구);
        }
      });

      it('undefined·NaN·null 이 글에 새지 않는다', () => {
        for (const a of 모든답변(c)) {
          for (const 줄 of a.본문) {
            expect(줄).not.toContain('undefined');
            expect(줄).not.toContain('NaN');
            expect(줄).not.toContain('null');
          }
          for (const g of a.근거) {
            expect(g.값).not.toContain('undefined');
            expect(g.값).not.toContain('NaN');
          }
        }
      });

      it('모든 답변에 본문과 근거가 있다', () => {
        for (const a of 모든답변(c)) {
          expect(a.본문.length).toBeGreaterThan(0);
          expect(a.근거.length).toBeGreaterThan(0);
        }
      });
    });
  }
});

// ---------------------------------------------------------------------------
// 3. 고객별 분기
// ---------------------------------------------------------------------------

describe('① 자녀 0명 · 증여 0원', () => {
  const c = ctx(고객1_자녀없음);

  it('출산 질문(Q6)과 증여 질문(Q3)이 목록에서 빠진다', () => {
    const ids = ruleBasedAdvisor.질문목록(c).map(q => q.id);
    expect(ids).not.toContain('Q6');
    expect(ids).not.toContain('Q3');
  });

  it('빠진 이유를 알려준다', () => {
    const 숨김 = ruleBasedAdvisor.숨긴질문(c);
    expect(숨김.find(x => x.질문.includes('아이를 낳으면'))?.이유).toContain('자녀 계획이 없어');
    expect(숨김.find(x => x.질문.includes('양가 증여'))?.이유).toContain('0원');
  });

  it('빠진 질문은 답하기로도 나오지 않는다', () => {
    expect(ruleBasedAdvisor.답하기('Q6', c)).toBeNull();
    expect(ruleBasedAdvisor.답하기('Q3', c)).toBeNull();
  });

  it('Q1 은 자녀가 없다는 사실을 반영한다', () => {
    expect(전문(c, 'Q1')).toContain('자녀 계획이 없어');
  });

  it('Q10 은 없는 축의금·증여·공제회를 말하지 않는다', () => {
    const q10 = 전문(c, 'Q10');
    expect(q10).not.toContain('축의금');
    expect(q10).not.toContain('양가 증여');
    expect(q10).toContain('유지할 청약저축·공제회 적립금은 없는');
  });
});

describe('② 자녀 1명 · 월세', () => {
  const c = ctx(고객2_자녀하나_월세);

  it('Q8 이 고객이 고른 월세 기준으로 답한다', () => {
    const q8 = 전문(c, 'Q8');
    expect(q8).toContain('월세안 기준');
    expect(q8).not.toContain('반전세 기준');
  });

  it('Q1 이 고른 월세안을 본다', () => {
    expect(전문(c, 'Q1')).toContain('월세안');
  });

  it('Q6 이 둘째를 말하지 않는다', () => {
    const q6 = 전문(c, 'Q6');
    expect(q6).not.toContain('둘째');
  });

  it('Q9 가 고른 안을 함께 알려준다', () => {
    expect(전문(c, 'Q9')).toContain('지금 고른 안은 월세');
  });
});

describe('③ 고소득 · 매수 가능', () => {
  const c = ctx(고객3_고소득);

  it('Q2 가 「어렵습니다」라고 하지 않는다 — 실제로 가능하다', () => {
    const q2 = 전문(c, 'Q2');
    expect(q2).not.toContain('어렵습니다');
    expect(q2).toContain('가능한 구조입니다');
  });

  it('Q5 가 고객의 회사 규모를 쓴다', () => {
    // 이 고객은 defaultInput 의 규모(100-299인)를 쓰지만 금액은 다르다
    expect(전문(c, 'Q5')).toContain('2억 5,000만 원');
  });
});

// ---------------------------------------------------------------------------
// 4. 데이터 부족 · 반영 전 목표
// ---------------------------------------------------------------------------

describe('데이터가 없으면 지어내지 않는다', () => {
  it('희망 주택 가격이 0이면 입력을 요청한다', () => {
    const c: AdvisorContext = {
      input: { ...defaultInput, 희망매매가: 0 },
      goals: sampleGoals(defaultInput),
      selected: '반전세',
      오늘,
    };
    const q2 = 전문(c, 'Q2');
    expect(q2).toContain('입력하면');
    expect(q2).toContain('지어내서 알려 드리지 않겠습니다');
  });

  it('통계에 없는 회사 규모면 비교하지 않고 안내한다', () => {
    const c: AdvisorContext = {
      input: { ...defaultInput, 남편회사규모: '300-499인' },
      goals: sampleGoals(defaultInput),
      selected: '반전세',
      오늘,
    };
    const q5 = 전문(c, 'Q5');
    expect(q5).toContain('찾지 못해');
    expect(q5).not.toContain('NaN');
  });
});

describe('현금흐름 반영 전 목표', () => {
  const 자동차포함: FinancialGoal[] = defaultGoals().map(g =>
    ['marriage', 'housing', 'vehicle'].includes(g.type) ? { ...g, selected: true } : g,
  );
  const c: AdvisorContext = { input: defaultInput, goals: 자동차포함, selected: '반전세', 오늘 };

  it('반영 전 목표가 있으면 Q11 이 생긴다', () => {
    expect(ruleBasedAdvisor.질문목록(c).map(q => q.id)).toContain('Q11');
  });

  it('계산에 들어가지 않았다고 정직하게 답한다', () => {
    const q11 = 전문(c, 'Q11');
    expect(q11).toContain('아직 계산에 반영되지 않은 목표');
    expect(q11).toContain('자동차');
    expect(q11).toContain('들어가 있지 않습니다');
  });

  it('반영 전 목표가 없으면 Q11 이 빠진다', () => {
    expect(ruleBasedAdvisor.질문목록(김OO).map(q => q.id)).not.toContain('Q11');
  });
});

describe('인터페이스', () => {
  it('질문 11개가 등록되어 있다', () => {
    expect(사전질문).toHaveLength(11);
    expect(new Set(사전질문.map(q => q.id)).size).toBe(11);
  });

  it('모든 질문에 해당 조건이 있으면 숨김이유도 있다', () => {
    for (const q of 사전질문) {
      if (q.해당) expect(q.숨김이유, `${q.id} 숨김이유 없음`).toBeDefined();
    }
  });

  it('모르는 id 는 null', () => {
    expect(ruleBasedAdvisor.답하기('Q99', 김OO)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 5. 고객이 다르면 문장도 달라진다 (하드코딩의 반대 증거)
// ---------------------------------------------------------------------------

describe('고객이 다르면 답변도 달라진다', () => {
  const 김 = 모든답변(김OO).flatMap(a => a.본문).join(' ');

  it('세 고객의 답변이 모두 김OO 부부와 다르다', () => {
    for (const 고객 of 테스트고객들) {
      const 다른 = 모든답변(ctx(고객)).flatMap(a => a.본문).join(' ');
      expect(다른, `${고객.이름} 답변이 김OO 부부와 같다`).not.toBe(김);
    }
  });

  it('고른 주거안이 Q1·Q8·Q9 문장에 반영된다', () => {
    const 월세고객 = ctx(고객2_자녀하나_월세);
    for (const id of ['Q1', 'Q8', 'Q9']) {
      expect(전문(월세고객, id), `${id} 에 월세가 안 나온다`).toContain('월세');
    }
    // 김OO 부부는 반전세를 골랐다
    expect(전문(김OO, 'Q8')).toContain('반전세안 기준');
  });

  it('자녀 수가 다르면 Q1 의 원인 설명이 달라진다', () => {
    const 무자녀 = 전문(ctx(고객1_자녀없음), 'Q1');
    const 한명 = 전문(ctx(고객2_자녀하나_월세), 'Q1');
    expect(무자녀).not.toBe(한명);
    expect(무자녀).toContain('자녀 계획이 없어');
    expect(한명).toContain('첫째 출산');
  });

  it('Q1 문장이 어색하게 이어지지 않는다', () => {
    for (const 고객 of [김OO, ...테스트고객들.map(ctx)]) {
      const q1 = 전문(고객, 'Q1');
      expect(q1).not.toContain('습니다이 겹칩니다');
      expect(q1).not.toContain('시기이 겹칩니다');
      expect(q1).not.toContain('  ');
    }
  });
});
