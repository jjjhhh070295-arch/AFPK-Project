/**
 * 3단계 게이트 — 화면이 저장 데이터로 조립되는지.
 *
 * 확인하는 것
 * - A3 프로필: 솔로 고객에게 배우자·결혼예정·교사 문구가 나오지 않는다.
 * - A5 연봉 조정: 솔로는 본인, 부부는 합산 배분. 0 소득 배우자에게 급여를 만들지 않는다.
 *   세전액이 없으면 슬라이더를 만들지 않는다.
 * - C3 고객 목록: 원본 숫자로 정렬하고 미입력을 0 으로 취급하지 않는다. 수정일을
 *   상담일로 쓰지 않는다.
 * - C2 제출 사례: 1명만 고정, 목록에서 중복 제거.
 * - A7 특례 제거: 기본 계산과 FAQ 에 신생아 특례가 없다.
 */

import { describe, expect, it } from 'vitest';

import { 프로필만들기, 한줄소개 } from '../household/profile';
import {
  가구에반영,
  개별조정,
  소득조정읽기,
  세후직접수정,
  합산배분,
} from '../household/income-adjust';
import { 고객검색, 고객요약만들기, 고객정렬, 금융자산라벨, 날짜칸, 만원칸, 목록나누기 } from '../client-list';
import { defaultGoals, sampleGoals } from '../goals';
import { defaultInput } from '../data/persona';
import { calculatePlan, defaultSettings, sampleClient, 새고객만들기, type ClientRecord } from '../plan';
import { 빈가구, 빈구성원 } from '../household/blank';
import { 구성원연세전, 구성원연실수령, type HouseholdPlanInput } from '../household/types';
import { ruleBasedAdvisor, 사전질문 } from '../advisor';

const 부부 = sampleClient();

const 솔로가구: HouseholdPlanInput = {
  ...빈가구({ householdType: 'single' }),
  members: [
    {
      ...빈구성원('본인'),
      표시명: '본인',
      만나이: 45,
      직업명: '프리랜서 디자이너',
      고용유형: '프리랜서',
      은퇴나이: 65,
      incomes: [{ id: 'i', kind: '프리랜서', label: '수입', net: 3_200_000, gross: 3_800_000, period: '월', 상여포함: false, 시작연도: null, 종료연도: null, 비례추정: false }],
      pensions: [{ id: 'p', kind: '국민연금', label: '국민연금', 월수령액: 900_000, 개시나이: 65, 확인방법: '추정' }],
    },
  ],
  maritalStatus: 'single',
  설계시작연도: 2027,
};

describe('A3 — 프로필을 저장 데이터로 조립한다', () => {
  it('솔로 고객에게 배우자·결혼예정·교사 문구가 없다', () => {
    const p = 프로필만들기(솔로가구, defaultGoals());
    const 전체 = [p.가구줄, ...p.구성원줄, p.목표줄, ...p.항목.map(a => `${a.라벨} ${a.값}`)].join(' ');
    expect(전체).not.toContain('배우자');
    expect(전체).not.toContain('결혼 예정');
    expect(전체).not.toContain('교사');
    expect(전체).not.toContain('교원');
    expect(p.가구줄).toBe('1인 가구 · 미혼');
    expect(한줄소개(솔로가구)).toBe('1인 가구 · 45세 프리랜서 디자이너');
  });

  it('부부 고객은 두 사람과 결혼 예정을 적는다', () => {
    const p = 프로필만들기(부부.household, 부부.goals);
    expect(p.가구줄).toBe('2인 가구 · 결혼 예정');
    expect(p.구성원줄).toHaveLength(2);
    expect(p.항목.some(a => a.라벨 === '배우자')).toBe(true);
    expect(p.항목.some(a => a.라벨 === '결혼 예정')).toBe(true);
    expect(한줄소개(부부.household)).toContain('2인 가구');
  });

  it('선택한 목표를 그대로 적는다', () => {
    const p = 프로필만들기(부부.household, sampleGoals(defaultInput));
    expect(p.목표줄).toContain('결혼');
    expect(p.목표줄).toContain('내 집 마련');
    expect(프로필만들기(부부.household, defaultGoals()).목표줄).toBe('선택한 재무목표 없음');
  });

  it('나이·직업이 비어 있으면 「입력 필요」로 적는다 — 예시 값을 넣지 않는다', () => {
    const 빈 = 빈가구({ householdType: 'single' });
    const p = 프로필만들기(빈, defaultGoals());
    expect(p.구성원줄[0]).toContain('나이 입력 필요');
    expect(한줄소개(빈)).toContain('나이 입력 필요');
  });

  it('정책 기준일을 고객 수정일과 따로 적는다', () => {
    const p = 프로필만들기(부부.household, 부부.goals);
    const 기준 = p.항목.find(a => a.라벨 === '적용 기준일')!;
    expect(기준.값).toContain('2026-10-28');
    expect(기준.값).toContain('team-2026.1');
  });
});

describe('A5 — 연봉 조정', () => {
  it('솔로는 본인 기준이다', () => {
    const r = 소득조정읽기(솔로가구);
    expect(r.상태).toBe('가능');
    if (r.상태 !== '가능') return;
    expect(r.모드).toBe('본인');
    expect(r.합산세전).toBe(3_800_000 * 12);
    expect(r.칸).toHaveLength(1);
  });

  it('부부는 합산이 기본이고 기존 세전 비율로 배분한다', () => {
    const 두사람: HouseholdPlanInput = {
      ...부부.household,
      members: 부부.household.members.map((m, i) => ({
        ...m,
        교원상세: null,
        임금곡선: null,
        incomes: [{ ...m.incomes[0]!, net: i === 0 ? 4_000_000 : 3_000_000, gross: i === 0 ? 5_000_000 : 3_000_000, period: '월' as const }],
      })),
    };
    const r = 소득조정읽기(두사람);
    if (r.상태 !== '가능') throw new Error('조정 불가');
    expect(r.모드).toBe('합산');
    expect(r.합산세전).toBe(8_000_000 * 12);

    // 합산을 2배로 올리면 5:3 비율로 나뉜다
    const 배분 = 합산배분(r.칸, 16_000_000 * 12);
    expect(배분.칸[0]!.세전).toBe(10_000_000 * 12);
    expect(배분.칸[1]!.세전).toBe(6_000_000 * 12);
    expect(배분.설명).toContain('62.5%');
    expect(배분.설명).toContain('37.5%');
    // 합이 정확히 맞는다 (잔여를 마지막 사람에게 붙인다)
    expect(배분.칸.reduce((s, c) => s + (c.세전 ?? 0), 0)).toBe(16_000_000 * 12);
  });

  it('0 소득 배우자에게 급여를 임의로 만들지 않는다', () => {
    const 외벌이: HouseholdPlanInput = {
      ...부부.household,
      members: 부부.household.members.map((m, i) => ({
        ...m,
        교원상세: null,
        임금곡선: null,
        고용유형: i === 1 ? ('무소득' as const) : m.고용유형,
        incomes: [{ ...m.incomes[0]!, net: i === 0 ? 4_000_000 : 0, gross: i === 0 ? 5_000_000 : 0, period: '월' as const }],
      })),
    };
    const r = 소득조정읽기(외벌이);
    if (r.상태 !== '가능') throw new Error('조정 불가');
    const 배분 = 합산배분(r.칸, 12_000_000 * 12);
    expect(배분.칸[1]!.세전).toBe(0);
    expect(배분.칸[0]!.세전).toBe(12_000_000 * 12);
    expect(배분.주의.join(' ')).toContain('소득이 0원이라 그대로 두었습니다');
  });

  it('세전액이 없으면 슬라이더를 만들지 않는다', () => {
    const 세전없음: HouseholdPlanInput = {
      ...솔로가구,
      members: [{ ...솔로가구.members[0]!, incomes: [{ ...솔로가구.members[0]!.incomes[0]!, gross: null }] }],
    };
    const r = 소득조정읽기(세전없음);
    expect(r.상태).toBe('슬라이더없음');
    if (r.상태 === '슬라이더없음') expect(r.사유).toContain('세전 금액이 없어');
  });

  it('합산이 0 이면 먼저 입력하라고 막는다', () => {
    const 합산0: HouseholdPlanInput = {
      ...솔로가구,
      members: [{ ...솔로가구.members[0]!, incomes: [{ ...솔로가구.members[0]!.incomes[0]!, gross: 0, net: 0 }] }],
    };
    const r = 소득조정읽기(합산0);
    expect(r.상태).toBe('합산0');
  });

  it('세후는 기존 비율로 근사하고 「비례 추정」으로 표시한다', () => {
    const r = 소득조정읽기(솔로가구);
    if (r.상태 !== '가능') throw new Error('조정 불가');
    const 배분 = 합산배분(r.칸, 7_600_000 * 12);
    expect(배분.칸[0]!.비례추정).toBe(true);
    // 세전이 2배가 되면 세후도 같은 비율로 근사한다
    expect(배분.칸[0]!.세후).toBe(3_200_000 * 12 * 2);
    expect(배분.주의.join(' ')).toContain('비례 추정');
  });

  it('세후를 직접 고치면 추정 표시를 뗀다', () => {
    const r = 소득조정읽기(솔로가구);
    if (r.상태 !== '가능') throw new Error('조정 불가');
    const 추정 = 합산배분(r.칸, 7_600_000 * 12).칸;
    const 직접 = 세후직접수정(추정, 추정[0]!.memberId, 60_000_000);
    expect(직접.칸[0]!.비례추정).toBe(false);
    expect(직접.칸[0]!.세후).toBe(60_000_000);
  });

  it('조정 결과가 가구 모델에 반영된다 — 저장 단위를 지킨다', () => {
    const r = 소득조정읽기(솔로가구);
    if (r.상태 !== '가능') throw new Error('조정 불가');
    const 조정 = 개별조정(r.칸, r.칸[0]!.memberId, 4_000_000 * 12);
    const 반영 = 가구에반영(솔로가구, 조정.칸);
    // 입력 줄이 월 단위이므로 월액으로 저장된다
    expect(반영.members[0]!.incomes[0]!.gross).toBe(4_000_000);
    expect(구성원연세전(반영.members[0]!, 2027)).toBe(4_000_000 * 12);
    expect(구성원연실수령(반영.members[0]!, 2027)).toBeGreaterThan(0);
  });
});

describe('C2·C3 — 고객 목록', () => {
  const 고객 = (patch: Partial<ClientRecord>): ClientRecord => ({ ...sampleClient(), ...patch });

  const 목록 = [
    고객({ id: 'A', name: '최OO', submissionCase: false, lastConsultedAt: '2026-01-01T00:00:00.000Z' }),
    고객({ id: 'B', name: '김OO', submissionCase: true, lastConsultedAt: '2026-11-01T00:00:00.000Z' }),
    고객({
      id: 'C',
      name: '박OO',
      submissionCase: false,
      lastConsultedAt: null,
      updatedAt: '2026-12-01T00:00:00.000Z',
      household: { ...sampleClient().household, assets: [] },
    }),
  ].map(고객요약만들기);

  it('제출 사례 1명을 고정하고 목록에서 중복을 뺀다', () => {
    const { 고정, 나머지 } = 목록나누기(목록);
    expect(고정?.id).toBe('B');
    expect(나머지.map(r => r.id)).toEqual(['A', 'C']);
  });

  it('총자산·순자산·금융자산을 구분해 돌려준다', () => {
    const b = 목록.find(r => r.id === 'B')!;
    expect(b.총자산).toBe(142_000_000);
    expect(b.순자산).toBe(142_000_000);
    expect(b.금융자산).toBe(142_000_000);
    expect(만원칸(b.총자산)).toBe('14,200만원');
  });

  it('미입력은 0 이 아니라 「미입력」이다', () => {
    const c = 목록.find(r => r.id === 'C')!;
    expect(c.총자산).toBeNull();
    expect(만원칸(c.총자산)).toBe('미입력');
    expect(금융자산라벨(c)).toBe('금융자산 미입력');
  });

  it('정렬은 원본 숫자로 하고 미입력을 뒤로 보낸다', () => {
    // A·B 는 금액이 같아 이름(가나다)으로 갈린다. C 는 미입력이라 양쪽 모두 뒤로 간다.
    expect(고객정렬(목록, '총자산내림').map(r => r.id)).toEqual(['B', 'A', 'C']);
    expect(고객정렬(목록, '총자산오름').map(r => r.id)).toEqual(['B', 'A', 'C']);
    expect(고객정렬(목록, '가나다').map(r => r.이름)).toEqual(['김OO', '박OO', '최OO']);
  });

  it('한국어 정렬을 쓴다 — 코드포인트 순서가 아니다', () => {
    const 한글 = [
      고객({ id: '1', name: '하OO' }),
      고객({ id: '2', name: '가OO' }),
      고객({ id: '3', name: '나OO' }),
    ].map(고객요약만들기);
    expect(고객정렬(한글, '가나다').map(r => r.이름)).toEqual(['가OO', '나OO', '하OO']);
  });

  it('상담일 정렬에 수정일을 쓰지 않는다', () => {
    // C 는 수정일이 가장 최근이지만 상담 기록이 없어 뒤로 간다
    expect(고객정렬(목록, '상담일').map(r => r.id)).toEqual(['B', 'A', 'C']);
    expect(날짜칸(null)).toBe('기록 없음');
  });

  it('검색은 이름·번호·목표를 본다', () => {
    expect(고객검색(목록, '김').map(r => r.id)).toEqual(['B']);
    expect(고객검색(목록, '내 집').length).toBeGreaterThan(0);
    expect(고객검색(목록, '').length).toBe(3);
  });

  it('가구 구성을 표시한다', () => {
    expect(목록[0]!.가구).toBe('2인');
    const 솔로 = 고객요약만들기(새고객만들기({ id: 'S', name: '솔로', household: 솔로가구, goals: defaultGoals() }));
    expect(솔로.가구).toBe('1인');
  });

  it('신규 등록 고객은 상담 기록이 없다 — 등록만으로 상담한 것이 아니다', () => {
    const 신규 = 새고객만들기({ id: 'N', name: '신규', household: 솔로가구, goals: defaultGoals() });
    expect(신규.lastConsultedAt).toBeNull();
    expect(신규.submissionCase).toBe(false);
  });
});

describe('A7 — 신생아 특례가 어디에도 남아 있지 않다', () => {
  it('기본 계산 결과에 「개선」 항목이 없다', () => {
    const r = calculatePlan(defaultInput, defaultSettings());
    expect('개선' in r).toBe(false);
  });

  it('FAQ 답변에 신생아 특례 문구가 없다', () => {
    const ctx = { input: defaultInput, goals: 부부.goals, selected: '반전세' as const };
    for (const q of 사전질문) {
      const a = q.answer(ctx);
      const 글 = [...a.본문, ...a.근거.map(g => `${g.라벨} ${g.값}`)].join(' ');
      expect(글, q.id).not.toContain('신생아');
      expect(글, q.id).not.toContain('대환');
    }
  });

  it('질문 목록에도 특례 질문이 없다', () => {
    const ctx = { input: defaultInput, goals: 부부.goals, selected: '반전세' as const };
    for (const q of ruleBasedAdvisor.질문목록(ctx)) {
      expect(q.질문).not.toContain('특례');
      expect(q.질문).not.toContain('대환');
    }
  });
});
