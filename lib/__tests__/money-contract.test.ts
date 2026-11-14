/**
 * 4단계 게이트 — 10쪽 「만원 단위 입력 계약」 표 전부.
 *
 * | 입력/표시 | 내부 저장/검증 |
 * |---|---|
 * | 연봉 5,000 (만원·연) | 50,000,000원. 월 실수령액과 다른 필드 |
 * | 양육비 80.7 (만원·월) | 807,000원. 소수 4자리까지. 1만원 배수 제약 없음 |
 * | 미입력 / 0 / 잘못된 문자열 | null / 0 / 오류 — 세 경우를 구분 |
 * | 차트·비교·FAQ·리포트 | 같은 formatter. 반올림은 표시 단계에서만 |
 *
 * 그리고 14쪽 불변 조건: **80.7만원 입력 → 평균값 적용 → 저장 → 재진입 성공.**
 */

import { describe, expect, it } from 'vitest';

import { 만원라벨, 만원파싱, 만원표시, 만원을원으로 } from '../money';
import {
  applyChildcareAverage,
  applyMarriageAverage,
  canApplyChildcareAverage,
  findGoal,
  marriageTotal,
  sampleGoals,
  영유아월양육비참고값,
  결혼서비스참고값,
  updateGoal,
  type FinancialGoal,
} from '../goals';
import { defaultInput } from '../data/persona';
import { migrateStored, serialize } from '../client-migrate';
import { sampleClient, 입력만들기, 새고객만들기 } from '../plan';
import { 가구반영 } from '../household/sync';
import { 가구월생활비, 구성원연세전, 구성원연실수령 } from '../household/types';
import { formatKRW, formatMan } from '../format';
import { householdFromPersona } from '../household/project';

describe('10쪽 계약 — 연봉 5,000만원', () => {
  it('만원·연으로 입력하면 50,000,000원으로 저장된다', () => {
    const r = 만원파싱('5000');
    expect(r.값).toBe(50_000_000);
    expect(만원표시(50_000_000)).toBe('5000');
    expect(만원라벨(50_000_000, '연')).toBe('5,000만원 (연)');
  });

  it('월 실수령액과 다른 필드에 저장된다', () => {
    const h = householdFromPersona(defaultInput);
    const 조정 = 가구반영(h, { 남편세전연봉: 50_000_000 });
    const m = 조정.members[0]!;
    // 세전과 실수령이 서로 다른 칸이다
    expect(구성원연세전(m, 2027)).toBe(50_000_000);
    expect(m.incomes[0]!.gross).not.toBe(m.incomes[0]!.net);
  });
});

describe('10쪽 계약 — 양육비 80.7만원', () => {
  it('807,000원으로 정확히 왕복한다', () => {
    expect(만원파싱('80.7').값).toBe(807_000);
    expect(만원표시(807_000)).toBe('80.7');
    expect(영유아월양육비참고값.금액).toBe(807_000);
  });

  it('1만원 배수 제약이 없다 — 소수 4자리(=1원)까지', () => {
    expect(만원파싱('80.7001').값).toBe(807_001);
    expect(만원파싱('0.0001').값).toBe(1);
    // 저장값이 정수 원이다
    expect(Number.isInteger(만원파싱('80.7001').값)).toBe(true);
  });

  it('「평균값 적용」 → 저장 → 재진입이 성공한다 (14쪽 불변 조건)', () => {
    // 1. 평균값 적용 — 807,000원이 채워진다
    let goals = sampleGoals(defaultInput);
    const 자녀 = findGoal(goals, 'childcare')!;
    expect(canApplyChildcareAverage(자녀)).toBe(true);
    goals = updateGoal(goals, 자녀.id, applyChildcareAverage);
    const 적용후 = findGoal(goals, 'childcare')!;
    if (적용후.type !== 'childcare') throw new Error('타입 오류');
    expect(적용후.details.월양육비).toBe(807_000);

    // 2. 저장 — 입력칸에 보이는 문자열이 80.7 이다
    expect(만원표시(적용후.details.월양육비)).toBe('80.7');
    const 고객 = { ...sampleClient(), goals, input: 입력만들기(sampleClient().household, goals) };
    const raw = serialize([고객]);

    // 3. 재진입 — 값이 그대로다
    const 다시 = migrateStored(raw, null, null, null, null).clients[0]!;
    const 다시자녀 = findGoal(다시.goals, 'childcare')!;
    if (다시자녀.type !== 'childcare') throw new Error('타입 오류');
    expect(다시자녀.details.월양육비).toBe(807_000);
    expect(만원표시(다시자녀.details.월양육비)).toBe('80.7');
  });

  it('결혼서비스 참고값도 같은 방식으로 왕복한다', () => {
    let goals = sampleGoals(defaultInput);
    const 결혼 = findGoal(goals, 'marriage')!;
    goals = updateGoal(goals, 결혼.id, applyMarriageAverage);
    const 적용후 = findGoal(goals, 'marriage')!;
    if (적용후.type !== 'marriage') throw new Error('타입 오류');
    expect(적용후.details.결혼서비스비용).toBe(결혼서비스참고값.금액);
    expect(marriageTotal(적용후.details)).toBe(결혼서비스참고값.금액);
    // 2,139만원
    expect(만원표시(결혼서비스참고값.금액)).toBe('2139');
  });

  it('이미 입력한 값을 참고값이 덮어쓰지 않는다', () => {
    let goals = sampleGoals(defaultInput);
    const 자녀 = findGoal(goals, 'childcare')!;
    goals = updateGoal(goals, 자녀.id, g =>
      g.type === 'childcare' ? ({ ...g, details: { ...g.details, 월양육비: 1_000_000 } } as FinancialGoal) : g,
    );
    const 손댄 = findGoal(goals, 'childcare')!;
    expect(canApplyChildcareAverage(손댄)).toBe(false);
    const 그대로 = applyChildcareAverage(손댄);
    if (그대로.type !== 'childcare') throw new Error('타입 오류');
    expect(그대로.details.월양육비).toBe(1_000_000);
  });
});

describe('10쪽 계약 — 미입력 / 0 / 잘못된 문자열', () => {
  it('세 경우를 구분한다', () => {
    expect(만원파싱('')).toEqual({ 상태: '미입력', 값: null });
    expect(만원파싱('0')).toEqual({ 상태: '정상', 값: 0 });
    expect(만원파싱('abc').상태).toBe('오류');
  });

  it('숫자 변환 실패를 0 으로 만들지 않는다', () => {
    for (const 글 of ['abc', '만원', 'Infinity', 'NaN', '--5']) {
      const r = 만원파싱(글);
      expect(r.상태, 글).toBe('오류');
      expect(r.값, 글).toBeNull();
    }
  });

  it('가구 생활비도 빈칸과 0 을 구분한다', () => {
    const h = householdFromPersona(defaultInput);
    expect(가구월생활비({ ...h, 월생활비직접: null, householdExpenses: [] })).toBeNull();
    expect(가구월생활비({ ...h, 월생활비직접: 0, householdExpenses: [] })).toBe(0);
  });

  it('소득도 빈칸과 0 을 구분한다', () => {
    const h = householdFromPersona(defaultInput);
    const 빈 = { ...h.members[0]!, incomes: [{ ...h.members[0]!.incomes[0]!, net: null, gross: null }] };
    const 영 = { ...h.members[0]!, incomes: [{ ...h.members[0]!.incomes[0]!, net: 0, gross: 0 }] };
    expect(구성원연실수령(빈, 2027)).toBeNull();
    expect(구성원연실수령(영, 2027)).toBe(0);
  });

  it('매우 큰 값과 음수를 막는다', () => {
    expect(만원파싱('99999999999999').상태).toBe('오류');
    expect(만원파싱('-1').상태).toBe('오류');
  });
});

describe('10쪽 계약 — 반올림은 표시 단계에서만', () => {
  it('저장값은 반올림하지 않는다', () => {
    const 원 = 만원을원으로(123.4567);
    expect(원).toBe(1_234_567);
    // 표시만 반올림한다
    expect(만원라벨(원)).toBe('123.5만원');
    expect(formatMan(원)).toBe('123.5만 원');
  });

  it('차트·FAQ·리포트가 같은 formatter 를 쓴다', () => {
    // formatKRW·formatMan 은 lib/format.ts 한 곳에만 있다
    expect(formatKRW(807_000)).toBe('81만 원');
    expect(formatMan(807_000)).toBe('80.7만 원');
    expect(만원라벨(807_000, '월')).toBe('80.7만원 (월)');
  });

  it('월·연 단위를 구분해 표시한다', () => {
    expect(만원라벨(807_000, '월')).toContain('(월)');
    expect(만원라벨(9_684_000, '연')).toContain('(연)');
  });

  it('반올림 경계를 확인한다', () => {
    expect(만원파싱('0.00004').값).toBe(0); // 0.4원 → 0원
    expect(만원파싱('0.00005').값).toBe(1); // 0.5원 → 1원
    expect(만원파싱('0.00006').값).toBe(1);
  });
});

describe('신규 등록 — 만원 입력이 엔진 입력까지 간다', () => {
  it('입력한 만원 값이 투영 후에도 같다', () => {
    const h = householdFromPersona(defaultInput);
    // 생활비 80.7만원을 넣는다
    const 바꾼 = { ...h, 월생활비직접: 만원파싱('80.7').값 };
    const 고객 = 새고객만들기({ id: 'LP-TEST', name: '테스트', household: 바꾼, goals: sampleGoals(defaultInput) });
    expect(고객.input.월생활비).toBe(807_000);
    // 저장·재진입 후에도 같다
    const 다시 = migrateStored(serialize([고객]), null, null, null, null).clients[0]!;
    expect(다시.household.월생활비직접).toBe(807_000);
    expect(입력만들기(다시.household, 다시.goals).월생활비).toBe(807_000);
  });
});
