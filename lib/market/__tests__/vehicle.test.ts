/**
 * 자동차 시세 provider 구조와 수동 입력 테스트.
 *
 * 실시간 연동은 없다 — manual provider 가 항상 동작하는지, provider 교체
 * 지점이 열려 있는지, 금액이 「이 금액 적용」 없이 바뀌지 않는지를 본다.
 */

import { describe, expect, it } from 'vitest';

import {
  manualProvider,
  providerNames,
  selectProvider,
  자동차365,
  차량조건검증,
  type VehicleMarketProvider,
  type VehicleSearchInput,
} from '../vehicle';
import { defaultGoals, findGoal, updateGoal, 반영전, type FinancialGoal } from '../../goals';

const 중고차: VehicleSearchInput = { 구분: '중고차', 제조사: '현대', 대표차명: '아반떼', 모델: '1.6 가솔린 모던', 연식: 2022, 예상가격: 18_500_000 };

describe('입력 검증', () => {
  it('구분은 신차 또는 중고차만 받는다', () => {
    expect(차량조건검증({ kind: '신차' }).ok).toBe(true);
    expect(차량조건검증({ kind: '중고차' }).ok).toBe(true);
    expect(차량조건검증({}).ok).toBe(true); // 기본 중고차
    const r = 차량조건검증({ kind: '리스' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.메시지).toContain('신차 또는 중고차');
  });

  it('구분을 비우면 중고차로 본다', () => {
    const r = 차량조건검증({});
    expect(r.ok && r.입력.구분).toBe('중고차');
  });

  it('연식 범위를 검증한다', () => {
    expect(차량조건검증({ year: '2024' }).ok).toBe(true);
    for (const bad of ['1989', '2041', '2024.5', 'abc']) {
      expect(차량조건검증({ year: bad }).ok).toBe(false);
    }
    const 빈값 = 차량조건검증({ year: '' });
    expect(빈값.ok && 빈값.입력.연식).toBeNull();
  });

  it('예상 가격 범위를 검증한다', () => {
    expect(차량조건검증({ price: '18500000' }).ok).toBe(true);
    for (const bad of ['0', '-100', '10000000001', 'abc']) {
      expect(차량조건검증({ price: bad }).ok).toBe(false);
    }
    const 빈값 = 차량조건검증({ price: '' });
    expect(빈값.ok && 빈값.입력.예상가격).toBeNull();
  });

  it('글자 항목 길이를 제한한다', () => {
    expect(차량조건검증({ maker: 'ㄱ'.repeat(61) }).ok).toBe(false);
    expect(차량조건검증({ maker: '현대', model: '아반떼', trim: '모던' }).ok).toBe(true);
  });
});

describe('manual provider', () => {
  it('예상 가격을 적으면 적용 가능한 금액 후보를 하나 준다', async () => {
    const r = await manualProvider.search(중고차);
    expect(r.provider).toBe('manual');
    expect(r.수동).toBe(true);
    expect(r.시세).toHaveLength(1);
    expect(r.시세[0]!.금액).toBe(18_500_000);
    expect(r.시세[0]!.구분).toBe('중고차');
    expect(r.시세[0]!.라벨).toContain('아반떼');
  });

  it('예상 가격이 없으면 금액 후보가 없다 — 적용할 것이 없다', async () => {
    const r = await manualProvider.search({ ...중고차, 예상가격: null });
    expect(r.시세).toEqual([]);
  });

  it('중고차와 신차 안내 문구를 구분한다', async () => {
    const 중고 = await manualProvider.search(중고차);
    const 신차 = await manualProvider.search({ ...중고차, 구분: '신차' });
    expect(중고.안내.join(' ')).toContain('주행거리');
    expect(중고.안내.join(' ')).toContain('사고');
    expect(신차.안내.join(' ')).toContain('트림');
    expect(신차.안내.join(' ')).not.toContain('주행거리');
  });

  it('참고값이며 현금흐름에 반영하지 않는다고 알린다', async () => {
    const r = await manualProvider.search(중고차);
    expect(r.안내.join(' ')).toContain('참고');
    expect(r.안내.join(' ')).toContain('현금흐름 계산에 반영하지 않습니다');
    expect(r.안내.join(' ')).toContain('실시간 시세 연동은 아직 없습니다');
  });

  it('자동차365 공식 조회 화면 링크를 준다', async () => {
    const 중고 = await manualProvider.search(중고차);
    const urls = 중고.링크.map(l => l.url);
    expect(urls).toContain(자동차365.중고차시세);
    expect(urls).toContain(자동차365.평균매매가);
    expect(자동차365.중고차시세).toBe('https://www.car365.go.kr/ccpt/schdcar/mkprc/schdMkprcView.do');

    const 신차 = await manualProvider.search({ ...중고차, 구분: '신차' });
    expect(신차.링크.map(l => l.url)).toEqual([자동차365.평균매매가]);
  });

  it('조회시각을 담는다', async () => {
    const r = await manualProvider.search(중고차);
    expect(Number.isNaN(Date.parse(r.조회시각))).toBe(false);
  });
});

describe('provider 선택', () => {
  it('manual 이 등록되어 있다', () => {
    expect(providerNames()).toContain('manual');
    expect(selectProvider('manual')).toBe(manualProvider);
  });

  it('비었거나 모르는 이름이면 manual 로 떨어진다', () => {
    for (const name of [undefined, '', '  ', 'car365', 'nope']) {
      expect(selectProvider(name).name).toBe('manual');
    }
  });

  it('인터페이스를 구현한 provider 를 그대로 끼울 수 있다', async () => {
    // 허가받은 API 가 생겼을 때의 모양 — 화면은 같은 결과 타입만 본다
    const 가짜: VehicleMarketProvider = {
      name: 'example-api',
      async search(input) {
        return {
          provider: 'example-api',
          시세: [{ 금액: 19_000_000, 구분: input.구분, 라벨: '평균 거래가' }],
          조회시각: new Date().toISOString(),
          출처: '예시 기관',
          안내: ['참고용입니다.'],
          링크: [],
          수동: false,
        };
      },
    };
    const r = await 가짜.search(중고차);
    expect(r.수동).toBe(false);
    expect(r.시세[0]!.금액).toBe(19_000_000);
    // 결과 모양이 manual 과 같은 키를 갖는다
    expect(Object.keys(r).sort()).toEqual(Object.keys(await manualProvider.search(중고차)).sort());
  });
});

describe('목표 적용', () => {
  it('자동차 목표는 현금흐름 반영 전으로 표시된다', () => {
    expect(반영전(findGoal(defaultGoals(), 'vehicle')!)).toBe(true);
  });

  it('금액을 적용하면 자동차 목표만 바뀐다', async () => {
    const r = await manualProvider.search(중고차);
    const before = defaultGoals();
    const after = updateGoal(before, 'goal-vehicle', go => ({
      ...go,
      targetAmount: r.시세[0]!.금액,
      source: { kind: 'manual', label: '직접 입력 (자동차365 확인 후)', checkedAt: r.조회시각 },
    }));
    expect(findGoal(after, 'vehicle')!.targetAmount).toBe(18_500_000);
    for (const type of ['marriage', 'housing', 'childcare', 'retirement'] as const) {
      expect(findGoal(after, type)).toEqual(findGoal(before, type));
    }
  });

  it('적용하기 전에는 목표금액이 비어 있다', () => {
    expect(findGoal(defaultGoals(), 'vehicle')!.targetAmount).toBeNull();
  });

  it('자동차 목표 금액은 입력값(현금흐름)에 들어가지 않는다', async () => {
    const { applyGoalsToInput } = await import('../../goals');
    const { defaultInput } = await import('../../data/persona');
    const goals = updateGoal(defaultGoals(), 'goal-vehicle', go => ({ ...go, selected: true, targetAmount: 30_000_000 } as FinancialGoal));
    const out = applyGoalsToInput(defaultInput, goals);
    expect(out.결혼비용).toBe(defaultInput.결혼비용);
    expect(out.희망매매가).toBe(defaultInput.희망매매가);
  });

  it('차량 상세값을 저장한다', () => {
    const goals = updateGoal(defaultGoals(), 'goal-vehicle', go => ({
      ...go, selected: true,
      details: { 구분: '중고차', 제조사: '현대', 대표차명: '아반떼', 모델: '1.6 가솔린 모던', 연식: 2022, 예상가격: 18_500_000 },
    } as FinancialGoal));
    const v = findGoal(goals, 'vehicle') as FinancialGoal & { type: 'vehicle' };
    expect(v.details).toEqual({ 구분: '중고차', 제조사: '현대', 대표차명: '아반떼', 모델: '1.6 가솔린 모던', 연식: 2022, 예상가격: 18_500_000 });
  });
});
