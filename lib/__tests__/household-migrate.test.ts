/**
 * v3 → v4 마이그레이션 (1단계 게이트).
 *
 * 확인하는 것
 * - 기존 고객이 사라지지 않는다. `input`·목표·설계 설정·체크리스트가 그대로다.
 * - 가구 모델이 채워지고, **두 번 변환해도 같다**(멱등).
 * - 변환 전 원본을 백업 키로 돌려준다.
 * - 상담일을 수정일로 채우지 않는다.
 * - 제출 사례는 예시 고객 한 명만, 자동으로 다른 고객을 지정하지 않는다.
 */

import { describe, expect, it } from 'vitest';

import {
  EXAMPLE_CLIENT_ID,
  STORAGE_VERSION,
  migrateStored,
  normalizeClient,
  serialize,
  백업키,
  가구모양인가,
  제출사례바꾸기,
  제출사례지정,
  type LegacyClientRecord,
} from '../client-migrate';
import { defaultSettings, sampleClient, 입력만들기, type ClientRecord } from '../plan';
import { defaultInput } from '../data/persona';
import { 기본배분설정 } from '../allocation/allocation';
import { sampleGoals } from '../goals';
import { personaFromHousehold } from '../household/project';
import { 솔로인가 } from '../household/types';

/** v3 고객 레코드 — 가구 모델·메타데이터가 없다. */
function v3고객(patch: Partial<LegacyClientRecord> = {}): unknown {
  const { household: _h, schemaVersion: _v, lastConsultedAt: _l, submissionCase: _s, ...rest } = sampleClient();
  void _h;
  void _v;
  void _l;
  void _s;
  return {
    ...rest,
    id: 'LP-2026-9100',
    name: '박OO · 이OO 부부',
    notes: '결혼 자금과 첫 집',
    isExample: false,
    input: { ...defaultInput, 결혼비용: 62_000_000, 희망매매가: 900_000_000 },
    initialInput: { ...defaultInput, 결혼비용: 62_000_000, 희망매매가: 900_000_000 },
    settings: { ...defaultSettings(), selected: '월세' as const, 투자수익률: 0.045 },
    checklist: { T2: true },
    informationChecks: { C03: true },
    allocation: 기본배분설정(),
    goals: sampleGoals(defaultInput),
    ...patch,
  };
}

const v3저장 = (clients: unknown[]) => JSON.stringify({ version: 3, clients });

describe('v3 → v4', () => {
  it('저장 버전이 4 이고 가구 모델이 들어간다', () => {
    const r = migrateStored(null, v3저장([v3고객()]), null, null, null);
    expect(r.migrated).toBe(true);
    expect(STORAGE_VERSION).toBe(4);
    const c = r.clients[0]!;
    expect(c.schemaVersion).toBe(4);
    expect(가구모양인가(c.household)).toBe(true);
    expect(c.household.members).toHaveLength(2);
  });

  it('기존 고객 자료를 그대로 보존한다', () => {
    const r = migrateStored(null, v3저장([v3고객()]), null, null, null);
    const c = r.clients[0]!;
    expect(c.name).toBe('박OO · 이OO 부부');
    expect(c.notes).toBe('결혼 자금과 첫 집');
    expect(c.input.결혼비용).toBe(62_000_000);
    expect(c.input.희망매매가).toBe(900_000_000);
    expect(c.settings.selected).toBe('월세');
    expect(c.settings.투자수익률).toBe(0.045);
    expect(c.checklist).toEqual({ T2: true });
    expect(c.informationChecks).toEqual({ C03: true });
    expect(c.goals.length).toBeGreaterThan(0);
  });

  it('가구 모델을 다시 투영하면 기존 엔진 입력이 그대로 나온다', () => {
    const r = migrateStored(null, v3저장([v3고객()]), null, null, null);
    const c = r.clients[0]!;
    const 다시 = personaFromHousehold(c.household);
    for (const key of Object.keys(c.input) as (keyof typeof c.input)[]) {
      expect(다시[key], `${key} 가 달라졌다`).toEqual(c.input[key]);
    }
  });

  it('변환 전 원본을 백업으로 돌려준다', () => {
    const raw = v3저장([v3고객()]);
    const r = migrateStored(null, raw, null, null, null);
    expect(r.backup).toEqual({ key: 백업키(3), raw });
    expect(백업키(3)).toBe('lifeplan.clients.backup.v3');
  });

  it('상담일을 수정일로 채우지 않는다 — 기록이 없으면 미입력', () => {
    const r = migrateStored(null, v3저장([v3고객()]), null, null, null);
    expect(r.clients[0]!.lastConsultedAt).toBeNull();
  });

  it('두 번 변환해도 같다 — 멱등', () => {
    const 한번 = migrateStored(null, v3저장([v3고객()]), null, null, null).clients;
    const 두번 = migrateStored(serialize(한번), null, null, null, null).clients;
    expect(두번).toEqual(한번);
    // normalizeClient 를 직접 두 번 거쳐도 같다
    expect(normalizeClient(normalizeClient(한번[0]!)!)).toEqual(한번[0]);
  });

  it('사용자가 고친 가구 모델을 초기화하지 않는다', () => {
    const 한번 = migrateStored(null, v3저장([v3고객()]), null, null, null).clients[0]!;
    const 고친 = {
      ...한번,
      household: {
        ...한번.household,
        members: 한번.household.members.map(m => ({ ...m, 직업명: '사용자가 적은 직업' })),
      },
    } satisfies ClientRecord;
    const 다시 = migrateStored(serialize([고친]), null, null, null, null).clients[0]!;
    expect(다시.household.members[0]!.직업명).toBe('사용자가 적은 직업');
  });

  it('깨진 가구 모델은 기존 입력에서 다시 만든다', () => {
    const 깨진 = { ...(v3고객() as Record<string, unknown>), household: { householdType: 'herd' } };
    const r = migrateStored(serialize([깨진 as unknown as ClientRecord]), null, null, null, null);
    expect(가구모양인가(r.clients[0]!.household)).toBe(true);
    expect(r.clients[0]!.household.members).toHaveLength(2);
  });
});

describe('제출 사례 지정 (D1)', () => {
  it('v3 에서 올라올 때 예시 고객 한 명만 지정한다', () => {
    const r = migrateStored(null, v3저장([v3고객(), { ...(v3고객() as object), id: EXAMPLE_CLIENT_ID, isExample: true }]), null, null, null);
    const 지정 = r.clients.filter(c => c.submissionCase);
    expect(지정).toHaveLength(1);
    expect(지정[0]!.id).toBe(EXAMPLE_CLIENT_ID);
  });

  it('예시 고객이 없으면 아무도 지정하지 않는다 — 다른 고객을 자동 지정하지 않는다', () => {
    const r = migrateStored(null, v3저장([v3고객(), { ...(v3고객() as object), id: 'LP-2026-9200' }]), null, null, null);
    expect(r.clients.some(c => c.submissionCase)).toBe(false);
  });

  it('이미 지정된 고객이 있으면 건드리지 않는다', () => {
    const 지정됨 = [
      { ...sampleClient(), id: 'LP-2026-9300', isExample: false, submissionCase: true },
      { ...sampleClient(), submissionCase: false },
    ];
    expect(제출사례지정(지정됨).filter(c => c.submissionCase).map(c => c.id)).toEqual(['LP-2026-9300']);
  });

  it('제출 사례를 바꾸면 한 명만 남는다', () => {
    const 목록 = [
      { ...sampleClient(), id: 'A', submissionCase: true },
      { ...sampleClient(), id: 'B', submissionCase: false },
    ];
    const 바꾼 = 제출사례바꾸기(목록, 'B');
    expect(바꾼.filter(c => c.submissionCase).map(c => c.id)).toEqual(['B']);
  });

  it('예시 여부와 제출 사례는 별개 항목이다', () => {
    const c = sampleClient();
    expect(c.isExample).toBe(true);
    expect(c.submissionCase).toBe(true);
    const 직접등록 = { ...c, isExample: false };
    expect(직접등록.submissionCase).toBe(true);
  });
});

describe('솔로 가구 저장·재진입', () => {
  it('저장했다 다시 읽어도 배우자가 생기지 않는다', () => {
    const 기본 = sampleClient();
    const 솔로household = {
      ...기본.household,
      householdType: 'single' as const,
      maritalStatus: 'single' as const,
      members: [{ ...기본.household.members[0]!, 임금곡선: null, incomes: [{ ...기본.household.members[0]!.incomes[0]!, net: 3_000_000, gross: 3_600_000, period: '월' as const }] }],
      children: [],
      marriage: null,
      월생활비직접: 1_800_000,
    };
    const 솔로: ClientRecord = {
      ...기본,
      id: 'LP-2026-9400',
      isExample: false,
      submissionCase: false,
      household: 솔로household,
      input: 입력만들기(솔로household, 기본.goals),
      initialInput: 입력만들기(솔로household, 기본.goals),
    };
    const r = migrateStored(serialize([솔로]), null, null, null, null);
    const 다시 = r.clients[0]!;
    expect(솔로인가(다시.household)).toBe(true);
    expect(다시.household.members).toHaveLength(1);
    expect(다시.input.가구인원).toBe(1);
    // 금액이 그대로다
    expect(다시.input.남편직접세후연액).toBe(36_000_000);
    expect(다시.input.월생활비).toBe(1_800_000);
  });
});
