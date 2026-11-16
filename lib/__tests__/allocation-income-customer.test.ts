/**
 * 고객에게 보여주는 배분·부부 소득.
 *
 * 집 마련에 0원을 넣는 안을 달성한 추천으로 두지 않고,
 * 교사 호봉 소득을 연봉 조정 화면에서 미입력으로 두지 않는다.
 */

import { describe, expect, it } from 'vitest';

import { 기본배분설정, 배분보기만들기, type 배분항목키 } from '../allocation/allocation';
import { 주택기본비중 } from '../allocation/housing-portfolio';
import { 기준연도세후월소득 } from '../calc/housing';
import { 남편세후, 아내세후 } from '../calc/income';
import { T1, T3, T4, T5 } from './fixtures/households';
import { 가구에반영, 개별조정, 소득조정읽기, 합산배분 } from '../household/income-adjust';
import { calculateHouseholdPlan } from '../household/plan-result';
import { defaultSettings } from '../plan';

const 오늘 = new Date('2026-11-14T00:00:00Z');

function 계산(g: typeof T5) {
  return calculateHouseholdPlan({
    clientId: g.id,
    household: g.household,
    goals: g.goals,
    settings: defaultSettings(),
    오늘,
  });
}

describe('교사 배우자 소득은 재무설계와 같은 값이다', () => {
  const r = 계산(T5);
  const 상태 = 소득조정읽기(T5.household);

  it('추정으로 보이고 미입력이 아니다', () => {
    expect(상태.상태).toBe('가능');
    if (상태.상태 !== '가능') return;
    const 배우자 = 상태.칸.find((c) => c.관계 === '배우자')!;
    expect(배우자.출처).toBe('추정');
    expect(배우자.세전).toBeGreaterThan(0);
    expect(배우자.근거).toContain('호봉');
    expect(배우자.세전).toBe(Math.round(아내세후(r.input, T5.household.설계시작연도).세전));
    expect(배우자.세후).toBe(Math.round(아내세후(r.input, T5.household.설계시작연도).세후));
  });

  it('부부 합산은 화면에 보인 두 사람의 합이고 세후 월소득과 같다', () => {
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    const 연도 = r.input.시작연도;
    const 세전합 = 상태.칸.reduce((s, c) => s + (c.세전 ?? 0), 0);
    const 세후합 = 상태.칸.reduce((s, c) => s + (c.세후 ?? 0), 0);
    expect(상태.합산세전).toBe(세전합);
    expect(상태.칸.find((c) => c.관계 === '본인')!.세후).toBe(Math.round(남편세후(r.input, 연도).세후));
    expect(세후합).toBe(Math.round(남편세후(r.input, 연도).세후) + Math.round(아내세후(r.input, 연도).세후));
    expect(r.allocation.보기.예산.세후월소득).toBe(Math.round(기준연도세후월소득(r.input)));
    expect(상태.합산슬라이더).toBe(false);
  });

  it('합산 슬라이더는 교사 소득을 남편에게 몰지 않는다', () => {
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    const 다시 = 합산배분(상태.칸, 상태.합산세전 * 2);
    expect(다시.칸.map((c) => c.세전)).toEqual(상태.칸.map((c) => c.세전));
    expect(다시.설명).toContain('나누지 않았습니다');
    const 반영 = 가구에반영(T5.household, 상태.칸);
    expect(반영.members.find((m) => m.관계 === '배우자')!.incomes[0]!.gross).toBeNull();
  });
});

describe('직접입력·0원·솔로', () => {
  it('맞벌이 직접입력은 합산이 각자 합과 같고 슬라이더가 비율로 나눈다', () => {
    const 상태 = 소득조정읽기(T3.household);
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    expect(상태.칸.every((c) => c.출처 === '직접입력')).toBe(true);
    expect(상태.합산세전).toBe(상태.칸.reduce((s, c) => s + (c.세전 ?? 0), 0));
    expect(상태.합산슬라이더).toBe(true);
    const 두배 = 합산배분(상태.칸, 상태.합산세전 * 2);
    expect(두배.칸.reduce((s, c) => s + (c.세전 ?? 0), 0)).toBe(상태.합산세전 * 2);
  });

  it('소득 0원 배우자는 0원이고 급여를 만들지 않는다', () => {
    const 상태 = 소득조정읽기(T4.household);
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    const 배우자 = 상태.칸.find((c) => c.관계 === '배우자')!;
    expect(배우자.출처).toBe('영');
    expect(배우자.세전).toBe(0);
    const 배분 = 합산배분(상태.칸, 상태.합산세전 * 2);
    expect(배분.칸.find((c) => c.관계 === '배우자')!.세전).toBe(0);
  });

  it('솔로는 배우자 칸이 없다', () => {
    const 상태 = 소득조정읽기(T1.household);
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    expect(상태.모드).toBe('본인');
    expect(상태.칸).toHaveLength(1);
    expect(상태.칸.some((c) => c.관계 === '배우자')).toBe(false);
  });

  it('본인만 바꿔도 교사 추정액은 그대로다', () => {
    const 상태 = 소득조정읽기(T5.household);
    if (상태.상태 !== '가능') throw new Error('조정 불가');
    const 본인 = 상태.칸.find((c) => c.관계 === '본인')!;
    const 배우자 = 상태.칸.find((c) => c.관계 === '배우자')!;
    const 조정 = 개별조정(상태.칸, 본인.memberId, (본인.세전 ?? 0) + 1_000_000);
    expect(조정.칸.find((c) => c.관계 === '배우자')!.세전).toBe(배우자.세전);
    expect(조정.칸.find((c) => c.관계 === '본인')!.세전).toBe((본인.세전 ?? 0) + 1_000_000);
  });
});

describe('달성할 수 없는 주택 목표', () => {
  const r = 계산(T5);
  const goals = r.goals.map((g) =>
    g.type === 'housing' ? { ...g, selected: true, targetDate: '2027', targetAmount: r.input.희망매매가 } : g,
  );
  const 보기 = 배분보기만들기(r.input, '반전세', goals, 기본배분설정(), 오늘);

  it('0원 배정은 집 마련 목표 미달성이고 월 부족과 목표시점 총액을 구분한다', () => {
    const 주택 = 보기.항목.find((i) => i.키 === '주택')!;
    expect(보기.달성).toBe('달성불가');
    expect(주택.금액).toBe(0);
    expect(주택.이유).toContain('집 마련 목표 미달성');
    expect(주택.월부족).toBeGreaterThan(0);
    expect(주택.시점총부족).toBeGreaterThan(주택.월부족);
    expect(주택.대안.some((줄) => 줄.includes('수익률을 올려'))).toBe(true);
    const 합 = (['비상자금', '연금', '주택', '일반투자'] as 배분항목키[]).reduce((s, k) => s + 보기.추천금액[k], 0);
    expect(합).toBeLessThanOrEqual(보기.적립한도);
    expect(보기.추천금액.비상자금 % 10_000).toBe(0);
    expect(보기.추천금액.연금 % 10_000).toBe(0);
  });

  it('가까운 목표일이나 높은 가격을 달성 가능으로 바꾸지 않는다', () => {
    const 가까운 = 배분보기만들기(
      r.input,
      '반전세',
      goals.map((g) => (g.type === 'housing' ? { ...g, targetDate: '2026-12', targetAmount: 9_100_000_000 } : g)),
      기본배분설정(),
      오늘,
    );
    expect(가까운.달성).not.toBe('모두달성');
    expect(가까운.항목.find((i) => i.키 === '주택')!.미달성).toBe(true);
  });

  it('주택 운용 비중을 바꿔도 네 목표의 금액을 다시 세지 않는다', () => {
    const 예금 = 배분보기만들기(r.input, '반전세', goals, { ...기본배분설정(), 주택운용: 주택기본비중(12) }, 오늘);
    const 채권 = 배분보기만들기(r.input, '반전세', goals, {
      ...기본배분설정(),
      주택운용: { 국내주식: 0, 해외주식: 0, 채권: 100, 예금성: 0, '금·실물': 0 },
    }, 오늘);
    expect(채권.금액).toEqual(예금.금액);
    expect(채권.추천금액).toEqual(예금.추천금액);
    expect(채권.주택운용.원금준비금).toBe(예금.주택운용.원금준비금);
    expect(채권.주택운용.시나리오.find((s) => s.이름 === '기준')!.수익률)
      .not.toBe(예금.주택운용.시나리오.find((s) => s.이름 === '기준')!.수익률);
    expect(채권.포트폴리오.금액).toEqual(예금.포트폴리오.금액);
  });
});
