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

import { readFileSync } from 'node:fs';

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
  입력채우기,
  같은입력인가,
  type LegacyClientRecord,
} from '../client-migrate';
import { 현금흐름 } from '../calc/cashflow';
import { 결혼시점자기자금 } from '../calc/equity';
import { defaultSettings, sampleClient, 입력만들기, type ClientRecord } from '../plan';
import { defaultInput } from '../data/persona';
import { 기본배분설정 } from '../allocation/allocation';
import { sampleGoals } from '../goals';
import { householdFromPersona, personaFromHousehold } from '../household/project';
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
    // 목표 금액과 입력값을 **일치**시킨다. v3 등록 폼도 저장 전에
    // `applyGoalsToInput` 을 거쳤으므로 실제 자료는 늘 일치한다.
    goals: sampleGoals({ ...defaultInput, 결혼비용: 62_000_000, 희망매매가: 900_000_000 }),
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

// ---------------------------------------------------------------------------
// 진짜 v3 자료 — 새 엔진 칸이 **없는** 레코드
// ---------------------------------------------------------------------------

describe('새 칸이 없는 옛 자료를 버리지 않는다', () => {
  /**
   * 로컬 실행에서 실제로 겪은 문제: 일반화로 `PersonaInput` 에 손잡이를 더한 뒤
   * **그 전에 저장된 레코드**가 `validateInput` 에서 떨어져 고객 목록이 비었다.
   * (DB 에 있던 고객이 0명으로 보였다.)
   */
  const 새칸 = [
    '가구인원', '월생활비', '양육비적용종료나이',
    '남편은퇴나이', '아내은퇴나이', '남편연금개시나이', '아내연금개시나이', '시뮬레이션종료나이',
    '남편소득모드', '남편직접세후연액', '남편직접세전연액', '남편직접상승률',
    '아내소득모드', '아내직접세후연액', '아내직접세전연액', '아내직접상승률',
    '육아휴직적용',
  ] as const;

  function 옛입력(): Record<string, unknown> {
    const out: Record<string, unknown> = { ...defaultInput };
    for (const k of 새칸) delete out[k];
    return out;
  }

  it('입력채우기가 빠진 칸을 기본값으로 채운다', () => {
    const 채운것 = 입력채우기(옛입력())!;
    for (const k of 새칸) {
      expect(채운것[k], k).toEqual(defaultInput[k]);
    }
  });

  it('새 칸이 없는 v3 레코드도 읽힌다 — 목록이 비지 않는다', () => {
    const 옛 = { ...(v3고객() as Record<string, unknown>), input: 옛입력(), initialInput: 옛입력() };
    const r = migrateStored(null, v3저장([옛]), null, null, null);
    expect(r.clients).toHaveLength(1);
    expect(r.clients[0]!.id).toBe('LP-2026-9100');
    // 채운 결과가 기존 동작과 같다
    expect(r.clients[0]!.input.가구인원).toBe(2);
    expect(r.clients[0]!.input.월생활비).toBe(defaultInput.월생활비);
    expect(r.clients[0]!.input.아내소득모드).toBe('교원상세');
  });

  it('새 칸이 없는 현재 버전 레코드도 읽힌다 (DB 자료)', () => {
    const 옛 = { ...(v3고객() as Record<string, unknown>), input: 옛입력(), initialInput: 옛입력() };
    const r = migrateStored(JSON.stringify({ version: 4, clients: [옛] }), null, null, null, null);
    expect(r.clients).toHaveLength(1);
    expect(가구모양인가(r.clients[0]!.household)).toBe(true);
  });

  it('채운 입력으로 계산해도 김OO 기준값이 그대로다', () => {
    const 예시 = { ...(sampleClient() as unknown as Record<string, unknown>) };
    delete 예시.household;
    예시.input = 옛입력();
    예시.initialInput = 옛입력();
    const r = migrateStored(null, v3저장([예시]), null, null, null);
    const c = r.clients[0]!;
    expect(현금흐름(c.input).시나리오.반전세.첫해월여유).toBe(1495996.3455203753);
    expect(결혼시점자기자금(c.input).합계).toBe(117455229.29949683);
  });
});

// ---------------------------------------------------------------------------
// 엔진 입력은 가구 모델에서 파생된다
// ---------------------------------------------------------------------------

describe('입력이 가구 모델과 어긋나면 가구 모델을 따른다', () => {
  /**
   * 로컬에서 확인한 문제: `household` 를 솔로로 바꿔 저장했는데 `input` 이 옛 부부
   * 값이면, 화면이 **옛 부부 수치로 계산**했다. 엔진 입력은 파생값이므로 가구 모델을
   * 따라야 한다.
   */
  it('솔로로 바꾼 가구는 솔로로 계산된다', () => {
    const 기본 = sampleClient();
    const 솔로household = {
      ...기본.household,
      householdType: 'single' as const,
      maritalStatus: 'single' as const,
      members: [
        {
          ...기본.household.members[0]!,
          임금곡선: null,
          교원상세: null,
          은퇴나이: 65,
          incomes: [{ ...기본.household.members[0]!.incomes[0]!, net: 3_200_000, gross: 3_800_000, period: '월' as const }],
        },
      ],
      children: [],
      marriage: null,
      월생활비직접: 2_100_000,
      엔진보정: undefined,
    };
    // input 은 **일부러** 옛 부부 값을 그대로 둔다
    const 어긋난 = { ...기본, id: 'LP-2026-MISMATCH', household: 솔로household };
    const r = migrateStored(serialize([어긋난]), null, null, null, null).clients[0]!;
    expect(r.input.가구인원).toBe(1);
    expect(r.input.월생활비).toBe(2_100_000);
    expect(r.input.남편직접세후연액).toBe(3_200_000 * 12);
    expect(r.input.남편은퇴나이).toBe(65);
    // 등록 시 스냅샷은 역사 기록이라 다시 만들지 않는다
    expect(r.initialInput).toEqual(기본.initialInput);
  });

  it('일치하는 레코드는 값이 바뀌지 않는다', () => {
    const c = sampleClient();
    const r = migrateStored(serialize([c]), null, null, null, null).clients[0]!;
    expect(같은입력인가(r.input, c.input)).toBe(true);
  });

  it('가구 모델이 표현하지 못하는 칸도 왕복한다 (엔진보정)', () => {
    // 남편비과세는 구성원·자산·목표 어디에도 자리가 없다
    const 고친입력 = { ...defaultInput, 남편비과세: 1_200_000, 남편회사규모: '100-299인' };
    const h = householdFromPersona(고친입력);
    expect(h.엔진보정).toBeDefined();
    expect(personaFromHousehold(h).남편비과세).toBe(1_200_000);
    // 왕복이 무손실이다
    for (const key of Object.keys(defaultInput) as (keyof typeof defaultInput)[]) {
      expect(personaFromHousehold(h)[key], key).toEqual(고친입력[key]);
    }
  });
});

// ---------------------------------------------------------------------------
// seed 레코드가 앱의 예시 고객과 같아야 한다
// ---------------------------------------------------------------------------

describe('supabase/seed.sql 의 예시 고객', () => {
  /**
   * 전에는 seed 가 낡아서 내 집 마련 목표 시점이 「2027년」으로 남아 있었고,
   * 같은 고객인데 `/demo`(sampleClient) 와 DB 경로의 **설계가 갈렸다.**
   * 이 테스트가 그 어긋남을 다시 막는다.
   */
  const sql = readFileSync('supabase/seed.sql', 'utf8');
  const 레코드 = (() => {
    const 시작 = sql.indexOf('{"id":"LP-2026-0004"');
    const 끝 = sql.indexOf("'::jsonb", 시작);
    return JSON.parse(sql.slice(시작, 끝).replace(/''/g, "'")) as ClientRecord;
  })();

  it('앱의 sampleClient() 와 같다', () => {
    expect(레코드).toEqual(sampleClient());
  });

  it('현재 스키마 버전·제출 사례·상담일을 담는다', () => {
    expect(레코드.schemaVersion).toBe(STORAGE_VERSION);
    expect(레코드.submissionCase).toBe(true);
    expect(레코드.lastConsultedAt).toBe('2026-10-28T00:00:00.000Z');
    expect(레코드.household.members).toHaveLength(2);
  });

  it('내 집 마련 목표 시점이 비어 있다 — /demo 와 같다', () => {
    const 주택 = 레코드.goals.find(g => g.type === 'housing')!;
    expect(주택.targetDate).toBeNull();
    expect(주택.targetAmount).toBe(1_400_000_000);
  });

  it('seed 를 그대로 읽어도 같은 레코드가 나온다', () => {
    const 읽은것 = normalizeClient(레코드)!;
    expect(읽은것.input).toEqual(sampleClient().input);
    expect(읽은것.submissionCase).toBe(true);
  });
});
