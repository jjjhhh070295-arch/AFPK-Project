/**
 * 김OO 부부(LP-2026-0004) 기준값 고정 테스트.
 *
 * 2차·3차 개발 내내 **이 숫자가 1원이라도 달라지면 테스트가 깨진다.**
 * 단계마다 비교표를 따로 만들 필요 없이 이 테스트가 회귀를 잡는다.
 *
 * 기준: `docs/ROADMAP-goals.md` 0단계 기준값 · `docs/VERIFICATION.md` 12.4
 * 설정: `defaultInput` + `defaultSettings()` (반전세 · 명목 3% · 적정 · 직전70 ·
 * 충격 off · 보수적연금 off · 퇴직급여 반영)
 */

import { describe, expect, it } from 'vitest';

import { defaultInput } from '../data/persona';
import { 결혼시점자기자금 } from '../calc/equity';
import { 주거조달 } from '../calc/housing';
import { 현금흐름 } from '../calc/cashflow';
import { calculatePlan, defaultSettings, sampleClient } from '../plan';

/** 원 단위까지 같아야 한다 — 반올림으로 흐려지지 않게 그대로 비교한다. */
describe('김OO 부부 기준값 — 1원도 달라지면 안 된다', () => {
  it('주거 투입 가능 자기자금', () => {
    expect(결혼시점자기자금(defaultInput).합계).toBe(117455229.29949683);
    expect(결혼시점자기자금(defaultInput).현재금융자산).toBe(142000000);
  });

  it('4개 주거안 조달', () => {
    const h = 주거조달(defaultInput);
    expect(h.전세.필요액).toBe(712880000);
    expect(h.전세.주대출실행액).toBe(500000000);
    expect(h.전세.신용대출).toBe(95424770.70050311);
    expect(h.전세.월주거비합계).toBe(3672006.1504959413);
    expect(h.전세.판정).toBe('가능 — 신용대출 의존');

    expect(h.반전세.필요액).toBe(300000000);
    expect(h.반전세.주대출실행액).toBe(182544770.70050317);
    expect(h.반전세.월주거비합계).toBe(2278838.1271226574);
    expect(h.반전세.판정).toBe('가능');

    expect(h.월세.필요액).toBe(117455229.29949683);
    expect(h.월세.월주거비합계).toBe(2332080.351910304);
    expect(h.월세.판정).toBe('가능 — 부채 없음');

    // 매수 미해결 부족분 — 3단계 핵심 진단의 근거
    expect(h.매수.미해결부족분).toBe(860896889.1834364);
    expect(h.매수.판정).toBe('불가 — 자기자금 8.6억 원 부족');
  });

  it('10년 현금흐름 — 첫해 · 최저(2031) · 누적', () => {
    const cf = 현금흐름(defaultInput);

    expect(cf.시나리오.전세.첫해월여유).toBe(102828.32214709122);
    expect(cf.시나리오.전세.최저월여유).toBe(-3658683.2358594774);
    expect(cf.시나리오.전세.최저연도).toBe(2031);
    expect(cf.시나리오.전세.최종누적여유).toBe(-8029838.640124366);

    expect(cf.시나리오.반전세.첫해월여유).toBe(1495996.3455203753);
    expect(cf.시나리오.반전세.최저월여유).toBe(-624919.3291528597);
    expect(cf.시나리오.반전세.최저연도).toBe(2031);
    expect(cf.시나리오.반전세.최종누적여유).toBe(116158048.3679132);

    expect(cf.시나리오.월세.첫해월여유).toBe(1442754.120732729);
    expect(cf.시나리오.월세.최저월여유).toBe(561054.326655354);
    expect(cf.시나리오.월세.최저연도).toBe(2031);
    expect(cf.시나리오.월세.최종누적여유).toBe(165401440.2089944);
  });

  it('노후 90세 잔액 — 실질 · 명목', () => {
    const plan = calculatePlan(sampleClient().input, defaultSettings());
    expect(plan.선택노후.최종잔액실질).toBe(556254318.1699578);
    expect(plan.선택노후.최종잔액).toBe(1754217170.3929667);
    expect(plan.선택노후.은퇴시점자산실질).toBe(709427153.2668207);
    expect(plan.선택노후.소진나이).toBeNull();
  });
});
