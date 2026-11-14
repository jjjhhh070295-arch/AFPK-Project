/**
 * 자산배분 계산 테스트 — 예산·연금 7%·주택 목표·100−나이.
 *
 * 지시서(docs/ROADMAP-allocation.md) B-3 의 계산 검증 예시와 B-7 의 필수 검증을
 * 모두 담는다.
 */

import { describe, expect, it } from 'vitest';

import {
  기본가정,
  연금목표규칙,
  개월수,
  보유자금계산,
  시점읽기,
  안전투자계산,
  연금목표계산,
  월예산계산,
  주택목표계산,
  지속가능월배분,
} from '../allocation/budget';
import { 현금흐름 } from '../calc/cashflow';
import { defaultInput, type PersonaInput } from '../data/persona';

const 오늘 = new Date('2026-11-09T00:00:00+09:00');

// ---------------------------------------------------------------------------
// 지시서의 계산 검증 예시
// ---------------------------------------------------------------------------

describe('지시서 계산 예시 — 20세 · 월 세후 300만 · 배분 가능 100만', () => {
  // 연금 21만 + 주택 30만 + 일반 투자금 49만 = 100만
  // 일반 투자금: 안전 9.8만 + 투자 39.2만
  const 월세후 = 3_000_000;
  const 배분가능 = 1_000_000;
  const 주택월필요 = 300_000;

  it('연금 7% = 21만 원', () => {
    expect(Math.round(월세후 * 기본가정.연금비율)).toBe(210_000);
  });

  it('일반 투자금 = 100만 − 21만 − 30만 = 49만 원', () => {
    const 연금 = Math.round(월세후 * 기본가정.연금비율);
    expect(배분가능 - 연금 - 주택월필요).toBe(490_000);
  });

  it('20세 → 안전 20% 9.8만, 투자 80% 39.2만, 합계 49만', () => {
    const r = 안전투자계산(490_000, { ...defaultInput, 남편나이: 20 }, '남편');
    expect(r.나이).toBe(20);
    expect(r.안전비중).toBeCloseTo(0.2, 10);
    expect(r.투자비중).toBeCloseTo(0.8, 10);
    expect(r.투자금액).toBe(392_000);
    expect(r.안전금액).toBe(98_000);
    // 합계가 정확히 맞는다 (반올림 잔여 처리)
    expect(r.안전금액 + r.투자금액).toBe(490_000);
  });

  it('최종 합계가 월 100만 원이다', () => {
    const 연금 = Math.round(월세후 * 기본가정.연금비율);
    const 일반 = 배분가능 - 연금 - 주택월필요;
    const r = 안전투자계산(일반, { ...defaultInput, 남편나이: 20 }, '남편');
    expect(연금 + 주택월필요 + r.안전금액 + r.투자금액).toBe(1_000_000);
  });
});

// ---------------------------------------------------------------------------
// 100 − 나이
// ---------------------------------------------------------------------------

describe('100 − 나이', () => {
  it('40세는 40:60', () => {
    const r = 안전투자계산(1_000_000, { ...defaultInput, 남편나이: 40 }, '남편');
    expect(r.안전금액).toBe(400_000);
    expect(r.투자금액).toBe(600_000);
  });

  it('0~100% 범위를 벗어나지 않는다', () => {
    for (const 나이 of [0, 1, 99, 100, 110]) {
      const r = 안전투자계산(1_000_000, defaultInput, '직접', 나이);
      expect(r.안전비중).toBeGreaterThanOrEqual(0);
      expect(r.안전비중).toBeLessThanOrEqual(1);
      expect(r.안전금액 + r.투자금액).toBe(1_000_000);
    }
  });

  it('나이가 없거나 잘못되면 입력을 요청한다', () => {
    for (const 나이 of [undefined, NaN, -1, 121]) {
      const r = 안전투자계산(1_000_000, defaultInput, '직접', 나이);
      expect(r.불가사유).toContain('나이를');
    }
  });

  it('부부 공동자금의 나이 기준을 고르고 결과에 적는다 — 평균·남편을 임의로 쓰지 않는다', () => {
    const 남편 = 안전투자계산(1_000_000, defaultInput, '남편');
    const 아내 = 안전투자계산(1_000_000, defaultInput, '아내');
    expect(남편.나이).toBe(defaultInput.남편나이);
    expect(아내.나이).toBe(defaultInput.아내나이);
    expect(남편.나이기준).toBe('남편');
    expect(남편.주의.join(' ')).toContain('남편');
    // 평균 나이를 쓰지 않는다
    const 평균 = (defaultInput.남편나이 + defaultInput.아내나이) / 2;
    expect(남편.나이).not.toBe(평균);
  });

  it('나이만으로 투자성향을 정하지 않는다고 적는다', () => {
    const 주의 = 안전투자계산(1_000_000, defaultInput, '남편').주의.join(' ');
    expect(주의).toContain('손실감내도');
    expect(주의).toContain('채권');
    expect(주의).toContain('원금보장 자산이 아닙니다');
  });

  it('재원이 0 이면 둘 다 0', () => {
    const r = 안전투자계산(0, defaultInput, '남편');
    expect(r.안전금액).toBe(0);
    expect(r.투자금액).toBe(0);
  });

  it('음수 재원은 0 으로 본다', () => {
    const r = 안전투자계산(-5000, defaultInput, '남편');
    expect(r.안전금액 + r.투자금액).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 연금 7%
// ---------------------------------------------------------------------------

describe('연금 7%', () => {
  const 기본 = { 노후목표선택: true, 기존개인연금월: 0, 기존적립이지출에포함: false };

  it('부부 각자 소득으로 계산해 합산한다', () => {
    const r = 연금목표계산(defaultInput, 기본);
    expect(r.남편월세후).toBeGreaterThan(0);
    expect(r.아내월세후).toBeGreaterThan(0);
    expect(r.합산월세후).toBeCloseTo(r.남편월세후 + r.아내월세후, 6);
    expect(r.목표액).toBe(Math.round(r.합산월세후 * 0.07));
  });

  it('노후 목표를 고르지 않으면 0 원이고 이유를 적는다', () => {
    const r = 연금목표계산(defaultInput, { ...기본, 노후목표선택: false });
    expect(r.해당).toBe(false);
    expect(r.목표액).toBe(0);
    expect(r.추가필요).toBe(0);
    expect(r.주의.join(' ')).toContain('노후 준비 목표를 선택하지 않아');
  });

  it('기존 개인연금이 있으면 추가 필요액 = max(0, 목표 − 기존)', () => {
    const 전체 = 연금목표계산(defaultInput, 기본);
    const 절반 = 연금목표계산(defaultInput, { ...기본, 기존개인연금월: Math.floor(전체.목표액 / 2) });
    expect(절반.추가필요).toBe(전체.목표액 - Math.floor(전체.목표액 / 2));
  });

  it('기존 적립이 목표보다 많으면 추가 필요액은 0 (음수가 되지 않는다)', () => {
    const r = 연금목표계산(defaultInput, { ...기본, 기존개인연금월: 99_999_999 });
    expect(r.추가필요).toBe(0);
  });

  it('기존 적립이 지출에 포함됐는지에 따라 안내가 달라진다 — 중복 차감 방지', () => {
    const 포함 = 연금목표계산(defaultInput, { ...기본, 기존개인연금월: 100_000, 기존적립이지출에포함: true });
    const 미포함 = 연금목표계산(defaultInput, { ...기본, 기존개인연금월: 100_000, 기존적립이지출에포함: false });
    expect(포함.주의.join(' ')).toContain('이미 월 지출에 반영돼 있어');
    expect(미포함.주의.join(' ')).toContain('반영돼 있지 않다면');
  });

  it('소득 0원이면 계산하지 않고 입력을 요청한다', () => {
    // 규칙만 떼어 검증한다 — 엔진으로 소득 0원을 만들기는 어렵다.
    const r = 연금목표규칙(0, 0, 기본);
    expect(r.목표액).toBe(0);
    expect(r.추가필요).toBe(0);
    expect(r.주의.join(' ')).toContain('소득을 입력해');
  });

  it('한 사람만 소득이 있어도 합산해 계산한다', () => {
    const r = 연금목표규칙(3_000_000, 0, 기본);
    expect(r.합산월세후).toBe(3_000_000);
    expect(r.목표액).toBe(210_000);
  });

  it('비율을 바꿀 수 있고 기본 가정임을 알린다', () => {
    const r = 연금목표계산(defaultInput, { ...기본, 비율: 0.1 });
    expect(r.비율).toBe(0.1);
    expect(r.목표액).toBe(Math.round(r.합산월세후 * 0.1));
    expect(r.주의.join(' ')).toContain('기본 가정입니다');
  });

  it('공적연금을 다시 차감하지 않는다고 적는다', () => {
    expect(연금목표계산(defaultInput, 기본).주의.join(' ')).toContain('이미 소득에서 공제');
  });
});

// ---------------------------------------------------------------------------
// 내 집 마련
// ---------------------------------------------------------------------------

describe('내 집 마련 목표', () => {
  const 기본입력 = {
    주택가격: 500_000_000,
    가격기준: '목표시점' as const,
    목표시점: '2031-12',
    계획대출: 200_000_000,
    기존준비금: 50_000_000,
  };

  it('필요 자기자금 = 가격 + 부대비용 − 계획대출', () => {
    const r = 주택목표계산(기본입력, defaultInput, 오늘);
    const 부대 = Math.round(500_000_000 * defaultInput.취득세율);
    expect(r.부대비용).toBe(부대);
    expect(r.필요자기자금).toBe(500_000_000 + 부대 - 200_000_000);
  });

  it('추가 필요자금 = 필요 자기자금 − 기존 준비금', () => {
    const r = 주택목표계산(기본입력, defaultInput, 오늘);
    expect(r.추가필요자금).toBe(r.필요자기자금 - 50_000_000);
  });

  it('월 필요 적립액 = 추가 필요자금 ÷ 남은 개월 (수익률 0%)', () => {
    const r = 주택목표계산(기본입력, defaultInput, 오늘);
    expect(r.수익률).toBe(0);
    expect(r.월필요적립).toBe(Math.ceil(r.추가필요자금 / r.남은개월));
    expect(r.주의.join(' ')).toContain('운용수익 0% 기준');
  });

  it('현재 기준 가격은 물가로 환산하고, 목표시점 기준은 다시 반영하지 않는다', () => {
    const 현재 = 주택목표계산({ ...기본입력, 가격기준: '현재' }, defaultInput, 오늘);
    const 목표 = 주택목표계산({ ...기본입력, 가격기준: '목표시점' }, defaultInput, 오늘);
    expect(현재.목표시점가격).toBeGreaterThan(500_000_000);
    expect(목표.목표시점가격).toBe(500_000_000);
    expect(현재.주의.join(' ')).toContain('환산');
    expect(목표.주의.join(' ')).toContain('다시 반영하지 않았습니다');
  });

  it('목표일이 없거나 과거면 계산하지 않고 사유를 알린다', () => {
    expect(주택목표계산({ ...기본입력, 목표시점: '' }, defaultInput, 오늘).불가사유).toContain('목표 시점');
    expect(주택목표계산({ ...기본입력, 목표시점: '2020-01' }, defaultInput, 오늘).불가사유).toContain('이미 지났습니다');
    expect(주택목표계산({ ...기본입력, 목표시점: '2026-13' }, defaultInput, 오늘).불가사유).toContain('형식');
  });

  it('주택 가격이 0 이면 입력을 요청한다', () => {
    expect(주택목표계산({ ...기본입력, 주택가격: 0 }, defaultInput, 오늘).불가사유).toContain('주택 가격');
  });

  it('기존 준비금으로 이미 충족하면 추가 적립이 0 이고 그렇게 알린다', () => {
    const r = 주택목표계산({ ...기본입력, 기존준비금: 999_999_999 }, defaultInput, 오늘);
    expect(r.추가필요자금).toBe(0);
    expect(r.월필요적립).toBe(0);
    expect(r.주의.join(' ')).toContain('이미 채웠습니다');
  });

  it('배정액 0원이면 목표일까지 모이지 않는다고 알린다', () => {
    const r = 주택목표계산({ ...기본입력, 배정월액: 0 }, defaultInput, 오늘);
    expect(r.부족액).toBeGreaterThan(0);
    expect(r.추정달성시점).toBeNull();
    expect(r.주의.join(' ')).toContain('배정액이 0원');
  });

  it('배정액이 필요액보다 적으면 부족액과 늦어진 달성시점을 보여준다', () => {
    const 필요 = 주택목표계산(기본입력, defaultInput, 오늘);
    const r = 주택목표계산({ ...기본입력, 배정월액: Math.floor(필요.월필요적립 / 2) }, defaultInput, 오늘);
    expect(r.부족액).toBeGreaterThan(0);
    expect(r.추정달성시점).not.toBeNull();
    // 목표일보다 뒤다
    expect(r.추정달성시점! > 기본입력.목표시점).toBe(true);
    expect(r.주의.join(' ')).toContain('목표일까지 모이지 않습니다');
  });

  it('필요액만큼 배정하면 목표일 안에 달성한다', () => {
    const 필요 = 주택목표계산(기본입력, defaultInput, 오늘);
    const r = 주택목표계산({ ...기본입력, 배정월액: 필요.월필요적립 }, defaultInput, 오늘);
    expect(r.부족액).toBe(0);
    expect(r.추정달성시점).not.toBeNull();
    expect(r.추정달성시점! <= 기본입력.목표시점).toBe(true);
  });

  it('수익률을 주면 그 가정을 적고 월복리로 쌓는다', () => {
    const 영 = 주택목표계산({ ...기본입력, 수익률: 0 }, defaultInput, 오늘);
    const 삼 = 주택목표계산({ ...기본입력, 수익률: 0.03, 배정월액: 영.월필요적립 }, defaultInput, 오늘);
    expect(삼.배정시준비금).toBeGreaterThan(영.배정시준비금);
    expect(삼.주의.join(' ')).toContain('연 3.0%');
  });

  it('대출을 승인 여부처럼 표현하지 않는다', () => {
    const 주의 = 주택목표계산(기본입력, defaultInput, 오늘).주의.join(' ');
    expect(주의).toContain('조달 시나리오 가정');
    expect(주의).toContain('승인 여부를 판정하지 않습니다');
  });
});

describe('시점 읽기·개월 수', () => {
  it('YYYY-MM 과 YYYY 를 읽는다', () => {
    expect(시점읽기('2031-05')).toEqual({ 연: 2031, 월: 5 });
    expect(시점읽기('2031')).toEqual({ 연: 2031, 월: 12 });
  });
  it('잘못된 값은 null', () => {
    for (const v of ['', '31-05', '2031-13', '2031-00', 'abc']) expect(시점읽기(v)).toBeNull();
  });
  it('개월 수를 센다', () => {
    expect(개월수({ 연: 2026, 월: 11 }, { 연: 2031, 월: 12 })).toBe(61);
    expect(개월수({ 연: 2026, 월: 11 }, { 연: 2026, 월: 11 })).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 월 예산 · 보유자금
// ---------------------------------------------------------------------------

describe('월 배분 가능액', () => {
  it('고른 주거안의 월 여유를 재원으로 본다 — 같은 돈을 두 번 빼지 않는다', () => {
    const r = 월예산계산(defaultInput, '반전세');
    // 첫해 월 여유는 1,495,996원이지만 **배분 기준은 10년 지속 가능액**이다.
    // 2029·2031년 적자를 흑자 연도의 여유로 메우고도 매달 유지할 수 있는 금액.
    expect(r.첫해월여유).toBe(1_495_996);
    expect(r.최저월여유).toBe(-624_919);
    expect(r.배분가능액).toBe(798_106);
    expect(r.배분가능액).toBeLessThan(r.첫해월여유);
    expect(r.제약연도).toBe(2033);
    expect(r.세후월소득).toBeGreaterThan(r.월주거비);
  });

  it('첫해 여유를 그대로 쓰지 않는다 — 적자 연도에 유지할 수 없는 배분을 만들지 않는다', () => {
    const r = 월예산계산(defaultInput, '반전세');
    // 10년 누적 여유(비상자금 포함)를 120개월로 나눈 값보다 크지 않다
    const 평균한도 = (defaultInput.비상자금 + 현금흐름(defaultInput).시나리오.반전세.최종누적여유) / 120;
    expect(r.배분가능액).toBeLessThanOrEqual(Math.round(평균한도) + 1);
  });

  it('주거안마다 재원이 다르다', () => {
    const 전세 = 월예산계산(defaultInput, '전세');
    const 월세 = 월예산계산(defaultInput, '월세');
    expect(전세.배분가능액).not.toBe(월세.배분가능액);
  });

  it('첫해만 보지 않고 이후 적자 연도를 함께 알려준다', () => {
    const r = 월예산계산(defaultInput, '반전세');
    // 반전세는 2031년이 적자다
    expect(r.이후적자연도).toContain(2031);
  });

  it('첫해가 적자면 배분 가능액 0 이고 적자 크기를 알려준다', () => {
    // 소득을 크게 낮추면 첫해부터 적자가 된다.
    const 적자고객: PersonaInput = { ...defaultInput, 남편세전연봉: 10_000_000 };
    const r = 월예산계산(적자고객, '전세');
    expect(r.배분가능액).toBe(0);
    expect(r.월적자).toBeGreaterThan(0);
  });

  it('기준을 명시한다', () => {
    expect(월예산계산(defaultInput, '반전세').기준).toBe('10년 지속 가능 · 원/월');
  });
});

describe('지속 가능한 월 배분액', () => {
  it('매달 그 금액을 빼도 누적 잔액이 0 아래로 내려가지 않는다', () => {
    const 시나리오 = 현금흐름(defaultInput).시나리오.반전세;
    const r = 지속가능월배분(시나리오, defaultInput.비상자금);
    let 누적 = defaultInput.비상자금;
    for (const 행 of 시나리오.연도별) {
      누적 += 행.연여유 - r.월액 * 12;
      expect(누적, `${행.연도}년 누적 잔액`).toBeGreaterThanOrEqual(-1);
    }
  });

  it('1원이라도 더 빼면 어딘가에서 음수가 된다 — 「최대」임을 확인한다', () => {
    const 시나리오 = 현금흐름(defaultInput).시나리오.반전세;
    const r = 지속가능월배분(시나리오, defaultInput.비상자금);
    let 누적 = defaultInput.비상자금;
    let 음수 = false;
    for (const 행 of 시나리오.연도별) {
      누적 += 행.연여유 - (r.월액 + 1_000) * 12;
      if (누적 < 0) 음수 = true;
    }
    expect(음수).toBe(true);
  });

  it('흑자 연도의 여유로 적자 연도를 메우는 것은 허용한다', () => {
    // 2029·2031년이 적자지만 지속 가능액이 0 보다 크다
    const r = 지속가능월배분(현금흐름(defaultInput).시나리오.반전세, defaultInput.비상자금);
    expect(r.월액).toBeGreaterThan(0);
    expect(r.제약연도).toBe(2033);
  });

  it('처음부터 메울 수 없으면 0 이다 — 적자 가구에 자동 저축을 만들지 않는다', () => {
    const 적자시나리오 = { 연도별: [{ 연도: 2027, 연여유: -12_000_000 }, { 연도: 2028, 연여유: -6_000_000 }] };
    expect(지속가능월배분(적자시나리오, 0).월액).toBe(0);
    // 비상자금이 있어도 적자가 더 크면 0
    expect(지속가능월배분(적자시나리오, 1_000_000).월액).toBe(0);
  });

  it('연도별 한도를 함께 돌려준다 — 어느 해 때문에 막혔는지 보인다', () => {
    const r = 지속가능월배분(현금흐름(defaultInput).시나리오.반전세, defaultInput.비상자금);
    expect(r.연도별한도).toHaveLength(10);
    const 최저 = r.연도별한도.reduce((a, b) => (b.한도 < a.한도 ? b : a));
    expect(최저.연도).toBe(r.제약연도);
  });
});

describe('보유자금 배분', () => {
  it('묶인 보증금을 즉시 투자 가능한 현금으로 보지 않는다', () => {
    const r = 보유자금계산(defaultInput, '반전세');
    expect(r.묶인자금).toBeGreaterThan(0);
    expect(r.투자가능현금).toBeLessThan(117_455_230);
    expect(r.기준).toBe('결혼 시점 · 원');
  });

  it('월세안은 보증금이 작아 투자 가능 현금이 더 많다', () => {
    const 반전세 = 보유자금계산(defaultInput, '반전세');
    const 월세 = 보유자금계산(defaultInput, '월세');
    expect(월세.투자가능현금).toBeGreaterThanOrEqual(반전세.투자가능현금);
  });

  it('유지하는 청약·공제회를 따로 표시한다', () => {
    const r = 보유자금계산(defaultInput, '반전세');
    expect(r.유지자금).toBe(defaultInput.남편청약저축 + defaultInput.아내공제회);
  });

  it('배분 대상이 음수가 되지 않는다', () => {
    expect(보유자금계산(defaultInput, '전세').배분대상).toBeGreaterThanOrEqual(0);
  });
});
