import { describe, expect, it } from 'vitest';

import {
  ensureAllocation,
  배분검사,
  배분보기만들기,
  배분항목키들,
  비상자금판정,
  비중재배분,
  재배분,
  적용만들기,
  주택입력만들기,
  기본배분설정,
  복원,
  추천월금액,
  type 배분항목키,
  type 자산배분설정,
} from '../allocation/allocation';
import { 자산군들, type 자산군 } from '../allocation/portfolio';
import { defaultInput } from '../data/persona';
import { sampleClient } from '../plan';
import { normalizeClient } from '../client-migrate';
import { indexOfKey, paramForStep, stepFromParam, 레거시순서 } from '../steps';
import { steps } from '../../components/screens/previewData';

const 오늘 = new Date('2026-11-09T00:00:00Z');
const 금액 = (v: Partial<Record<배분항목키, number>>): Record<배분항목키, number> => ({
  비상자금: 0, 연금: 0, 주택: 0, 일반투자: 0, ...v,
});

// ---------------------------------------------------------------------------
// 재배분 — 잠금·비례 조정·반올림
// ---------------------------------------------------------------------------

describe('재배분', () => {
  const 총액 = 1_000_000;

  it('하나를 늘리면 잠그지 않은 나머지를 기존 비율대로 줄인다', () => {
    const r = 재배분(금액({ 비상자금: 100_000, 연금: 200_000, 주택: 300_000, 일반투자: 400_000 }), '연금', 400_000, [], 총액);
    expect(r.금액.연금).toBe(400_000);
    // 나머지 800,000 → 600,000 (0.75배)
    expect(r.금액.비상자금).toBe(75_000);
    expect(r.금액.주택).toBe(225_000);
    expect(r.금액.일반투자).toBe(300_000);
    expect(배분항목키들.reduce((s, k) => s + r.금액[k], 0)).toBe(총액);
  });

  it('잠근 항목을 몰래 바꾸지 않는다', () => {
    const 현재 = 금액({ 비상자금: 100_000, 연금: 200_000, 주택: 300_000, 일반투자: 400_000 });
    const r = 재배분(현재, '연금', 400_000, ['주택'], 총액);
    expect(r.금액.주택).toBe(300_000);
    expect(배분항목키들.reduce((s, k) => s + r.금액[k], 0)).toBe(총액);
  });

  it('잠근 항목 때문에 넣을 수 없는 금액은 최대값으로 자르고 알려준다', () => {
    const 현재 = 금액({ 주택: 800_000, 일반투자: 200_000 });
    const r = 재배분(현재, '연금', 500_000, ['주택'], 총액);
    expect(r.금액.연금).toBe(200_000);
    expect(r.경고.join(' ')).toContain('최대');
  });

  it('예산을 넘기는 값을 적용하지 않는다', () => {
    const r = 재배분(금액({ 일반투자: 1_000_000 }), '연금', 2_000_000, [], 총액);
    expect(r.금액.연금).toBe(총액);
    expect(배분항목키들.reduce((s, k) => s + r.금액[k], 0)).toBe(총액);
    expect(r.경고.length).toBeGreaterThan(0);
  });

  it('음수를 적용하지 않는다', () => {
    const r = 재배분(금액({ 연금: 100_000, 일반투자: 900_000 }), '연금', -50_000, [], 총액);
    expect(r.금액.연금).toBe(0);
    expect(r.경고.join(' ')).toContain('0원 이상');
  });

  it('나머지가 전부 0 이면 균등하게 나눈다', () => {
    const r = 재배분(금액({ 일반투자: 1_000_000 }), '일반투자', 400_000, [], 총액);
    expect(r.금액.비상자금 + r.금액.연금 + r.금액.주택).toBe(600_000);
    expect(r.금액.비상자금).toBe(200_000);
  });

  it('전부 0 으로 만들 수 있다', () => {
    const r = 재배분(금액({ 연금: 1_000_000 }), '연금', 0, [], 0);
    expect(배분항목키들.every((k) => r.금액[k] === 0)).toBe(true);
  });

  it('나머지가 모두 잠겨 있으면 알려주고 잠긴 값을 유지한다', () => {
    const 현재 = 금액({ 비상자금: 250_000, 연금: 250_000, 주택: 250_000, 일반투자: 250_000 });
    const r = 재배분(현재, '연금', 100_000, ['비상자금', '주택', '일반투자'], 총액);
    expect(r.금액.비상자금).toBe(250_000);
    expect(r.경고.join(' ')).toContain('잠금을 풀어');
  });

  it('반올림 잔여까지 합계가 정확히 맞는다', () => {
    [999_999, 1_000_001, 333_333].forEach((총) => {
      const r = 재배분(금액({ 비상자금: 1, 연금: 2, 주택: 3, 일반투자: 4 }), '연금', 11_111, [], 총);
      expect(배분항목키들.reduce((s, k) => s + r.금액[k], 0)).toBe(총);
      배분항목키들.forEach((k) => expect(Number.isInteger(r.금액[k])).toBe(true));
    });
  });
});

describe('배분검사', () => {
  it('예산을 넘으면 유효하지 않다', () => {
    const r = 배분검사(금액({ 연금: 600_000, 주택: 600_000 }), 1_000_000);
    expect(r.유효).toBe(false);
    expect(r.사유).toContain('넘습니다');
  });
  it('음수는 유효하지 않다', () => {
    expect(배분검사(금액({ 연금: -1 }), 1_000_000).유효).toBe(false);
  });
  it('남는 금액이 있어도 유효하다', () => {
    expect(배분검사(금액({ 연금: 100 }), 1_000_000)).toEqual({ 유효: true, 사유: null });
  });
});

// ---------------------------------------------------------------------------
// 포트폴리오 비중 재배분
// ---------------------------------------------------------------------------

describe('비중재배분', () => {
  const 시작 = { 국내주식: 20, 해외주식: 20, 채권: 40, 예금성: 15, '금·실물': 5 } as Record<자산군, number>;

  it('합이 100% 로 유지된다', () => {
    const r = 비중재배분(시작, '해외주식', 40);
    expect(r.비중.해외주식).toBe(40);
    expect(자산군들.reduce((s, x) => s + r.비중[x], 0)).toBe(100);
  });

  it('잠근 자산군은 그대로 둔다', () => {
    const r = 비중재배분(시작, '해외주식', 40, ['채권']);
    expect(r.비중.채권).toBe(40);
    expect(자산군들.reduce((s, x) => s + r.비중[x], 0)).toBe(100);
  });

  it('제외한 자산군에는 비중을 넣지 않는다', () => {
    const r = 비중재배분(시작, '금·실물', 20, [], ['금·실물']);
    expect(r.비중['금·실물']).toBe(0);
    expect(r.경고.join(' ')).toContain('제외한 자산군');
  });

  it('0% 와 100% 를 다룬다', () => {
    const 영 = 비중재배분(시작, '채권', 0);
    expect(영.비중.채권).toBe(0);
    expect(자산군들.reduce((s, x) => s + 영.비중[x], 0)).toBe(100);
    const 백 = 비중재배분(시작, '채권', 100);
    expect(백.비중.채권).toBe(100);
    expect(자산군들.filter((x) => x !== '채권').every((x) => 백.비중[x] === 0)).toBe(true);
  });

  it('음수를 적용하지 않는다', () => {
    const r = 비중재배분(시작, '채권', -10);
    expect(r.비중.채권).toBe(0);
    expect(r.경고.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// 저장 구조 — 멱등 마이그레이션
// ---------------------------------------------------------------------------

describe('ensureAllocation', () => {
  it('없으면 기본값을 준다', () => {
    expect(ensureAllocation(undefined)).toEqual(기본배분설정());
    expect(ensureAllocation(null)).toEqual(기본배분설정());
    expect(ensureAllocation('깨진값')).toEqual(기본배분설정());
  });

  it('두 번 적용해도 값이 같다 (멱등)', () => {
    const 한번 = ensureAllocation({
      월금액: { 연금: 123_456, 알수없음: 1 },
      잠금: ['연금', '없는키'],
      안전비중: 0.4,
      성향: '성장형',
      제약: { 투자기간개월: 60, 제외: ['채권', '없는자산군'], 해외선호: 'global' },
      연금: { 비율: 0.1, 기존개인연금월: 50_000, 기존적립이지출에포함: false },
    });
    expect(ensureAllocation(한번)).toEqual(한번);
    expect(한번.월금액).toEqual({ 연금: 123_456 });
    expect(한번.잠금).toEqual(['연금']);
    expect(한번.제약.제외).toEqual(['채권']);
    expect(한번.성향).toBe('성장형');
  });

  it('범위를 벗어난 값을 정리한다', () => {
    const r = ensureAllocation({ 안전비중: 9, 월금액: { 연금: -5 }, 연금: { 비율: 5 } });
    expect(r.안전비중).toBe(1);
    expect(r.월금액).toEqual({ 연금: 0 });
    expect(r.연금.비율).toBe(1);
  });

  it('깨진 적용 스냅샷은 버린다', () => {
    expect(ensureAllocation({ 적용: { 월금액: {} } }).적용).toBeNull();
  });
});

describe('normalizeClient 와 배분 설정', () => {
  it('배분 설정이 없던 고객도 기본값으로 읽고 기존 자료를 보존한다', () => {
    const base = sampleClient();
    const { allocation: _없음, ...배분없는고객 } = base;
    void _없음;
    const r = normalizeClient(배분없는고객);
    expect(r).not.toBeNull();
    expect(r!.allocation).toEqual(기본배분설정());
    expect(r!.goals.length).toBe(base.goals.length);
    expect(r!.settings).toEqual(base.settings);
    expect(r!.checklist).toEqual(base.checklist);
  });

  it('두 번 읽어도 배분 조정값이 바뀌지 않는다', () => {
    const 고객 = sampleClient();
    고객.allocation = { ...고객.allocation, 월금액: { 연금: 300_000 }, 성향: '안정형' };
    const 한번 = normalizeClient(고객)!;
    const 두번 = normalizeClient(한번)!;
    expect(두번.allocation).toEqual(한번.allocation);
    expect(두번.allocation.월금액).toEqual({ 연금: 300_000 });
  });
});

describe('복원', () => {
  it('배분 조정만 되돌리고 고객이 넣은 입력은 남긴다', () => {
    const 설정: 자산배분설정 = {
      ...기본배분설정(),
      월금액: { 연금: 1 },
      잠금: ['연금'],
      안전비중: 0.9,
      포트폴리오: { 국내주식: 100, 해외주식: 0, 채권: 0, 예금성: 0, '금·실물': 0 },
      제약: { ...기본배분설정().제약, 투자기간개월: 60, 감내손실: 10 },
      연금: { 비율: 0.1, 기존개인연금월: 100_000, 기존적립이지출에포함: false },
    };
    const r = 복원(설정);
    expect(r.월금액).toBeNull();
    expect(r.잠금).toEqual([]);
    expect(r.안전비중).toBeNull();
    expect(r.포트폴리오).toBeNull();
    // 사용자가 넣은 자료는 그대로
    expect(r.제약.투자기간개월).toBe(60);
    expect(r.제약.감내손실).toBe(10);
    expect(r.연금.기존개인연금월).toBe(100_000);
  });
});

// ---------------------------------------------------------------------------
// 추천 월 금액
// ---------------------------------------------------------------------------

describe('추천월금액', () => {
  const 연금 = { 추가필요: 300_000 } as never;

  it('비상자금 → 연금 → 주택 순서로 떼고 남은 돈은 일반 투자금이다', () => {
    const r = 추천월금액(1_000_000, { 부족: 1_200_000 }, 연금, { 월필요적립: 200_000, 불가사유: null } as never);
    expect(r.금액.비상자금).toBe(100_000); // 1,200,000 ÷ 12
    expect(r.금액.연금).toBe(300_000);
    expect(r.금액.주택).toBe(200_000);
    expect(r.금액.일반투자).toBe(400_000);
    expect(배분항목키들.reduce((s, k) => s + r.금액[k], 0)).toBe(1_000_000);
  });

  it('배분 가능액이 모자라면 뒤 항목이 줄고 넘기지 않는다', () => {
    const r = 추천월금액(250_000, { 부족: 1_200_000 }, 연금, { 월필요적립: 500_000, 불가사유: null } as never);
    expect(배분항목키들.reduce((s, k) => s + r.금액[k], 0)).toBe(250_000);
    expect(r.금액.주택).toBe(0);
    expect(r.금액.일반투자).toBe(0);
  });

  it('배분 가능액이 0 이면 모두 0 이다', () => {
    const r = 추천월금액(0, { 부족: 0 }, 연금, null);
    expect(배분항목키들.every((k) => r.금액[k] === 0)).toBe(true);
  });
});

describe('비상자금판정', () => {
  it('월 의무지출 3개월분을 권장하고 부족분을 센다', () => {
    const r = 비상자금판정(
      { 월주거비: 1_000_000, 월기타지출: 2_000_000 } as never,
      { 비상자금: 5_000_000 } as never,
    );
    expect(r.권장).toBe(9_000_000);
    expect(r.부족).toBe(4_000_000);
    expect(r.확보).toBe(false);
  });
  it('충분하면 확보로 본다', () => {
    const r = 비상자금판정({ 월주거비: 0, 월기타지출: 1_000_000 } as never, { 비상자금: 5_000_000 } as never);
    expect(r.부족).toBe(0);
    expect(r.확보).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 배분보기 — 김OO 부부
// ---------------------------------------------------------------------------

describe('배분보기만들기 (김OO 부부)', () => {
  const 고객 = sampleClient();
  const 보기 = 배분보기만들기(defaultInput, '반전세', 고객.goals, 기본배분설정(), 오늘);

  it('배분 합계가 월 배분 가능액을 넘지 않는다', () => {
    const 합 = 배분항목키들.reduce((s, k) => s + 보기.금액[k], 0);
    expect(합).toBeLessThanOrEqual(보기.예산.배분가능액);
    expect(보기.잔여).toBeGreaterThanOrEqual(0);
  });

  it('조정하지 않았으면 추천안과 같다', () => {
    expect(보기.조정됨).toBe(false);
    expect(보기.금액).toEqual(보기.추천금액);
  });

  it('적용 전에는 적용 스냅샷이 없다 — 기존 계산을 바꾸지 않는다', () => {
    expect(보기.적용).toBeNull();
  });

  it('안전 + 투자 금액이 일반 투자금과 정확히 맞는다', () => {
    expect(보기.안전금액 + 보기.투자금액).toBe(보기.금액.일반투자);
  });

  it('포트폴리오 금액 합이 투자자산 금액과 맞는다', () => {
    const 합 = 자산군들.reduce((s, x) => s + 보기.포트폴리오.금액[x], 0);
    expect(합).toBe(보기.투자금액);
  });

  it('조정값을 넣으면 조정안으로 바뀌고 추천안은 그대로 남는다', () => {
    const 조정 = 배분보기만들기(
      defaultInput, '반전세', 고객.goals,
      { ...기본배분설정(), 월금액: { 연금: 1_000 } }, 오늘,
    );
    expect(조정.조정됨).toBe(true);
    expect(조정.금액.연금).toBe(1_000);
    expect(조정.추천금액).toEqual(보기.추천금액);
    expect(조정.재검토.length).toBeGreaterThan(0);
  });

  it('노후 목표를 끄면 연금 배분이 0 이 된다', () => {
    const goals = 고객.goals.map((g) => (g.type === 'retirement' ? { ...g, selected: false } : g));
    const r = 배분보기만들기(defaultInput, '반전세', goals, 기본배분설정(), 오늘);
    expect(r.연금.해당).toBe(false);
    expect(r.추천금액.연금).toBe(0);
    expect(r.주의.join(' ')).toContain('노후 준비 목표');
  });

  it('내 집 마련 목표를 끄면 주택 입력을 만들지 않는다', () => {
    const goals = 고객.goals.map((g) => (g.type === 'housing' ? { ...g, selected: false } : g));
    expect(주택입력만들기(goals, defaultInput)).toBeNull();
    const r = 배분보기만들기(defaultInput, '반전세', goals, 기본배분설정(), 오늘);
    expect(r.주택).toBeNull();
    expect(r.추천금액.주택).toBe(0);
  });

  it('적용 스냅샷은 그 시점 금액·비중을 담는다', () => {
    const 적용 = 적용만들기(보기, 오늘);
    expect(적용.월금액).toEqual(보기.금액);
    expect(적용.포트폴리오).toEqual(보기.포트폴리오.비중);
    expect(적용.적용시각).toBe(오늘.toISOString());
    // 스냅샷을 다시 읽어도 같다
    expect(ensureAllocation({ 적용 }).적용).toEqual(적용);
  });

  it('주거안을 바꾸면 배분 가능액이 달라진다', () => {
    const 월세 = 배분보기만들기(defaultInput, '월세', 고객.goals, 기본배분설정(), 오늘);
    expect(월세.예산.배분가능액).not.toBe(보기.예산.배분가능액);
  });
});

// ---------------------------------------------------------------------------
// `?step=` 기존 링크 (A-5)
// ---------------------------------------------------------------------------

describe('?step= 기존 링크를 깨지 않는다', () => {
  it('자산배분 화면이 실행·점검과 내 리포트 사이에 있다', () => {
    const 순서 = steps.map((s) => s.키);
    expect(순서.indexOf('allocation')).toBe(순서.indexOf('execution') + 1);
    expect(순서.indexOf('report')).toBe(순서.indexOf('allocation') + 1);
  });

  it('?step=0~5 가 옛 화면 6개를 그대로 연다', () => {
    const 옛순서 = ['chat', 'info', 'dashboard', 'compare', 'execution', 'report'] as const;
    옛순서.forEach((key, n) => {
      expect(stepFromParam(String(n))).toBe(indexOfKey(key));
      expect(steps[stepFromParam(String(n))]!.키).toBe(key);
    });
  });

  it('?step=5 는 여전히 내 리포트다', () => {
    expect(steps[stepFromParam('5')]!.키).toBe('report');
  });

  it('?step=6 이 자산배분이다', () => {
    expect(steps[stepFromParam('6')]!.키).toBe('allocation');
  });

  it('잘못된 값이나 범위를 벗어난 값은 첫 화면이다', () => {
    ['', '-1', 'abc', '99', null, undefined].forEach((v) => {
      expect(stepFromParam(v)).toBe(0);
    });
  });

  it('paramForStep 과 stepFromParam 이 서로 맞는다', () => {
    steps.forEach((_, i) => {
      expect(stepFromParam(String(paramForStep(i)))).toBe(i);
    });
    expect(레거시순서.length).toBe(steps.length);
  });
});
