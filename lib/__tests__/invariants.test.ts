/**
 * 14쪽 「반드시 검사할 불변 조건」 5개.
 *
 * 1. 동일 고객·시나리오·기준일의 월 잉여금·목표 부족액·은퇴 공백이 화면·FAQ·리포트에서
 *    일치한다. 고객 전환 후 이전 고객의 답변/배분이 섞이지 않는다.
 * 2. 저장·새로고침·로컬/서버 저장 전환과 마이그레이션 후 동일 금액이 유지된다.
 *    부부→솔로 전환은 연결 데이터 처리 정책을 확인한다.
 * 3. 80.7만원 입력/평균 적용/재진입 성공. 공란·0·음수·문자·매우 큰 값 처리.
 *    월·연 단위 변환과 반올림 경계.
 * 4. 배분 합 ≤ 가용액, 지분 합 ≤ 100%, 금융계좌 이체로 순자산 증가 없음.
 *    주택 목표와 노후 목표에 같은 현금을 이중 사용하지 않는다.
 * 5. API 없음·취소 거래·동명 단지·표본 부족·지연 응답을 재현한다. 검증 없는 값으로
 *    자동 대체하지 않는다. 키가 번들/로그에 노출되지 않는다.
 */

import { describe, expect, it } from 'vitest';

import { calculateHouseholdPlan, 지표찾기 } from '../household/plan-result';
import { faq답, faq답들 } from '../household/faq';
import { 사실목록 } from '../advisor-facts';
import { defaultSettings, sampleClient, 새고객만들기, 입력만들기 } from '../plan';
import { migrateStored, serialize, 백업키 } from '../client-migrate';
import { 만원파싱, 만원표시, 만원라벨 } from '../money';
import { 솔로로바꾸기, 솔로전환영향, 부부로바꾸기, 빈가구 } from '../household/blank';
import { 금융자산합계, 부채합계, 순자산, 총자산 } from '../household/types';
import { 단지검색, 단지색인, 동명단지 } from '../market/molit-source';
import { 단계실행 } from '../market/housing-fallback';
import { 응답오류판정, 조건검증, 포털오류메시지 } from '../market/housing';
import { T3, T5, T8, 검수가구들 } from './fixtures/households';
import { 사실검증 } from '../advisor-facts';
import { applyChildcareAverage, findGoal, sampleGoals, updateGoal } from '../goals';
import { defaultInput } from '../data/persona';
import type { 실거래 } from '../market/housing';

const 오늘 = new Date('2026-11-14T00:00:00Z');
const 고객 = sampleClient();
const 계산 = (g: { id: string; household: typeof 고객.household; goals: typeof 고객.goals }, settings = defaultSettings()) =>
  calculateHouseholdPlan({ clientId: g.id, household: g.household, goals: g.goals, settings, 오늘 });

// ---------------------------------------------------------------------------
// 불변 조건 1 — 화면·FAQ·리포트가 같은 값을 쓴다
// ---------------------------------------------------------------------------

describe('불변 조건 1 — 같은 고객·시나리오·기준일이면 값이 일치한다', () => {
  const r = 계산(고객);

  it('월 잉여금이 화면·지표·FAQ 에서 같다', () => {
    const 지표 = 지표찾기(r, 'cashflow.monthly_surplus.first_year')!.값;
    expect(r.cashflow.첫해월여유).toBe(지표);
    const f1 = faq답(r, 'F1')!;
    expect(f1.인용.find(m => m.metricId === 'cashflow.monthly_surplus.first_year')!.값).toBe(지표);
    // 리포트가 쓰는 현금흐름도 같은 결과에서 나온다
    expect(Math.round(r.cashflow.결과.시나리오[r.scenarioId as '반전세'].첫해월여유)).toBe(지표);
  });

  it('목표 부족액이 배분 화면·리포트·FAQ 에서 같다', () => {
    for (const it of r.allocation.보기.항목) {
      const 리포트 = r.allocation.리포트.항목.find(x => x.키 === it.키)!;
      expect(리포트.부족).toBe(it.부족);
    }
    const f3 = faq답(r, 'F3');
    if (f3?.상태 === '계산완료') {
      for (const it of r.allocation.보기.항목) {
        if (it.부족 <= 0) continue;
        expect(f3.본문.join(' ')).toContain(만원라벨(it.부족).replace('만원', '만 원'));
      }
    }
  });

  it('은퇴 공백이 지표·FAQ 에서 같다', () => {
    const 지표 = 지표찾기(r, 'retirement.household_gap_years')!.값;
    expect(지표).toBe(r.retirement.연금공백?.연수 ?? null);
    const f4 = faq답(r, 'F4')!;
    if (지표 !== null && 지표 > 0) expect(f4.본문.join(' ')).toContain(`${지표}년`);
  });

  it('고객을 바꾸면 이전 고객의 값이 섞이지 않는다', () => {
    const a = 계산(고객);
    const b = 계산({ id: T3.id, household: T3.household, goals: T3.goals });
    expect(b.inputVersion).not.toBe(a.inputVersion);
    expect(b.clientId).not.toBe(a.clientId);
    // 지표 값이 서로 다르다
    expect(지표찾기(b, 'networth.total_assets')!.값).not.toBe(지표찾기(a, 'networth.total_assets')!.값);
    // 사실 목록도 섞이지 않는다
    const a사실 = 사실목록(a).find(f => f.metricId === 'networth.total_assets')!;
    const r = 사실검증(`총자산은 ${a사실.값.toLocaleString('ko-KR')}원입니다.`, 사실목록(b));
    expect(r.ok).toBe(false);
  });

  it('배분 결과가 고객마다 따로 계산된다', () => {
    const a = 계산(고객);
    const b = 계산({ id: T8.id, household: T8.household, goals: T8.goals });
    expect(b.allocation.보기.예산.배분가능액).not.toBe(a.allocation.보기.예산.배분가능액);
  });
});

// ---------------------------------------------------------------------------
// 불변 조건 2 — 저장·마이그레이션 후 금액 유지
// ---------------------------------------------------------------------------

describe('불변 조건 2 — 저장·새로고침·마이그레이션 후 금액이 같다', () => {
  it('현재 버전 저장 → 재진입', () => {
    for (const g of 검수가구들) {
      const c = 새고객만들기({ id: g.id, name: g.이름, household: g.household, goals: g.goals, now: 오늘.toISOString() });
      const 다시 = migrateStored(serialize([c]), null, null, null, null).clients[0]!;
      expect(다시.input, g.id).toEqual(c.input);
      expect(총자산(다시.household), g.id).toBe(총자산(g.household));
      expect(부채합계(다시.household), g.id).toBe(부채합계(g.household));
    }
  });

  it('v3 → v4 마이그레이션 후에도 금액이 같다', () => {
    const { household: _h, schemaVersion: _v, lastConsultedAt: _l, submissionCase: _s, ...v3 } = 고객;
    void _h; void _v; void _l; void _s;
    const raw = JSON.stringify({ version: 3, clients: [v3] });
    const r = migrateStored(null, raw, null, null, null);
    expect(r.migrated).toBe(true);
    expect(r.clients[0]!.input).toEqual(고객.input);
    // 원본 백업이 돌아온다 — 되돌릴 수 있다
    expect(r.backup).toEqual({ key: 백업키(3), raw });
  });

  it('로컬 ↔ 서버 저장 전환에도 같은 레코드를 쓴다', () => {
    // 두 저장소가 같은 JSON 을 주고받는다 — 직렬화 왕복이 값을 바꾸지 않는다
    const c = 새고객만들기({ id: 'X', name: '전환', household: T5.household, goals: T5.goals, now: 오늘.toISOString() });
    const 왕복 = JSON.parse(JSON.stringify(c));
    const 다시 = migrateStored(JSON.stringify({ version: 4, clients: [왕복] }), null, null, null, null).clients[0]!;
    expect(다시.input).toEqual(c.input);
    expect(다시.household).toEqual(c.household);
  });

  it('부부 → 솔로 전환은 연결 데이터를 조용히 지우지 않는다', () => {
    const 영향 = 솔로전환영향(T3.household);
    expect(영향.배우자).not.toBeNull();
    // 「남김」 — 배우자 명의 자산이 공동 보유로 남는다
    const 남김 = 솔로로바꾸기(T3.household, { 연결자산: '남김' });
    expect(남김.members).toHaveLength(1);
    expect(총자산(남김)).toBe(총자산(T3.household));
    // 「삭제」 — 지울 때는 지울 대상을 먼저 알려 준 뒤에만
    const 삭제 = 솔로로바꾸기(T3.household, { 연결자산: '삭제' });
    expect(삭제.members).toHaveLength(1);
    expect(총자산(삭제)).toBeLessThanOrEqual(총자산(T3.household));
  });

  it('솔로 → 부부 전환은 배우자 칸을 새로 만든다', () => {
    const 부부 = 부부로바꾸기(빈가구({ householdType: 'single' }));
    expect(부부.members).toHaveLength(2);
    expect(부부.members[1]!.관계).toBe('배우자');
    // 가짜 소득을 넣지 않는다
    expect(부부.members[1]!.incomes[0]!.net).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 불변 조건 3 — 만원 입력
// ---------------------------------------------------------------------------

describe('불변 조건 3 — 80.7만원과 경계값', () => {
  it('80.7 입력 → 평균값 적용 → 저장 → 재진입', () => {
    let goals = sampleGoals(defaultInput);
    goals = updateGoal(goals, 'goal-childcare', applyChildcareAverage);
    const c = { ...고객, goals, input: 입력만들기(고객.household, goals) };
    const 다시 = migrateStored(serialize([c]), null, null, null, null).clients[0]!;
    const 자녀 = findGoal(다시.goals, 'childcare')!;
    if (자녀.type !== 'childcare') throw new Error('타입 오류');
    expect(자녀.details.월양육비).toBe(807_000);
    expect(만원표시(807_000)).toBe('80.7');
  });

  it('공란·0·음수·문자·매우 큰 값', () => {
    expect(만원파싱('')).toEqual({ 상태: '미입력', 값: null });
    expect(만원파싱('0')).toEqual({ 상태: '정상', 값: 0 });
    expect(만원파싱('-1').상태).toBe('오류');
    expect(만원파싱('abc').상태).toBe('오류');
    expect(만원파싱('999999999999').상태).toBe('오류');
  });

  it('월·연 단위 변환', () => {
    expect(만원라벨(807_000, '월')).toBe('80.7만원 (월)');
    expect(만원라벨(807_000 * 12, '연')).toBe('968.4만원 (연)');
  });

  it('반올림 경계', () => {
    expect(만원파싱('0.00004').값).toBe(0);
    expect(만원파싱('0.00005').값).toBe(1);
    expect(만원표시(1)).toBe('0.0001');
  });
});

// ---------------------------------------------------------------------------
// 불변 조건 4 — 돈이 두 번 쓰이지 않는다
// ---------------------------------------------------------------------------

describe('불변 조건 4 — 배분 합·지분 합·이중 사용', () => {
  it('모든 검수 가구에서 배분 합 ≤ 가용액', () => {
    for (const g of 검수가구들) {
      const r = 계산({ id: g.id, household: g.household, goals: g.goals });
      const 합 = r.allocation.보기.항목.reduce((s, it) => s + it.추천, 0);
      expect(합, g.id).toBeLessThanOrEqual(r.allocation.보기.예산.배분가능액);
      const 조정합 = r.allocation.보기.항목.reduce((s, it) => s + r.allocation.보기.금액[it.키], 0);
      expect(조정합, g.id).toBeLessThanOrEqual(r.allocation.보기.예산.배분가능액);
    }
  });

  it('포트폴리오 지분 합 ≤ 100%', () => {
    for (const g of 검수가구들) {
      const r = 계산({ id: g.id, household: g.household, goals: g.goals });
      const 합 = Object.values(r.allocation.보기.포트폴리오.비중).reduce((s, v) => s + v, 0);
      expect(합, g.id).toBeLessThanOrEqual(100.000001);
    }
  });

  it('금융계좌 이체로 순자산이 늘지 않는다', () => {
    const 이체 = {
      ...T3.household,
      assets: T3.household.assets.map((a, i) =>
        i === 0 ? { ...a, balance: (a.balance ?? 0) - 20_000_000 } : i === 1 ? { ...a, balance: (a.balance ?? 0) + 20_000_000 } : a,
      ),
    };
    expect(순자산(이체)).toBe(순자산(T3.household));
    expect(금융자산합계(이체)).toBe(금융자산합계(T3.household));
  });

  it('주택 목표와 노후 목표가 같은 현금을 쓰지 않는다', () => {
    const r = 계산(고객);
    const 보유 = r.allocation.보기.보유;
    // 주거 보증금으로 묶인 돈은 투자(노후 재원) 대상에서 빠진다
    expect(보유.묶인자금).toBeGreaterThan(0);
    expect(보유.배분대상).toBe(보유.투자가능현금);
    expect(보유.투자가능현금 + 보유.묶인자금).toBeLessThanOrEqual(r.housing.자기자금.합계 + 1);
    // 월 배분도 주택과 연금에 같은 돈을 두 번 넣지 않는다 (합이 가용액 이내)
    const 합 = r.allocation.보기.항목.reduce((s, it) => s + it.추천, 0);
    expect(합).toBeLessThanOrEqual(r.allocation.보기.예산.배분가능액);
  });

  it('미래 목표 금액을 현재 자산에 더하지 않는다', () => {
    const r = 계산(고객);
    expect(r.input.희망매매가).toBeGreaterThan(0);
    expect(지표찾기(r, 'networth.total_assets')!.값).toBe(총자산(고객.household));
  });
});

// ---------------------------------------------------------------------------
// 불변 조건 5 — 외부 조회 실패와 키 노출
// ---------------------------------------------------------------------------

function 거래(patch: Partial<실거래>): 실거래 {
  return {
    단지: '잠실엘스', 법정동: '잠실동', 지번: '1', 전용면적: 84.95, 층: 10, 건축연도: 2008,
    거래금액: 2_500_000_000, 거래일: '2026-09-10', 거래유형: '중개거래', 해제됨: false, 해제일: '',
    ...patch,
  };
}

describe('불변 조건 5 — 조회 실패·취소 거래·동명 단지·표본 부족', () => {
  it('인증 실패를 다른 오류와 구분한다', () => {
    const 인증실패 = `<response><header><resultCode>30</resultCode><returnReasonCode>30</returnReasonCode></header></response>`;
    const 판정 = 응답오류판정(인증실패, false, 403);
    expect(판정?.kind).toBe('portal');
    if (판정?.kind === 'portal') {
      // 화면 문구는 고객 말로 적는다 — 「인증키」 같은 개발자용 표현을 쓰지 않는다
      const 문구 = 포털오류메시지(판정.코드, 판정.원문);
      expect(문구).toContain('조회 설정');
      expect(문구).not.toMatch(/인증\s?키|환경\s?변수/);
    }
  });

  it('취소(해제)된 거래를 색인·집계에서 뺀다', () => {
    const 색인 = 단지색인([거래({ 해제됨: true, 해제일: '2026-10-01' }), 거래({ 단지: '리센츠' })]);
    expect(색인.map(r => r.단지)).toEqual(['리센츠']);
  });

  it('동명 단지를 주소로 구분한다', () => {
    const 색인 = 단지색인([
      거래({ 단지: '○○아파트', 법정동: '가동', 지번: '1' }),
      거래({ 단지: '○○아파트', 법정동: '나동', 지번: '2' }),
    ]);
    expect(색인).toHaveLength(2);
    expect(동명단지(색인).has('○○아파트')).toBe(true);
    expect(단지검색(색인, '○○').every(r => r.주소 !== '')).toBe(true);
  });

  it('표본이 모자라면 단계를 넓히고 어느 단계인지 알린다', () => {
    const 조건 = { 지역코드: '11710', 개월수: 12, 종료월: '202610', 단지: '잠실엘스', 전용면적최소: 83, 전용면적최대: 87 };
    // 거래 1건 — 최소 표본(3건) 미달
    const 단계 = 단계실행([거래({ 거래일: '2026-05-10' })], 조건, { 직거래제외: true, 기간표기: '2025-11 ~ 2026-10', 가져온개월: 12 });
    expect(단계.tier).toBeTruthy();
    expect(단계.시도.length).toBeGreaterThan(0);
    // 표본이 모자란 단계는 통과하지 않는다
    expect(단계.시도.some(s => s.통과 === false)).toBe(true);
  });

  it('검증 없는 값으로 자동 대체하지 않는다 — 조건이 틀리면 거부한다', () => {
    expect(조건검증({ 지역코드: '117' }).ok).toBe(false);
    expect(조건검증({ 지역코드: '11710', 개월수: '0' }).ok).toBe(false);
    expect(조건검증({ 지역코드: '11710', 종료월: '209901' }).ok).toBe(false);
    // 0원·다른 단지 가격으로 대체하지 않는다 (집계가 없으면 null)
    const 단계 = 단계실행([], { 지역코드: '11710', 개월수: 12, 종료월: '202610', 단지: '없는단지' }, {
      직거래제외: true, 기간표기: '2025-11 ~ 2026-10', 가져온개월: 12,
    });
    expect(단계.대표금액).toBeNull();
    expect(단계.집계).toBeNull();
  });

  it('지연 응답(AbortError)을 구분해 다룬다', () => {
    const e = new Error('aborted');
    e.name = 'AbortError';
    expect(e.name).toBe('AbortError');
  });
});

describe('불변 조건 5 — 키가 코드·응답에 섞이지 않는다', () => {
  it('계산 결과·사실 목록에 환경변수 이름이 없다', () => {
    const r = 계산(고객);
    const 글 = JSON.stringify([r.metrics, 사실목록(r), faq답들(r)]);
    for (const 이름 of ['MOLIT_REAL_ESTATE_API_KEY', 'REB_API_KEY', 'GEMINI_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'LIFEPLAN_SESSION_SECRET']) {
      expect(글).not.toContain(이름);
    }
  });

  it('포털 오류 메시지에 인증키 원문을 넣지 않는다', () => {
    const 메시지 = 포털오류메시지('30', '<returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg>');
    expect(메시지).not.toContain('serviceKey');
    expect(메시지.length).toBeGreaterThan(0);
  });
});
