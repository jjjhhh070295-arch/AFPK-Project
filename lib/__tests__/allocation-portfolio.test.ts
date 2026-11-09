import { describe, expect, it } from 'vitest';

import {
  scoreStock,
  calculateResearchScore,
  calculateRegimeScore,
  classifyPick,
  exponentialDecay,
  normalize,
  가중치,
  점수라벨,
  type ScoreInput,
} from '../allocation/stock-score';
import {
  고지,
  금액배정,
  모델비중,
  비중만들기,
  비중정규화,
  상품유형,
  자산가정,
  자산군들,
  제약만들기,
  제외반영,
  조정검사,
  지표계산,
  집중제한적용,
  집중한도,
  추천안만들기,
  추천하기,
  희망차이,
  type 자산군,
} from '../allocation/portfolio';

const 기준일 = new Date('2026-11-09T00:00:00Z');

const 제약 = (덮어쓰기: Partial<Parameters<typeof 제약만들기>[0]> = {}) =>
  제약만들기({ 투자자산금액: 10_000_000, 기준일, ...덮어쓰기 });

// ---------------------------------------------------------------------------
// 종목 점수 이식 — 원본 가중치·동작 고정
// ---------------------------------------------------------------------------

describe('scoreStock 이식 (PB 938a05a lib/topPicks/scoring.ts)', () => {
  it('원본 가중치를 그대로 쓴다', () => {
    expect(가중치).toEqual({ 리서치: 0.4, 재무: 0.25, 가격: 0.15, 컨센서스: 0.15, 시장국면: 0.05 });
    const 합 = Object.values(가중치).reduce((s, v) => s + v, 0);
    expect(합).toBeCloseTo(1, 10);
  });

  it('총점은 다섯 부분 점수의 가중합이다', () => {
    const input: ScoreInput = {
      label: '샘플',
      research: [
        { publishedAt: '2026-11-08', epsRevisionPct: 10, targetPriceRevisionPct: 8, ratingRevision: 1, opinionPoint: 4, broker: 'A' },
        { publishedAt: '2026-11-05', epsRevisionPct: 4, targetPriceRevisionPct: 2, ratingRevision: 0, opinionPoint: 3, broker: 'B' },
      ],
      fundamental: { epsRevisionPct: 6, earningsGrowthPct: 22, revenueGrowthPct: 12 },
      price: { momentum20Pct: 5, momentum60Pct: 9, volatilityPct: 20 },
      consensus: { buyRatioPct: 70, targetUpsidePct: 15, targetDispersionPct: 20 },
      themes: ['반도체'],
      regimeByTheme: { 반도체: 0.5 },
      dividendYieldPct: 1.2,
    };
    const r = scoreStock(input, 기준일);
    const 기대 =
      r.researchScore * 가중치.리서치 +
      r.fundamentalScore * 가중치.재무 +
      r.priceScore * 가중치.가격 +
      r.consensusScore * 가중치.컨센서스 +
      r.regimeScore * 가중치.시장국면;
    expect(r.totalScore).toBeCloseTo(Math.round(기대 * 10) / 10, 10);
    expect(r.totalScore).toBeGreaterThan(0);
    expect(r.confidenceScore).toBeGreaterThan(0);
  });

  it('자료가 없으면 중립 50 이고 신뢰도는 0 이다 — 없는 값을 만들지 않는다', () => {
    const 빈입력: ScoreInput = {
      label: '자료없음',
      research: [],
      fundamental: { epsRevisionPct: null, earningsGrowthPct: null, revenueGrowthPct: null },
      price: { momentum20Pct: null, momentum60Pct: null, volatilityPct: null },
      consensus: { buyRatioPct: null, targetUpsidePct: null, targetDispersionPct: null },
      themes: [],
      regimeByTheme: {},
      dividendYieldPct: null,
    };
    const r = scoreStock(빈입력, 기준일);
    expect(r.researchScore).toBe(50);
    expect(r.fundamentalScore).toBe(50);
    expect(r.confidenceScore).toBe(0);
    expect(r.pickType).toBe('CORE');
  });

  it('반감기 5일 — 5일 전 자료의 가중치가 절반이다', () => {
    const 지금 = exponentialDecay('2026-11-09T00:00:00Z', 기준일);
    const 닷새전 = exponentialDecay('2026-11-04T00:00:00Z', 기준일);
    expect(지금).toBeCloseTo(1, 6);
    expect(닷새전).toBeCloseTo(0.5, 6);
  });

  it('최근 자료가 오래된 자료보다 점수에 더 들어간다', () => {
    const 최근상향 = calculateResearchScore(
      [
        { publishedAt: '2026-11-09', epsRevisionPct: 20, targetPriceRevisionPct: null, ratingRevision: null, opinionPoint: null },
        { publishedAt: '2026-10-01', epsRevisionPct: -20, targetPriceRevisionPct: null, ratingRevision: null, opinionPoint: null },
      ],
      기준일,
    );
    const 최근하향 = calculateResearchScore(
      [
        { publishedAt: '2026-11-09', epsRevisionPct: -20, targetPriceRevisionPct: null, ratingRevision: null, opinionPoint: null },
        { publishedAt: '2026-10-01', epsRevisionPct: 20, targetPriceRevisionPct: null, ratingRevision: null, opinionPoint: null },
      ],
      기준일,
    );
    expect(최근상향.score).toBeGreaterThan(85);
    expect(최근하향.score).toBeLessThan(15);
  });

  it('normalize 는 구간 밖을 0~100 으로 자르고 없는 값은 null 로 둔다', () => {
    expect(normalize(30, -20, 20)).toBe(100);
    expect(normalize(-30, -20, 20)).toBe(0);
    expect(normalize(null, -20, 20)).toBeNull();
    expect(normalize(5, 10, 10)).toBeNull();
  });

  it('국면 점수는 테마가 없으면 중립 50', () => {
    expect(calculateRegimeScore([], {}).score).toBe(50);
    expect(calculateRegimeScore(['x'], { x: 1 }).score).toBe(100);
    expect(calculateRegimeScore(['x'], { x: -1 }).score).toBe(0);
  });

  it('분류 — 저변동·배당은 DEFENSIVE, 고성장은 GROWTH', () => {
    const 공통 = { researchScore: 50, fundamentalScore: 50, priceScore: 50 };
    expect(classifyPick({ ...공통, dividendYieldPct: 3, volatilityPct: 15, earningsGrowthPct: 5, epsRevisionPct: 0 })).toBe('DEFENSIVE');
    expect(classifyPick({ ...공통, dividendYieldPct: 0, volatilityPct: 30, earningsGrowthPct: 25, epsRevisionPct: 7 })).toBe('GROWTH');
    expect(classifyPick({ ...공통, priceScore: 80, researchScore: 70, dividendYieldPct: 0, volatilityPct: 30, earningsGrowthPct: 0, epsRevisionPct: 0 })).toBe('MOMENTUM');
  });

  it('화면 라벨이 투자권유가 아님을 밝힌다 (A-2)', () => {
    expect(점수라벨).toContain('투자권유 아님');
  });
});

// ---------------------------------------------------------------------------
// 비중 수학
// ---------------------------------------------------------------------------

describe('비중 정규화·제외·집중 제한', () => {
  it('모델 비중 세 개 모두 합이 100 이다', () => {
    (['안정형', '균형형', '성장형'] as const).forEach((성향) => {
      const 합 = 자산군들.reduce((s, a) => s + 모델비중[성향][a], 0);
      expect(합).toBe(100);
    });
  });

  it('성향이 올라가면 주식 비중이 커진다', () => {
    const 주식 = (성향: '안정형' | '균형형' | '성장형') =>
      모델비중[성향].국내주식 + 모델비중[성향].해외주식;
    expect(주식('안정형')).toBeLessThan(주식('균형형'));
    expect(주식('균형형')).toBeLessThan(주식('성장형'));
  });

  it('반올림 잔여를 예금성에 붙여 합이 정확히 100 이다', () => {
    const w = 비중정규화({ 국내주식: 33.3, 해외주식: 33.3, 채권: 33.3, 예금성: 0, '금·실물': 0 });
    expect(자산군들.reduce((s, a) => s + w[a], 0)).toBe(100);
  });

  it('전부 0 이면 예금성 100% 로 둔다', () => {
    const w = 비중정규화({ 국내주식: 0, 해외주식: 0, 채권: 0, 예금성: 0, '금·실물': 0 });
    expect(w.예금성).toBe(100);
  });

  it('제외한 자산군은 0 이 되고 남은 비중 합은 100 이다', () => {
    const w = 제외반영(모델비중.균형형, ['해외주식', '금·실물']);
    expect(w.해외주식).toBe(0);
    expect(w['금·실물']).toBe(0);
    expect(자산군들.reduce((s, a) => s + w[a], 0)).toBe(100);
  });

  it('전부 제외하면 예금성 100% 로 떨어진다', () => {
    const w = 제외반영(모델비중.균형형, [...자산군들] as 자산군[]);
    expect(w.예금성).toBe(100);
  });

  it('집중 제한이 한 자산군 최대 비중을 넘기지 않는다', () => {
    const { 비중, 적용 } = 집중제한적용({ 국내주식: 90, 해외주식: 10, 채권: 0, 예금성: 0, '금·실물': 0 });
    expect(비중.국내주식).toBeLessThanOrEqual(집중한도.자산군최대);
    expect(비중.예금성).toBeGreaterThanOrEqual(집중한도.예금성최소);
    expect(적용.length).toBeGreaterThan(0);
    expect(자산군들.reduce((s, a) => s + 비중[a], 0)).toBe(100);
  });

  it('예금성을 제외하면 유동성 가드를 억지로 넣지 않는다', () => {
    const { 비중 } = 집중제한적용({ 국내주식: 50, 해외주식: 30, 채권: 20, 예금성: 0, '금·실물': 0 }, ['예금성']);
    expect(비중.예금성).toBe(0);
    expect(자산군들.reduce((s, a) => s + 비중[a], 0)).toBe(100);
  });
});

// ---------------------------------------------------------------------------
// 제약 어댑터와 비중 생성
// ---------------------------------------------------------------------------

describe('제약만들기 어댑터', () => {
  it('음수 투자금·손실률 입력을 정리한다', () => {
    const c = 제약({ 투자자산금액: -100, 감내손실: -15, 투자기간개월: -3 });
    expect(c.투자금).toBe(0);
    expect(c.감내손실).toBe(15);
    expect(c.투자기간개월).toBe(0);
  });

  it('없는 값을 만들어 넣지 않는다', () => {
    const c = 제약();
    expect(c.감내손실).toBeNull();
    expect(c.희망수익률).toBeNull();
    expect(c.해외선호).toBeNull();
    expect(c.기준일).toBe('2026-11-09');
  });

  it('자산군이 아닌 제외 값은 버린다', () => {
    const c = 제약만들기({ 투자자산금액: 100, 기준일, 제외: ['없는자산군' as 자산군] });
    expect(c.제외).toEqual([]);
  });
});

describe('비중만들기', () => {
  it('사용 시점이 3년 안이면 주식을 줄이고 예금성을 늘린다', () => {
    const 짧게 = 비중만들기('성장형', 제약({ 투자기간개월: 24 })).비중;
    const 길게 = 비중만들기('성장형', 제약({ 투자기간개월: 120 })).비중;
    expect(짧게.국내주식 + 짧게.해외주식).toBeLessThan(길게.국내주식 + 길게.해외주식);
    expect(짧게.예금성).toBeGreaterThan(길게.예금성);
  });

  it('선호는 주식 안에서만 옮기고 주식 합은 유지한다', () => {
    const 기본 = 비중만들기('균형형', 제약({ 투자기간개월: 120 })).비중;
    const 해외 = 비중만들기('균형형', 제약({ 투자기간개월: 120, 해외선호: 'global' })).비중;
    const 국내 = 비중만들기('균형형', 제약({ 투자기간개월: 120, 해외선호: 'kr' })).비중;
    expect(해외.해외주식).toBeGreaterThan(기본.해외주식);
    expect(국내.국내주식).toBeGreaterThan(기본.국내주식);
    expect(해외.국내주식 + 해외.해외주식).toBeCloseTo(기본.국내주식 + 기본.해외주식, 0);
    // 원본과 같은 ±9%p 제한
    expect(해외.해외주식 - 기본.해외주식).toBeLessThanOrEqual(9);
  });

  it('비상자금이 없으면 예금성을 더 둔다', () => {
    const 있음 = 비중만들기('균형형', 제약({ 비상자금확보: true })).비중;
    const 없음 = 비중만들기('균형형', 제약({ 비상자금확보: false })).비중;
    expect(없음.예금성).toBeGreaterThan(있음.예금성);
  });

  it('어떤 조건에서도 합은 100 이고 음수가 없다', () => {
    const 경우 = [
      제약({ 투자기간개월: 1 }),
      제약({ 투자기간개월: 600, 해외선호: 'global', 비상자금확보: false }),
      제약({ 제외: ['채권', '금·실물'] }),
      제약({ 제외: ['국내주식', '해외주식', '금·실물'] }),
    ];
    경우.forEach((c) => {
      (['안정형', '균형형', '성장형'] as const).forEach((성향) => {
        const { 비중 } = 비중만들기(성향, c);
        expect(자산군들.reduce((s, a) => s + 비중[a], 0)).toBe(100);
        자산군들.forEach((a) => expect(비중[a]).toBeGreaterThanOrEqual(0));
      });
    });
  });
});

// ---------------------------------------------------------------------------
// 지표 — 희망수익률에 맞춰 올리지 않는다
// ---------------------------------------------------------------------------

describe('지표와 희망수익률', () => {
  it('기대수익률은 자산 가정 × 비중이다', () => {
    const 비중 = { 국내주식: 0, 해외주식: 0, 채권: 0, 예금성: 100, '금·실물': 0 };
    expect(지표계산(비중).기대수익률).toBe(자산가정.예금성.기대수익률);
    const 반반 = { 국내주식: 50, 해외주식: 0, 채권: 0, 예금성: 50, '금·실물': 0 };
    // 표시는 소수 첫째 자리로 반올림한다 (4.75 → 4.8)
    expect(지표계산(반반).기대수익률).toBe(
      Math.round(((자산가정.국내주식.기대수익률 + 자산가정.예금성.기대수익률) / 2) * 10) / 10,
    );
  });

  it('희망수익률을 높게 적어도 기대수익률이 올라가지 않는다 (preferenceAdjustedMetrics 미이식)', () => {
    const 보통 = 추천안만들기('성장형', 제약({ 투자기간개월: 120 }));
    const 욕심 = 추천안만들기('성장형', 제약({ 투자기간개월: 120, 희망수익률: 30 }));
    expect(욕심.지표.기대수익률).toBe(보통.지표.기대수익률);
    expect(욕심.희망.차이).toBeLessThan(0);
    expect(욕심.희망.안내).toContain('낮습니다');
  });

  it('희망수익률이 없으면 차이를 만들지 않는다', () => {
    expect(희망차이(지표계산(모델비중.균형형), null)).toEqual({ 차이: null, 안내: null });
  });

  it('원금보장 비중은 예금성뿐이라고 밝힌다', () => {
    const 지표 = 지표계산(모델비중.안정형);
    expect(지표.원금보장비중).toBe(모델비중.안정형.예금성);
    expect(지표.주의.join(' ')).toContain('채권·채권 ETF는 원금보장이 아닙니다');
  });
});

// ---------------------------------------------------------------------------
// 금액·추천안
// ---------------------------------------------------------------------------

describe('금액배정', () => {
  it('합계가 투자금과 정확히 맞고 원 단위다', () => {
    const 비중 = { 국내주식: 13, 해외주식: 27, 채권: 41, 예금성: 13, '금·실물': 6 };
    [0, 1, 999, 1_234_567, 10_000_000].forEach((투자금) => {
      const 금액 = 금액배정(투자금, 비중);
      expect(자산군들.reduce((s, a) => s + 금액[a], 0)).toBe(투자금);
      자산군들.forEach((a) => {
        expect(Number.isInteger(금액[a])).toBe(true);
        expect(금액[a]).toBeGreaterThanOrEqual(0);
      });
    });
  });

  it('투자금을 넘기지 않는다', () => {
    const 비중 = { 국내주식: 0, 해외주식: 0, 채권: 0, 예금성: 0, '금·실물': 100 };
    const 금액 = 금액배정(1_000_001, 비중);
    expect(금액['금·실물']).toBeLessThanOrEqual(1_000_001);
    expect(자산군들.reduce((s, a) => s + 금액[a], 0)).toBe(1_000_001);
  });
});

describe('추천하기', () => {
  it('세 가지 안을 내고 고지를 붙인다', () => {
    const r = 추천하기(제약({ 투자기간개월: 120 }));
    expect(r.추천.map((a) => a.성향)).toEqual(['안정형', '균형형', '성장형']);
    expect(r.고지).toBe(고지);
    expect(r.추천[0]?.신뢰도).toBe('가정 기반');
  });

  it('같은 입력·같은 기준일이면 같은 결과다', () => {
    const a = 추천하기(제약({ 투자기간개월: 120, 해외선호: 'global' }));
    const b = 추천하기(제약({ 투자기간개월: 120, 해외선호: 'global' }));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('투자금 0원은 불가사유를 돌려주고 가짜 배정을 만들지 않는다', () => {
    const r = 추천하기(제약({ 투자자산금액: 0 }));
    r.추천.forEach((안) => {
      expect(안.배정).toEqual([]);
      expect(안.불가사유).toContain('0원');
    });
  });

  it('개별 종목·티커를 내놓지 않는다 (A-2)', () => {
    const r = 추천하기(제약({ 투자기간개월: 120 }));
    const 글 = JSON.stringify(r);
    ['삼성전자', '브라질', '단일종목', '개별주', 'ELS', '티커'].forEach((말) => {
      expect(글).not.toContain(말);
    });
    r.추천.forEach((안) =>
      안.배정.forEach((b) => expect(b.상품유형).toEqual(상품유형[b.자산군])),
    );
  });

  it('모든 자산군을 제외하면 예금성만 남고 안내한다', () => {
    const r = 추천하기(제약({ 제외: [...자산군들] as 자산군[] }));
    expect(r.주의.join(' ')).toContain('모든 자산군을 제외');
    r.추천.forEach((안) => {
      expect(안.배정.map((b) => b.자산군)).toEqual(['예금성']);
    });
  });

  it('감내손실을 넘으면 더 안정적인 안을 권한다', () => {
    const 안 = 추천안만들기('성장형', 제약({ 투자기간개월: 120, 감내손실: 3 }));
    expect(안.이유.join(' ')).toContain('감내 가능하다고 적은 3% 보다 큽니다');
  });

  it('적용한 집중 제한을 결과에 기록한다', () => {
    expect(추천안만들기('균형형', 제약()).한도).toEqual(집중한도);
  });

  it('배정 금액 합이 투자금(상위 배분 한도)을 넘지 않는다', () => {
    const r = 추천하기(제약({ 투자자산금액: 7_654_321, 투자기간개월: 60 }));
    r.추천.forEach((안) => {
      const 합 = 안.배정.reduce((s, b) => s + b.금액, 0);
      expect(합).toBeLessThanOrEqual(7_654_321);
      expect(합).toBe(7_654_321);
    });
  });
});

describe('조정검사', () => {
  const c = 제약({ 투자자산금액: 1_000_000 });

  it('합이 100% 가 아니면 적용하지 않는다', () => {
    const r = 조정검사({ 국내주식: 50, 해외주식: 20, 채권: 10, 예금성: 10, '금·실물': 0 }, c);
    expect(r.유효).toBe(false);
    expect(r.사유).toContain('100%');
  });

  it('음수 비중을 적용하지 않는다', () => {
    const r = 조정검사({ 국내주식: -10, 해외주식: 60, 채권: 30, 예금성: 20, '금·실물': 0 }, c);
    expect(r.유효).toBe(false);
  });

  it('제외한 자산군에 비중이 들어가면 막는다', () => {
    const r = 조정검사(
      { 국내주식: 0, 해외주식: 40, 채권: 40, 예금성: 20, '금·실물': 0 },
      제약({ 투자자산금액: 1_000_000, 제외: ['해외주식'] }),
    );
    expect(r.유효).toBe(false);
    expect(r.사유).toContain('해외주식');
  });

  it('합이 100% 면 통과한다', () => {
    expect(조정검사({ 국내주식: 20, 해외주식: 20, 채권: 40, 예금성: 15, '금·실물': 5 }, c)).toEqual({
      유효: true,
      사유: null,
    });
  });
});

describe('자산 가정 표시', () => {
  it('모든 자산군 가정에 출처와 확인필요 표시가 있다', () => {
    자산군들.forEach((a) => {
      expect(자산가정[a].출처).toContain('가정');
      expect(자산가정[a].확인필요).toBe(true);
    });
  });

  it('예금성만 원금보장이다', () => {
    자산군들.forEach((a) => {
      expect(자산가정[a].원금보장).toBe(a === '예금성');
    });
  });
});
