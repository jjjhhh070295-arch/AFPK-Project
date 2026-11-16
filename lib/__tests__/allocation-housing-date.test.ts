/**
 * 내 집 마련 목표의 시점 미확정 처리와 적자 연도 경고.
 *
 * 예시 고객의 14억 매수는 **향후·미확정** 목표다. v2 까지는 목표 시점이 결혼 연도로
 * 박혀 있어서 월 필요 적립액이 1억 원대로 잡히고 다른 목표의 배분을 다 먹었다.
 */

import { describe, expect, it } from 'vitest';

import {
  기본배분설정,
  배분보기만들기,
  주택목표읽기,
  주택입력만들기,
  적자경고만들기,
  type 배분항목키,
} from '../allocation/allocation';
import { 리포트배분만들기 } from '../allocation/link';
import { 월예산계산 } from '../allocation/budget';
import { defaultInput } from '../data/persona';
import { sampleClient } from '../plan';
import {
  EXAMPLE_CLIENT_ID,
  STORAGE_VERSION,
  migrateStored,
  normalizeClient,
  serialize,
  예시고객주택목표보정,
} from '../client-migrate';
import { defaultGoals, sampleGoals, type FinancialGoal } from '../goals';

const 오늘 = new Date('2026-11-10T00:00:00Z');
const 고객 = sampleClient();
const 보기 = (goals: FinancialGoal[] = 고객.goals) =>
  배분보기만들기(defaultInput, '반전세', goals, 기본배분설정(), 오늘);

const 주택목표 = (goals: FinancialGoal[]) =>
  goals.find((g): g is FinancialGoal & { type: 'housing' } => g.type === 'housing')!;

// ---------------------------------------------------------------------------
// 1. 예시 고객의 내 집 마련 목표
// ---------------------------------------------------------------------------

describe('예시 고객의 내 집 마련 목표 — 시점 미확정', () => {
  it('목표 시점이 비어 있고 상태는 미확정(draft)이다', () => {
    const g = 주택목표(sampleGoals(defaultInput));
    expect(g.targetDate).toBeNull();
    expect(g.status).toBe('draft');
    expect(g.selected).toBe(true);
    // 금액은 그대로 남는다 — 희망매매가를 비교 화면이 쓴다
    expect(g.targetAmount).toBe(defaultInput.희망매매가);
  });

  it('시점이 없으면 결혼 연도로 메우지 않고 「시점필요」로 둔다', () => {
    const r = 주택목표읽기(고객.goals, defaultInput);
    expect(r.상태).toBe('시점필요');
    expect(r.입력).toBeNull();
    expect(주택입력만들기(고객.goals, defaultInput)).toBeNull();
  });

  it('시점을 넣으면 그때부터 계산한다', () => {
    const goals = 고객.goals.map((g) => (g.type === 'housing' ? { ...g, targetDate: '2036' } : g));
    const r = 주택목표읽기(goals, defaultInput);
    expect(r.상태).toBe('계산가능');
    expect(r.입력!.목표시점).toBe('2036');
  });

  it('목표를 고르지 않으면 「미선택」이다', () => {
    const goals = 고객.goals.map((g) => (g.type === 'housing' ? { ...g, selected: false } : g));
    expect(주택목표읽기(goals, defaultInput).상태).toBe('미선택');
  });
});

describe('시점 미확정 목표는 월 배정에서 뺀다', () => {
  const v = 보기();

  it('주택 월 배정이 0 이고 「시점 입력 필요」를 알린다', () => {
    expect(v.주택상태).toBe('시점필요');
    expect(v.추천금액.주택).toBe(0);
    const 주택항목 = v.항목.find((i) => i.키 === '주택')!;
    expect(주택항목.안내).toContain('시점 미확정');
    expect(주택항목.부족).toBe(0);
    expect(v.주의.join(' ')).toContain('시점 미확정 목표');
  });

  it('월 필요 적립액이 1억 원대로 잡히지 않는다', () => {
    expect(v.주택).toBeNull();
    expect(v.추천금액.주택).toBe(0);
    const 전체 = (['비상자금', '연금', '주택', '일반투자'] as 배분항목키[])
      .reduce((s, k) => s + v.추천금액[k], 0);
    // 배분 합은 가용액을 넘지 않는다 (14쪽 불변 조건)
    expect(전체).toBeLessThanOrEqual(v.예산.배분가능액);
  });

  it('김OO 부부 추천 배분 — 비상자금·연금·주택·일반투자', () => {
    // 기준이 첫해 여유(1,495,996)에서 **10년 지속 가능액**으로 바뀌었다.
    // 2029·2031년 적자를 흑자 연도로 메우고도 유지할 수 있는 금액이 798,106원이다.
    expect(v.예산.첫해월여유).toBe(1_495_996);
    expect(v.예산.배분가능액).toBe(798_106);
    // 798,106원은 적자 연도를 비상자금으로 메워야 유지되는 금액이다.
    // 추천은 비상자금을 지키며 만원 단위로만 배정한다.
    expect(v.적립한도).toBeLessThan(v.예산.배분가능액);
    expect(v.달성).toBe('시점필요');
    expect(v.추천금액).toEqual({
      비상자금: 630_000,
      연금: 20_000,
      주택: 0,
      일반투자: 0,
    });
    expect(Object.values(v.추천금액).reduce((s, n) => s + n, 0)).toBeLessThanOrEqual(v.적립한도);
    expect(v.연금.목표액).toBe(515_538);
    // 일반 투자금이 0 이면 100 − 나이 배분도 0 이다 — 없는 돈을 나누지 않는다
    expect(v.안전.나이).toBe(32);
    expect(v.안전금액).toBe(0);
    expect(v.투자금액).toBe(0);
  });

  it('리포트에도 시점 미확정이 들어간다', () => {
    const r = 리포트배분만들기(v);
    expect(r.주택시점필요).toBe(true);
    expect(r.미충족.some((m) => m.이름.includes('시점 미확정'))).toBe(true);
  });

  it('시점을 넣으면 주택 목표가 계산에 들어온다', () => {
    const goals = 고객.goals.map((g) => (g.type === 'housing' ? { ...g, targetDate: '2040' } : g));
    const r = 보기(goals);
    expect(r.주택상태).toBe('계산가능');
    expect(r.항목.find((i) => i.키 === '주택')!.안내).toBeNull();
    // 월 필요 적립액이 계산된다 (시점이 없을 때는 아예 계산하지 못했다)
    expect(r.주택!.월필요적립).toBeGreaterThan(0);
    // 다만 가용액이 앞 순위(비상자금·연금)에서 끝나 **배정은 0 원**이고,
    // 그 사실을 「미충족」으로 알린다 — 없는 돈을 배정하지 않는다.
    expect(r.추천금액.주택).toBe(0);
    expect(리포트배분만들기(r).미충족.some((m) => m.이름.includes('내 집'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 2. 비상자금 — 이미 유보한 1,000만 원을 기존 준비금으로 뺀다
// ---------------------------------------------------------------------------

describe('비상자금은 이미 유보한 돈을 빼고 부족분만 적립한다', () => {
  const v = 보기();

  it('보유 비상자금 1,000만 원을 기존 준비금으로 센다', () => {
    expect(v.비상.보유).toBe(defaultInput.비상자금);
    expect(v.비상.보유).toBe(10_000_000);
    expect(v.비상.부족).toBe(v.비상.권장 - v.비상.보유);
  });

  it('월 적립액 = 부족분 ÷ 12 — 권장액 전체를 다시 모으지 않는다', () => {
    expect(v.추천금액.비상자금).toBe(Math.floor(Math.round(v.비상.부족 / 12) / 10_000) * 10_000);
    expect(v.추천금액.비상자금).toBeLessThan(Math.round(v.비상.권장 / 12));
  });

  it('배분 대상 보유자금에서 비상자금을 또 빼지 않는다 (자기자금 워터폴에서 이미 유보됨)', () => {
    expect(v.보유.배분대상).toBe(v.보유.투자가능현금);
  });

  it('이미 충분하면 월 적립이 0 이다', () => {
    const r = 배분보기만들기(
      { ...defaultInput, 비상자금: 50_000_000 }, '반전세', 고객.goals, 기본배분설정(), 오늘,
    );
    expect(r.비상.확보).toBe(true);
    expect(r.추천금액.비상자금).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 3. 적자 연도 경고
// ---------------------------------------------------------------------------

describe('첫해 기준 배분을 유지할 수 없는 연도를 경고한다', () => {
  const v = 보기();

  it('김OO 부부는 2029·2031년을 포함해 경고가 뜬다', () => {
    expect(v.적자경고).not.toBeNull();
    const 연도 = v.적자경고!.부족연도.map((y) => y.연도);
    expect(연도).toContain(2029);
    expect(연도).toContain(2031);
    expect(v.적자경고!.최대모자람).toBeGreaterThan(0);
    expect(v.적자경고!.문구).toContain('유지할 수 없습니다');
  });

  it('적자(음수) 연도는 적립을 줄여도 메울 수 없다고 적는다', () => {
    expect(v.예산.이후적자연도).toContain(2031);
    expect(v.적자경고!.문구).toContain('마이너스');
  });

  it('화면 주의 목록과 리포트에 같은 문구가 들어간다', () => {
    expect(v.주의.join(' ')).toContain('유지할 수 없습니다');
    expect(리포트배분만들기(v).적자경고).toBe(v.적자경고!.문구);
  });

  it('모든 연도의 월 여유가 배분 합계보다 크면 경고하지 않는다', () => {
    const 예산 = {
      ...월예산계산(defaultInput, '반전세'),
      이후적자연도: [],
      연도별월여유: [
        { 연도: 2026, 월여유: 900_000 },
        { 연도: 2027, 월여유: 800_000 },
      ],
    };
    expect(적자경고만들기(예산, 500_000)).toBeNull();
  });

  it('배분이 0원이어도 적자 연도는 경고한다 — 적립을 줄여도 메울 수 없다', () => {
    const r = 적자경고만들기(월예산계산(defaultInput, '반전세'), 0)!;
    expect(r.부족연도.map((y) => y.연도)).toEqual([2029, 2031]);
    expect(r.적자연도).toEqual([2029, 2031]);
  });

  it('부족 연도만 모은다', () => {
    const 예산 = {
      ...월예산계산(defaultInput, '반전세'),
      이후적자연도: [],
      연도별월여유: [
        { 연도: 2026, 월여유: 1_000_000 },
        { 연도: 2027, 월여유: 400_000 },
        { 연도: 2028, 월여유: 900_000 },
      ],
    };
    const r = 적자경고만들기(예산, 500_000)!;
    expect(r.부족연도.map((y) => y.연도)).toEqual([2027]);
    expect(r.최대모자람).toBe(100_000);
    expect(r.문구).not.toContain('마이너스');
  });
});

// ---------------------------------------------------------------------------
// 4. v2 → v3 마이그레이션
// ---------------------------------------------------------------------------

describe('v2 → v3 마이그레이션 — 예시 고객 주택 목표 보정', () => {
  /** v2 모양: 예시 고객의 주택 목표에 결혼 연도가 박혀 있다 */
  const v2예시 = () => {
    const c = sampleClient();
    return {
      ...c,
      goals: c.goals.map((g) =>
        g.type === 'housing' ? { ...g, targetDate: String(c.input.시작연도) } : g,
      ),
    };
  };
  const v2저장 = (clients: unknown[]) => JSON.stringify({ version: 2, clients });

  it('저장 버전이 4 이다 — 가구 모델이 들어간 버전', () => {
    expect(STORAGE_VERSION).toBe(4);
    expect(JSON.parse(serialize([sampleClient()])).version).toBe(4);
  });

  it('결혼 연도가 박힌 예시 고객의 목표 시점을 비운다', () => {
    const r = migrateStored(null, null, v2저장([v2예시()]), null, null);
    expect(r.migrated).toBe(true);
    expect(r.clients).toHaveLength(1);
    expect(주택목표(r.clients[0]!.goals).targetDate).toBeNull();
  });

  it('기존 고객·목표·설계 설정·체크리스트를 보존한다', () => {
    const before = { ...v2예시(), checklist: { T1: true }, notes: '메모 유지' };
    const r = migrateStored(null, null, v2저장([before]), null, null);
    const after = r.clients[0]!;
    expect(after.notes).toBe('메모 유지');
    expect(after.checklist).toEqual({ T1: true });
    expect(after.settings).toEqual(before.settings);
    expect(after.goals).toHaveLength(before.goals.length);
    expect(after.input).toEqual(before.input);
  });

  it('사용자가 직접 바꾼 시점은 유지한다', () => {
    const 기준 = v2예시();
    const 바꾼고객 = {
      ...기준,
      goals: 기준.goals.map((g) => (g.type === 'housing' ? { ...g, targetDate: '2035-03' } : g)),
    };
    const r = migrateStored(null, null, v2저장([바꾼고객]), null, null);
    expect(주택목표(r.clients[0]!.goals).targetDate).toBe('2035-03');
  });

  it('확정(confirmed)한 목표는 건드리지 않는다', () => {
    const 기준 = v2예시();
    const 확정 = {
      ...기준,
      goals: 기준.goals.map((g) =>
        g.type === 'housing' ? { ...g, status: 'confirmed' as const } : g,
      ),
    };
    const r = migrateStored(null, null, v2저장([확정]), null, null);
    expect(주택목표(r.clients[0]!.goals).targetDate).toBe(String(defaultInput.시작연도));
  });

  it('직접 등록한 고객은 보정하지 않는다', () => {
    const 내고객 = {
      ...v2예시(),
      id: 'LP-2026-9100',
      isExample: false,
      goals: defaultGoals().map((g) =>
        g.type === 'housing'
          ? { ...g, selected: true, targetDate: String(defaultInput.시작연도) }
          : g,
      ),
    };
    const r = migrateStored(null, null, v2저장([내고객]), null, null);
    expect(주택목표(r.clients[0]!.goals).targetDate).toBe(String(defaultInput.시작연도));
  });

  it('보정은 멱등이고 v3 자료를 다시 읽을 때는 적용되지 않는다', () => {
    const 한번 = 예시고객주택목표보정(v2예시());
    expect(예시고객주택목표보정(한번)).toEqual(한번);

    // **현재 버전으로 저장한 뒤** 사용자가 결혼 연도를 직접 넣으면 지워지지 않는다.
    // (현재 버전에 못 미치는 자료는 올릴 때 한 번 보정한다 — seed 레코드가 그 경우다.)
    const 사용자가넣음 = {
      ...한번,
      schemaVersion: STORAGE_VERSION,
      goals: 한번.goals.map((g) =>
        g.type === 'housing' ? { ...g, targetDate: String(한번.input.시작연도) } : g,
      ),
    };
    const r = migrateStored(serialize([사용자가넣음]), null, null, null, null);
    expect(주택목표(r.clients[0]!.goals).targetDate).toBe(String(한번.input.시작연도));
    expect(r.migrated).toBe(false);
  });

  it('v1 에서 올라온 예시 고객에도 같은 보정을 적용한다', () => {
    const { goals: _없음, ...v1예시 } = sampleClient();
    void _없음;
    const r = migrateStored(null, null, null, JSON.stringify({ version: 1, clients: [v1예시] }), null);
    expect(r.migrated).toBe(true);
    expect(r.clients[0]!.id).toBe(EXAMPLE_CLIENT_ID);
    expect(주택목표(r.clients[0]!.goals).targetDate).toBeNull();
  });

  it('v3 자료가 있으면 v2 를 읽지 않는다', () => {
    const v3 = serialize([{ ...sampleClient(), notes: 'v3 자료' }]);
    const r = migrateStored(v3, null, v2저장([v2예시()]), null, null);
    expect(r.clients[0]!.notes).toBe('v3 자료');
    expect(r.migrated).toBe(false);
  });

  it('배분 설정은 v2 자료에서도 기본값으로 채워진다', () => {
    const r = migrateStored(null, null, v2저장([v2예시()]), null, null);
    expect(r.clients[0]!.allocation).toEqual(기본배분설정());
    // 두 번 읽어도 같다
    expect(normalizeClient(r.clients[0]!)!.allocation).toEqual(기본배분설정());
  });
});
