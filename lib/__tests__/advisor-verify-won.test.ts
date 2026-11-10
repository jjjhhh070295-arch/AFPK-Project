/**
 * 숫자 검증의 **원 단위 표기** 와 조사 선택.
 *
 * 실제 Gemini 호출에서 드러난 문제 두 가지를 고정한다.
 *   1. 답변이 `102,828원`처럼 원 단위로 쓰면, 컨텍스트에 그 값이 있어도 폐기됐다.
 *      허용 집합에 `102828`·`102,828` 은 있었지만 **원이 붙은 모양**이 없었다.
 *   2. 규칙 기반 답변이 「양육비이 겹치는 시기입니다」처럼 조사를 틀렸다.
 */

import { describe, expect, it } from 'vitest';

import { 답변검증, 허용집합만들기 } from '../advisor-verify';
import { 컨텍스트만들기 } from '../advisor-context';
import { ruleBasedAdvisor } from '../advisor';
import { formatEok, formatKRW, 받침있나, 조사, 와과이어붙이기 } from '../format';
import { defaultInput } from '../data/persona';
import { sampleClient } from '../plan';

const 고객 = sampleClient();
const 컨텍스트 = 컨텍스트만들기(고객);
const 집합 = 허용집합만들기(컨텍스트);

describe('원 단위로 쓴 금액도 통과한다', () => {
  it('전세안 현금흐름 숫자를 원 단위로 인용한 답변을 폐기하지 않는다', () => {
    const 답변 =
      '전세안은 2031년이 가장 힘듭니다. 첫해 월 여유는 102,828원이고 ' +
      '가장 낮은 해는 -3,658,683원, 10년 누적은 -8,029,839원입니다.';
    const r = 답변검증(답변, 집합);
    if (!r.ok) throw new Error(`폐기됨 — 어긋난값: ${r.어긋난값.join(', ')}`);
    expect(r.ok).toBe(true);
  });

  it('쉼표가 없어도 통과한다', () => {
    expect(답변검증('첫해 월 여유 102828원입니다.', 집합).ok).toBe(true);
  });

  it('부호를 떼고 써도 통과한다', () => {
    expect(답변검증('최저 3,658,683원 부족합니다.', 집합).ok).toBe(true);
  });

  it('값이 다르면 여전히 폐기한다 — 오차를 허용하지 않는다', () => {
    const r = 답변검증('첫해 월 여유는 102,829원입니다.', 집합);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.어긋난값).toContain('102829원');
  });

  it('반전세·월세 숫자도 원 단위로 통과한다', () => {
    expect(답변검증('반전세는 첫해 1,495,996원, 월세는 1,442,754원입니다.', 집합).ok).toBe(true);
  });

  it('만·억 표기도 그대로 통과한다', () => {
    // 우리 포맷 함수가 만드는 문자열을 그대로 쓴다 — 손으로 적으면 반올림이 어긋난다.
    const 누적 = 116_158_048; // 반전세 10년 누적 여유
    expect(답변검증(`10년 누적 여유는 ${formatKRW(누적)}입니다.`, 집합).ok).toBe(true);
    expect(답변검증(`10년 누적 여유는 ${formatEok(누적)}입니다.`, 집합).ok).toBe(true);
  });
});

describe('조사 선택', () => {
  it('받침을 바르게 가린다', () => {
    expect(받침있나('양육비')).toBe(false);
    expect(받침있나('신용대출')).toBe(true);
    expect(받침있나('상환')).toBe(true);
    // 숫자는 읽는 소리로 본다
    expect(받침있나('2031')).toBe(true);
    expect(받침있나('2')).toBe(false);
    // 숫자는 읽는 소리 기준이다 — 9는 「구」라서 받침이 없다
    expect(받침있나('9')).toBe(false);
    // 괄호·따옴표는 떼고 본다
    expect(받침있나('(2031)')).toBe(true);
  });

  it('이/가 를 받침에 맞춰 붙인다', () => {
    expect(조사('양육비', '이', '가')).toBe('양육비가');
    expect(조사('신용대출', '이', '가')).toBe('신용대출이');
  });

  it('과/와 로 이어 붙인다', () => {
    expect(와과이어붙이기(['육아휴직', '양육비'])).toBe('육아휴직과 양육비');
    expect(와과이어붙이기(['양육비', '신용대출'])).toBe('양육비와 신용대출');
    expect(와과이어붙이기(['양육비'])).toBe('양육비');
  });
});

describe('규칙 기반 답변의 조사', () => {
  const ctx = { input: defaultInput, goals: 고객.goals, selected: '반전세' as const };

  it('「양육비이」 같은 문장을 만들지 않는다', () => {
    const 답 = ruleBasedAdvisor.답하기('Q1', ctx);
    const 글 = (답?.본문 ?? []).join(' ');
    expect(글).not.toContain('양육비이');
    expect(글).toMatch(/양육비(가|와|과)/);
  });

  it('모든 질문의 답변에 깨진 조사가 없다', () => {
    const 금지 = ['양육비이 ', '휴직이 겹', '습니다이', '시기이', '상환이 겹치는 시기입니다 '];
    for (const q of ruleBasedAdvisor.질문목록(ctx)) {
      const 답 = ruleBasedAdvisor.답하기(q.id, ctx);
      const 글 = [...(답?.본문 ?? []), ...(답?.근거 ?? []).map((g) => `${g.라벨} ${g.값}`)].join(' ');
      for (const 말 of 금지) expect(글).not.toContain(말);
    }
  });
});
