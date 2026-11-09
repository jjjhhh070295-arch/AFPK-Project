/**
 * 주택 실거래가 조회 — fixture 기반 테스트.
 *
 * 입력 검증, 응답 파싱, 해제 거래 제외, 중간값 계산, 빈 결과, 포털 오류를 다룬다.
 * 인증키가 없어도 돌아간다 — 네트워크를 타지 않는다.
 */

import { describe, expect, it } from 'vitest';

import {
  거래목록파싱,
  결과만들기,
  대표금액,
  상한,
  전체건수,
  조건검증,
  조건일치,
  조회월들,
  중간값,
  집계,
  이번달,
  헤더읽기,
  type 조회조건,
} from '../housing';
import { authErrorXml, emptyXml, fixtureXml, limitErrorXml } from '../housing-fixture';
import { defaultGoals, findGoal, updateGoal, type FinancialGoal } from '../../goals';

const 기준시각 = new Date('2026-11-09T01:00:00.000Z');
const 조건: 조회조건 = { 지역코드: '11110', 개월수: 12, 종료월: '202610', 단지: '데모아파트', 전용면적최소: 83.95, 전용면적최대: 85.95 };

describe('입력 검증', () => {
  it('지역코드는 5자리 숫자여야 한다', () => {
    for (const bad of ['', '1111', '111101', '서울시', '1111a']) {
      const r = 조건검증({ lawdCd: bad }, 기준시각);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.메시지).toContain('지역코드');
    }
    expect(조건검증({ lawdCd: '11110' }, 기준시각).ok).toBe(true);
  });

  it('조회 기간 기본값은 12개월이고 상한은 24개월이다', () => {
    const 기본 = 조건검증({ lawdCd: '11110' }, 기준시각);
    expect(기본.ok && 기본.조건.개월수).toBe(상한.기본개월수);
    expect(상한.기본개월수).toBe(12);
    expect(조건검증({ lawdCd: '11110', months: '24' }, 기준시각).ok).toBe(true);
    for (const bad of ['0', '25', '-3', '1.5', 'abc']) {
      expect(조건검증({ lawdCd: '11110', months: bad }, 기준시각).ok).toBe(false);
    }
  });

  it('종료월은 YYYYMM 이고 이번 달보다 뒤일 수 없다', () => {
    expect(조건검증({ lawdCd: '11110', endMonth: '202610' }, 기준시각).ok).toBe(true);
    expect(조건검증({ lawdCd: '11110', endMonth: '2026-10' }, 기준시각).ok).toBe(false);
    expect(조건검증({ lawdCd: '11110', endMonth: '202613' }, 기준시각).ok).toBe(false);
    const 미래 = 조건검증({ lawdCd: '11110', endMonth: '202712' }, 기준시각);
    expect(미래.ok).toBe(false);
    if (!미래.ok) expect(미래.메시지).toContain('이번 달보다 뒤일 수 없습니다');
  });

  it('종료월을 비우면 이번 달을 쓴다', () => {
    const r = 조건검증({ lawdCd: '11110' }, 기준시각);
    expect(r.ok && r.조건.종료월).toBe(이번달(기준시각));
  });

  it('전용면적 범위를 검증한다', () => {
    expect(조건검증({ lawdCd: '11110', areaMin: '0' }, 기준시각).ok).toBe(false);
    expect(조건검증({ lawdCd: '11110', areaMax: '501' }, 기준시각).ok).toBe(false);
    const 역순 = 조건검증({ lawdCd: '11110', areaMin: '90', areaMax: '80' }, 기준시각);
    expect(역순.ok).toBe(false);
    if (!역순.ok) expect(역순.메시지).toContain('최소값이 최대값보다 큽니다');
    expect(조건검증({ lawdCd: '11110', areaMin: '59.9', areaMax: '85.1' }, 기준시각).ok).toBe(true);
  });

  it('단지명이 지나치게 길면 거절한다', () => {
    expect(조건검증({ lawdCd: '11110', aptNm: 'ㄱ'.repeat(61) }, 기준시각).ok).toBe(false);
  });

  it('조회 월 목록이 종료월에서 거꾸로 개월 수만큼 만들어진다', () => {
    expect(조회월들({ ...조건, 개월수: 3, 종료월: '202601' })).toEqual(['202511', '202512', '202601']);
    expect(조회월들({ ...조건, 개월수: 12, 종료월: '202610' })).toHaveLength(12);
    expect(조회월들({ ...조건, 개월수: 12, 종료월: '202610' })[0]).toBe('202511');
  });
});

describe('응답 파싱', () => {
  it('fixture 응답에서 거래를 읽는다', () => {
    const 거래들 = 거래목록파싱(fixtureXml());
    expect(거래들).toHaveLength(8);
    const 첫 = 거래들[0]!;
    // 응답은 만 원 단위에 쉼표·공백이 섞여 온다 → 원 단위로 바꾼다
    expect(첫.거래금액).toBe(1_320_000_000);
    expect(첫.단지).toBe('데모아파트');
    expect(첫.전용면적).toBe(84.95);
    expect(첫.층).toBe(12);
    expect(첫.건축연도).toBe(2016);
    expect(첫.거래일).toBe('2026-09-12');
    expect(첫.해제됨).toBe(false);
  });

  it('월·일을 두 자리로 맞춘다', () => {
    const 거래들 = 거래목록파싱(fixtureXml());
    expect(거래들.find(t => t.층 === 3)!.거래일).toBe('2026-06-09');
  });

  it('해제 신고된 거래를 표시한다', () => {
    const 해제 = 거래목록파싱(fixtureXml()).filter(t => t.해제됨);
    expect(해제).toHaveLength(1);
    expect(해제[0]!.거래금액).toBe(1_990_000_000);
  });

  it('전체 건수와 헤더를 읽는다', () => {
    expect(전체건수(fixtureXml())).toBe(8);
    expect(헤더읽기(fixtureXml())).toEqual({ 코드: '000', 메시지: 'OK' });
    expect(전체건수(emptyXml)).toBe(0);
    expect(거래목록파싱(emptyXml)).toEqual([]);
  });

  it('인증키·한도 오류 응답의 코드를 읽는다', () => {
    expect(헤더읽기(authErrorXml).코드).toBe('30');
    // 실제 응답은 returnAuthMsg 에 한국어, errMsg 에 영문 상수를 담는다 (2026-11-09 확인).
    expect(헤더읽기(authErrorXml).메시지).toBe('등록되지 않은 서비스키');
    expect(헤더읽기(limitErrorXml).코드).toBe('22');
  });

  it('빈 문자열·깨진 XML 에서도 던지지 않는다', () => {
    expect(거래목록파싱('')).toEqual([]);
    expect(거래목록파싱('<response><body><items><item></item></items></body></response>')).toHaveLength(1);
    expect(전체건수('<response/>')).toBeNull();
  });
});

describe('집계', () => {
  it('중간값은 홀수·짝수 모두 맞다', () => {
    expect(중간값([3, 1, 2])).toBe(2);
    expect(중간값([4, 1, 3, 2])).toBe(2.5);
    expect(중간값([])).toBe(0);
    expect(중간값([7])).toBe(7);
  });

  it('이상치가 섞여도 중간값이 평균보다 덜 흔들린다', () => {
    const 값 = [100, 110, 120, 130, 10_000];
    const s = 집계(값.map(v => ({ 거래금액: v }) as never), '테스트')!;
    expect(s.중간값).toBe(120);
    expect(s.평균).toBeGreaterThan(s.중간값);
  });

  it('해제 거래를 집계에서 빼고 중간값을 낸다', () => {
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: true, 잘림: false, 조회시각: 기준시각.toISOString() });
    expect(결과.해제제외).toBe(1);
    expect(결과.해제제외전체).toBe(1);
    // 조건 일치 5건: 132,000 / 128,500 / 141,000 / 126,000 / 135,500 (만 원)
    expect(결과.일치).toHaveLength(5);
    expect(결과.일치집계!.건수).toBe(5);
    expect(결과.일치집계!.중간값).toBe(1_320_000_000);
    expect(결과.일치집계!.최저).toBe(1_260_000_000);
    expect(결과.일치집계!.최고).toBe(1_410_000_000);
    expect(결과.일치집계!.평균).toBe(1_326_000_000);
    // 해제된 19.9억 건은 최고값에 들어가지 않는다
    expect(결과.일치집계!.최고).toBeLessThan(1_990_000_000);
    expect(대표금액(결과)).toBe(1_320_000_000);
  });

  it('조건에 맞지 않는 거래는 참고 목록으로 간다', () => {
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: true, 잘림: false });
    // 59.88㎡ 1건 + 다른 단지 1건
    expect(결과.참고).toHaveLength(2);
    expect(결과.참고.every(t => !결과.일치.includes(t))).toBe(true);
  });

  it('단지명 공백 차이는 같은 단지로 본다', () => {
    const 거래 = 거래목록파싱(fixtureXml())[0]!;
    expect(조건일치(거래, { ...조건, 단지: '데모 아파트' })).toBe(true);
    expect(조건일치(거래, { ...조건, 단지: '다른아파트' })).toBe(false);
  });

  it('면적 조건을 벗어나면 일치가 아니다', () => {
    const 거래 = 거래목록파싱(fixtureXml())[0]!;
    expect(조건일치(거래, { ...조건, 전용면적최소: 90, 전용면적최대: 100 })).toBe(false);
    expect(조건일치(거래, { 지역코드: '11110', 개월수: 12, 종료월: '202610' })).toBe(true);
  });

  it('최근 거래가 먼저 온다', () => {
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: true, 잘림: false });
    const 날짜들 = 결과.일치.map(t => t.거래일);
    expect(날짜들).toEqual([...날짜들].sort((a, b) => b.localeCompare(a)));
  });

  it('거래가 적으면 표본부족 경고를 켠다', () => {
    const 적음 = 결과만들기(거래목록파싱(fixtureXml(3)), 조건, { 데모: true, 잘림: false });
    expect(적음.일치).toHaveLength(3);
    expect(적음.표본부족).toBe(true);
    const 충분 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: true, 잘림: false });
    expect(충분.표본부족).toBe(false);
  });

  it('결과가 없으면 집계가 null 이고 표본부족 경고도 뜨지 않는다', () => {
    const 결과 = 결과만들기(거래목록파싱(emptyXml), 조건, { 데모: false, 잘림: false });
    expect(결과.일치).toEqual([]);
    expect(결과.일치집계).toBeNull();
    expect(결과.표본부족).toBe(false);
    expect(대표금액(결과)).toBeNull();
  });

  it('해제제외는 조건에 맞는 거래만 센다 — 시군구 전체 기준이 아니다', () => {
    // 화면은 이 수를 「조건에 맞는 거래 N건」 옆에 쓴다. 전체 기준을 쓰면 조건에 맞는
    // 거래가 엉뚱한 수 때문에 빠진 것처럼 읽힌다 (실제 응답: 전체 107건 vs 조건 1건).
    const 거래들 = 거래목록파싱(fixtureXml());
    // 조건에 맞지 않는(다른 단지) 해제 거래를 하나 더 섞는다.
    const 섞음: typeof 거래들 = [
      ...거래들,
      { ...거래들[0]!, 단지: '남의아파트', 거래일: '2026-03-03', 해제됨: true, 해제일: '26.04.01' },
      { ...거래들[0]!, 단지: '남의아파트', 거래일: '2026-02-02', 해제됨: true, 해제일: '26.03.01' },
    ];
    const 결과 = 결과만들기(섞음, 조건, { 데모: true, 잘림: false, 조회시각: 기준시각.toISOString() });

    // 조건(단지 '데모아파트', 83.95~85.95㎡)에 맞는 해제는 fixture 의 1건뿐이다.
    expect(결과.해제제외).toBe(1);
    // 같은 응답 전체로는 3건 — 참고용으로 따로 들고 있는다.
    expect(결과.해제제외전체).toBe(3);
    // 섞어 넣은 해제 거래가 집계·목록에 들어가지 않는다.
    expect(결과.일치).toHaveLength(5);
    expect(결과.참고.some(t => t.단지 === '남의아파트')).toBe(false);
  });

  it('조건에 단지·면적이 없으면 두 기준이 같아진다', () => {
    const 넓은조건: 조회조건 = { 지역코드: '11110', 개월수: 12, 종료월: '202610' };
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 넓은조건, { 데모: true, 잘림: false, 조회시각: 기준시각.toISOString() });
    expect(결과.해제제외).toBe(결과.해제제외전체);
    expect(결과.해제제외).toBe(1);
  });

  it('데모·잘림 표시와 조회시각을 결과에 담는다', () => {
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: true, 잘림: true, 조회시각: 기준시각.toISOString() });
    expect(결과.데모).toBe(true);
    expect(결과.잘림).toBe(true);
    expect(결과.조회시각).toBe(기준시각.toISOString());
    expect(결과.일치집계!.기간).toBe('2025-11 ~ 2026-10');
  });
});

describe('조회 결과를 목표에 적용', () => {
  it('중간값을 적용하면 해당 고객의 주택 목표 금액과 출처만 바뀐다', () => {
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: false, 잘림: false, 조회시각: 기준시각.toISOString() });
    const 금액 = 대표금액(결과)!;
    const before = defaultGoals();
    const after = updateGoal(before, 'goal-housing', go => ({
      ...go,
      targetAmount: 금액,
      source: { kind: 'market-lookup', label: '국토교통부 아파트 매매 실거래가 · 중간값', referenceDate: 결과.일치집계!.기간, checkedAt: 결과.조회시각 },
    }));
    const housing = findGoal(after, 'housing')!;
    expect(housing.targetAmount).toBe(1_320_000_000);
    expect(housing.source.kind).toBe('market-lookup');
    expect(housing.source.checkedAt).toBe(기준시각.toISOString());

    // 다른 목표는 그대로다
    for (const type of ['marriage', 'childcare', 'vehicle', 'retirement'] as const) {
      expect(findGoal(after, type)).toEqual(findGoal(before, type));
    }
  });

  it('적용하지 않으면 목표금액이 바뀌지 않는다', () => {
    const goals = defaultGoals();
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: false, 잘림: false });
    expect(대표금액(결과)).toBe(1_320_000_000);
    // 조회만 했을 뿐 적용하지 않았다
    expect(findGoal(goals, 'housing')!.targetAmount).toBeNull();
  });

  it('주택 목표 금액이 희망매매가에만 반영된다', async () => {
    const { applyGoalsToInput } = await import('../../goals');
    const { defaultInput } = await import('../../data/persona');
    const goals = updateGoal(defaultGoals(), 'goal-housing', go => ({ ...go, selected: true, targetAmount: 1_320_000_000 } as FinancialGoal));
    const out = applyGoalsToInput(defaultInput, goals);
    expect(out.희망매매가).toBe(1_320_000_000);
    expect(out.결혼비용).toBe(defaultInput.결혼비용);
    expect(out.반전세보증금).toBe(defaultInput.반전세보증금);
  });
});
