/**
 * 브라우저 저장 자료의 버전 변환.
 *
 * `localStorage` 를 직접 만지지 않는 순수 함수만 둔다 — `lib/client-store.ts` 가
 * 읽은 문자열을 넘기고, 테스트는 같은 함수를 그대로 호출한다.
 *
 * v3 → v4 변환 내용
 * - `ClientRecord.household` (가구 모델) 추가. 기존 `input` 에서 **구성원 1~2명으로
 *   명시 변환**한다. 누락값은 `null` 로 둬 화면이 「확인 필요」로 표시한다.
 * - `schemaVersion`·`lastConsultedAt`·`submissionCase` 추가.
 *   - `lastConsultedAt` 은 수정일로 채우지 않는다. 상담 기록이 없으면 `null`(미입력)이다.
 *   - `submissionCase` 는 예시 고객(LP-2026-0004)에만 한 번 켜 준다 (팀 결정 D1).
 *     다른 고객을 자동 지정하지 않는다.
 * - 변환 전 원본을 `lifeplan.clients.backup.v3` 에 남긴다. 되돌릴 수 있어야 한다.
 * - `input` 값은 **그대로 보존한다.** 가구 모델은 그 값에서 파생되며,
 *   `personaFromHousehold(household)` 가 다시 같은 값을 만든다
 *   (`lib/__tests__/household-project.test.ts` 가 고정).
 *
 * v2 → v3 변환 내용
 * - `ClientRecord.allocation` 추가. 없으면 `ensureAllocation` 이 기본값을 채운다.
 * - **예시 고객(김OO 부부)의 내 집 마련 목표에서 목표 시점을 비운다.** 14억 매수는
 *   향후·미확정 목표인데 결혼 연도가 박혀 있어서 월 필요 적립액이 1억 원대로 잡혔다.
 *   `예시고객주택목표보정` 이 **손대지 않은 기본값일 때만** 고친다 — 사용자가 날짜를
 *   바꿨거나 목표를 확정(confirmed)했으면 그대로 둔다.
 * - 이 보정은 **v2·v1 에서 올라올 때 한 번만** 적용한다. v3 자료를 다시 읽을 때는
 *   건드리지 않으므로, 사용자가 나중에 결혼 연도를 직접 넣어도 지워지지 않는다.
 * - 기존 고객·목표·설계 설정·체크리스트는 모두 보존한다.
 *
 * v1 → v2 변환 내용
 * - `ClientRecord.goals` 추가. 기존 고객을 지우거나 예시 고객 하나로 초기화하지 않는다.
 * - 예시 고객(김OO 부부)은 결혼·자녀·내 집 마련·노후 목표가 선택된 상태로 변환한다.
 * - 직접 등록한 고객은 결혼·내 집 마련을 선택 상태로 두고 금액은 기존 입력값에서 가져온다.
 * - 포털 이전 버전의 `lifeplan.checklist.v1` 실행 체크 상태를 고객 레코드로 옮긴다.
 * - 입력값·설계안·연금 설정·체크리스트는 모두 보존한다.
 * - 잘못된 고객 한 건 때문에 전체 목록이 사라지지 않게 고객별로 검증한다.
 *
 * 모든 변환은 멱등이다. 같은 자료에 두 번 적용해도 목표가 중복되지 않는다.
 */

import { ensureAllocation } from './allocation/allocation';
import { 매매가복구 } from './housing-price';
import { sampleClient, SCHEMA_VERSION, 입력만들기, type ClientRecord, type PlanSettings } from './plan';
import { householdFromPersona } from './household/project';
import type { HouseholdPlanInput } from './household/types';
import { validateInput } from './client-fields';
import { defaultInput, 출생연도들, type PersonaInput } from './data/persona';
import {
  defaultGoals,
  goalCatalog,
  isGoal,
  manualSource,
  sampleGoals,
  type FinancialGoal,
} from './goals';

export const STORAGE_KEY = 'lifeplan.clients.v4';
export const STORAGE_KEY_V3 = 'lifeplan.clients.v3';
export const STORAGE_KEY_V2 = 'lifeplan.clients.v2';
export const STORAGE_KEY_V1 = 'lifeplan.clients.v1';
/** 포털 이전 버전이 실행 체크리스트를 따로 저장했던 키 */
export const LEGACY_CHECKLIST_KEY = 'lifeplan.checklist.v1';
export const STORAGE_VERSION = 4;
export const EXAMPLE_CLIENT_ID = 'LP-2026-0004';

/** 변환 전 원본을 남기는 키 — 되돌릴 수 있어야 한다. */
export function 백업키(fromVersion: number): string {
  return `lifeplan.clients.backup.v${fromVersion}`;
}

export type Stored = { version: number; clients: ClientRecord[] };

/** v4 이전의 고객 레코드 — 가구 모델·메타데이터가 없다. */
export type LegacyClientRecord = Omit<ClientRecord, 'schemaVersion' | 'household' | 'lastConsultedAt' | 'submissionCase'> & {
  schemaVersion?: number;
  household?: unknown;
  lastConsultedAt?: string | null;
  submissionCase?: boolean;
};

export type MigrationResult = {
  clients: ClientRecord[];
  error: string | null;
  /** 옛 버전 자료를 변환해서 만든 결과인지 — 그렇다면 호출한 쪽이 현재 버전으로 저장한다. */
  migrated: boolean;
  /** 변환했다면 남겨 둘 원본. 호출한 쪽이 `백업키(버전)` 에 그대로 쓴다. */
  backup: { key: string; raw: string } | null;
};

// ---------------------------------------------------------------------------
// 고객 레코드 검증
// ---------------------------------------------------------------------------

const housingKeys = ['전세', '반전세', '월세'];

function isSettings(value: unknown): value is PlanSettings {
  if (!value || typeof value !== 'object') return false;
  const s = value as PlanSettings;
  return (
    housingKeys.includes(s.selected) &&
    (['대환금리', '투자수익률'] as const).every(k => Number.isFinite(s[k])) &&
    (['대환적용', '노후충격', '보수적연금', '퇴직급여반영'] as const).every(k => typeof s[k] === 'boolean') &&
    ['적정', '최소'].includes(s.생활수준) &&
    ['직전70', '패널'].includes(s.생활비방식) &&
    !!s.퇴직연금설정 &&
    !!s.연금override
  );
}

function isBoolMap(value: unknown): value is Record<string, boolean> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value as Record<string, unknown>).every(v => typeof v === 'boolean');
}

/**
 * 엔진 입력에 **빠진 칸을 기본값으로 채운다.**
 *
 * 2026-11 일반화에서 `PersonaInput` 에 손잡이(가구인원·월생활비·소득 모드·구성원별
 * 은퇴 나이 등)를 더했다. 그 전에 저장된 자료에는 그 칸이 **없다**. 채우지 않으면
 * `validateInput` 이 「숫자가 아니다」로 떨어지고, 레코드가 통째로 버려진다 —
 * 로컬 실행에서 실제로 고객 목록이 비는 것을 확인하고 고쳤다.
 *
 * 기본값은 모두 기존 동작과 같으므로 채워도 계산 결과가 바뀌지 않는다.
 */
export function 입력채우기(raw: unknown): PersonaInput | null {
  if (!raw || typeof raw !== 'object') return null;
  return { ...defaultInput, ...(raw as Partial<PersonaInput>) };
}

/** 목표를 제외한 기본 모양이 맞는지 — v1 자료도 이 검사를 통과한다. */
function hasClientShape(value: unknown): value is LegacyClientRecord & { goals?: unknown } {
  if (!value || typeof value !== 'object') return false;
  const c = value as ClientRecord;
  if (typeof c.id !== 'string' || !c.id) return false;
  if (typeof c.name !== 'string' || typeof c.notes !== 'string' || typeof c.isExample !== 'boolean') return false;
  if (typeof c.createdAt !== 'string' || typeof c.updatedAt !== 'string') return false;
  if (!isSettings(c.settings)) return false;
  if (!isBoolMap(c.checklist) || !isBoolMap(c.informationChecks)) return false;
  const input = 입력채우기(c.input);
  const initial = 입력채우기(c.initialInput);
  if (!input || !initial) return false;
  return validateInput(input) === null && validateInput(initial) === null;
}

// ---------------------------------------------------------------------------
// 목표 변환
// ---------------------------------------------------------------------------

/**
 * 카탈로그의 기본 목표 10개가 모두 있고, 같은 id 가 두 번 들어가지 않게 맞춘다.
 * 이미 있는 목표는 그대로 둔다 → 두 번 실행해도 결과가 같다.
 */
export function ensureGoalCatalog(goals: FinancialGoal[]): FinancialGoal[] {
  const seen = new Set<string>();
  const kept: FinancialGoal[] = [];
  for (const goal of goals) {
    if (seen.has(goal.id)) continue;
    seen.add(goal.id);
    kept.push(goal);
  }
  const types = new Set(kept.map(g => g.type));
  const missing = goalCatalog.filter(def => !types.has(def.type)).map(def => defaultGoals().find(g => g.type === def.type)!);
  return [...kept, ...missing];
}

/** 목표가 없던 고객에게 줄 초기 목표. 입력값에서 금액을 가져오고 새 값을 만들지 않는다. */
export function goalsForMigratedClient(client: Omit<LegacyClientRecord, 'goals'>): FinancialGoal[] {
  if (client.isExample || client.id === EXAMPLE_CLIENT_ID) return sampleGoals(client.input);

  return defaultGoals().map(goal => {
    if (goal.type === 'marriage') {
      return {
        ...goal,
        selected: true,
        priority: 'high' as const,
        targetDate: String(client.input.시작연도),
        targetAmount: client.input.결혼비용,
        source: manualSource('등록 시 입력한 결혼비용'),
      };
    }
    if (goal.type === 'housing') {
      return {
        ...goal,
        selected: true,
        priority: 'high' as const,
        targetDate: String(client.input.시작연도),
        targetAmount: client.input.희망매매가,
        source: manualSource('등록 시 입력한 희망 주택 가격'),
      };
    }
    // 입력값에 자녀 계획이 있으면 자녀 목표도 선택 상태로 옮긴다 —
    // 그러지 않으면 다음 저장에서 자녀 수가 0명으로 떨어진다.
    if (goal.type === 'childcare') {
      const 자녀들 = 출생연도들(client.input);
      if (자녀들.length === 0) return goal;
      return {
        ...goal,
        selected: true,
        priority: 'high' as const,
        targetDate: String(자녀들[0]),
        source: manualSource('등록 시 입력한 출생 예정 연도'),
        details: {
          자녀수: 자녀들.length,
          출산예정연도: 자녀들,
          월양육비직접설정: false,
          월양육비: null,
        },
      };
    }
    return goal;
  });
}

/**
 * 예시 고객의 내 집 마련 목표 보정 (v2 → v3).
 *
 * 14억 매수는 **향후 내 집 마련·시점 미확정** 목표다. v2 까지는 목표 시점이 결혼
 * 연도로 저장돼 있어서 남은 개월이 거의 없고, 월 필요 적립액이 1억 원대로 잡혀
 * 다른 목표의 월 배분을 다 먹었다.
 *
 * **사용자가 직접 바꾼 값은 유지한다** — 목표를 확정했거나(`confirmed`) 목표 시점이
 * 결혼 연도와 다르면 손대지 않는다.
 */
export function 예시고객주택목표보정(client: ClientRecord): ClientRecord {
  if (!(client.isExample || client.id === EXAMPLE_CLIENT_ID)) return client;

  let 바꿈 = false;
  const goals = client.goals.map(goal => {
    if (goal.type !== 'housing') return goal;
    if (goal.status === 'confirmed') return goal; // 사용자가 확정한 값
    if (goal.targetDate !== String(client.input.시작연도)) return goal; // 사용자가 바꾼 값
    바꿈 = true;
    return { ...goal, targetDate: null };
  });

  return 바꿈 ? { ...client, goals } : client;
}

/**
 * 고객 한 건을 v2 모양으로 맞춘다. 쓸 수 없는 자료면 null.
 *
 * @param legacyChecklist 포털 이전 `lifeplan.checklist.v1` 값. 예시 고객에만 합친다.
 *   고객 레코드에 이미 있는 항목이 우선하므로 여러 번 적용해도 값이 바뀌지 않는다.
 */
export function normalizeClient(raw: unknown, legacyChecklist?: Record<string, boolean>): ClientRecord | null {
  if (!hasClientShape(raw)) return null;
  const base = raw as LegacyClientRecord & { goals?: unknown };

  const storedGoals = Array.isArray(base.goals) && base.goals.every(isGoal)
    ? (base.goals as FinancialGoal[])
    : goalsForMigratedClient(base);

  const isExample = base.isExample || base.id === EXAMPLE_CLIENT_ID;
  const checklist = legacyChecklist && isExample
    ? { ...legacyChecklist, ...base.checklist }
    : base.checklist;

  // 빠진 엔진 입력 칸을 기본값으로 채운다 — 옛 자료가 버려지지 않게.
  const 채운입력 = 입력채우기(base.input)!;
  const initialInput = 입력채우기(base.initialInput)!;
  const household = 가구채우기({ ...base, input: 채운입력 });
  const goals = ensureGoalCatalog(storedGoals);

  /**
   * 엔진 입력은 **가구 모델에서 파생된 값**이다 (로드맵 6쪽: 하나의 입력, 하나의 결과).
   *
   * 저장된 `input` 이 가구 모델·목표와 어긋나면 **가구 모델을 따른다.** 그러지 않으면
   * 어긋난 레코드가 들어왔을 때 화면이 옛 `input` 의 숫자를 계속 보여 준다 —
   * 로컬에서 솔로로 바꾼 가구가 부부 수치로 계산되는 것을 확인하고 고쳤다.
   *
   * 투영은 무손실이므로(`엔진보정`) 정상 레코드에서는 이 재파생이 값을 바꾸지 않는다.
   * `initialInput`(등록 시 스냅샷)은 역사 기록이라 다시 만들지 않는다.
   */
  const 정합 = 매매가복구(household, goals, initialInput.희망매매가);
  const 파생 = 입력만들기(정합.household, 정합.goals, initialInput.희망매매가);
  const input = 같은입력인가(채운입력, 파생) ? 채운입력 : 파생;

  const isExample2 = base.isExample || base.id === EXAMPLE_CLIENT_ID;

  return {
    ...base,
    input,
    initialInput,
    household: 정합.household,
    checklist,
    goals: 정합.goals,
    // 멱등이다 — 이미 있으면 그 값을 그대로 쓴다.
    allocation: ensureAllocation(base.allocation),
    schemaVersion: typeof base.schemaVersion === 'number' ? base.schemaVersion : SCHEMA_VERSION,
    /**
     * 상담일은 **수정일로 채우지 않는다.** 기록이 없으면 미입력(null)이다.
     *
     * 예외: 예시 고객은 자료 기준일(`asOfDate` = 2026-10-28)이 곧 상담 기록일이다.
     * 이 기본값이 없으면 같은 고객이 `/demo` 에서는 2026.10.28, DB 경로에서는
     * 「기록 없음」으로 보여 **출처가 두 개**가 된다 (실제로 그렇게 보였다).
     */
    lastConsultedAt: base.lastConsultedAt ?? (isExample2 ? `${household.asOfDate}T00:00:00.000Z` : null),
    submissionCase: base.submissionCase === true,
  };
}

/**
 * 예시 고객 한 명에게만, **현재 버전보다 낮은 자료를 올릴 때만** 적용하는 기본값 보정.
 *
 * 왜 필요한가: DB 의 seed 레코드가 옛 값(내 집 마련 목표 시점 = 결혼 연도)을 담고
 * 있어서, 같은 고객인데 `/demo`(=`sampleClient()`) 에서는 「시점 미확정」, DB 경로에서는
 * 「2027년」으로 **설계가 갈렸다.**
 *
 * 왜 버전으로 가두는가: 현재 버전으로 저장된 자료에까지 적용하면 플래너가 **일부러**
 * 넣은 목표 시점을 매번 지운다. 그래서 `schemaVersion` 이 현재 버전에 못 미칠 때,
 * 즉 **지금 올리는 중일 때만** 한 번 보정한다.
 *
 * @param 저장버전 레코드에 적힌 `schemaVersion` (없으면 undefined)
 */
export function 예시고객기본값(client: ClientRecord, 저장버전?: number): ClientRecord {
  if (!(client.isExample || client.id === EXAMPLE_CLIENT_ID)) return client;
  if (typeof 저장버전 === 'number' && 저장버전 >= SCHEMA_VERSION) return client;
  return 예시고객주택목표보정(client);
}

/**
 * 가구 모델을 채운다. 이미 쓸 수 있는 모양이면 그대로 둬 **멱등**이다 —
 * 두 번 변환해도 사용자가 고친 구성원 정보가 초기화되지 않는다.
 */
export function 가구채우기(base: LegacyClientRecord): HouseholdPlanInput {
  if (가구모양인가(base.household)) return base.household;
  const input = 입력채우기(base.input) ?? defaultInput;
  return householdFromPersona(input, { 예시고객: base.isExample || base.id === EXAMPLE_CLIENT_ID });
}

/** 두 엔진 입력이 모든 칸에서 같은지 */
export function 같은입력인가(a: PersonaInput, b: PersonaInput): boolean {
  return (Object.keys(defaultInput) as (keyof PersonaInput)[]).every(k => a[k] === b[k]);
}

/** 저장된 가구 모델이 읽을 수 있는 모양인지 — 깨진 자료로 화면을 띄우지 않는다. */
export function 가구모양인가(value: unknown): value is HouseholdPlanInput {
  if (!value || typeof value !== 'object') return false;
  const h = value as HouseholdPlanInput;
  if (h.householdType !== 'single' && h.householdType !== 'couple') return false;
  if (!Array.isArray(h.members) || h.members.length < 1 || h.members.length > 2) return false;
  if (!h.members.every(m => typeof m?.memberId === 'string' && Array.isArray(m.incomes))) return false;
  if (!Array.isArray(h.children) || !Array.isArray(h.assets) || !Array.isArray(h.liabilities)) return false;
  if (!Array.isArray(h.householdExpenses)) return false;
  if (!h.housing || typeof h.housing !== 'object') return false;
  if (typeof h.설계시작연도 !== 'number') return false;
  return true;
}

/**
 * 제출 사례 지정 (팀 결정 D1 · v3 → v4).
 *
 * 예시 고객 `LP-2026-0004` 한 명에게만 켜 준다. 다른 고객을 자동으로 지정하지 않고,
 * 이미 지정된 고객이 있으면 건드리지 않는다.
 */
export function 제출사례지정(clients: ClientRecord[]): ClientRecord[] {
  if (clients.some(c => c.submissionCase)) return clients;
  return clients.map(c => (c.id === EXAMPLE_CLIENT_ID ? { ...c, submissionCase: true } : c));
}

/** 제출 사례를 한 명으로 바꾼다 — 나머지는 모두 끈다. */
export function 제출사례바꾸기(clients: ClientRecord[], id: string): ClientRecord[] {
  return clients.map(c => ({ ...c, submissionCase: c.id === id }));
}

// ---------------------------------------------------------------------------
// 저장 자료 읽기
// ---------------------------------------------------------------------------

function parse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined; // 구분: null = 없음, undefined = 깨짐
  }
}

function parseLegacyChecklist(raw: string | null): Record<string, boolean> | undefined {
  const data = parse(raw);
  return isBoolMap(data) ? data : undefined;
}

function readClients(data: unknown, legacyChecklist?: Record<string, boolean>): { clients: ClientRecord[]; dropped: number } | null {
  if (!data || typeof data !== 'object') return null;
  const stored = data as Stored;
  if (!Array.isArray(stored.clients)) return null;
  const clients: ClientRecord[] = [];
  let dropped = 0;
  for (const raw of stored.clients) {
    const client = normalizeClient(raw, legacyChecklist);
    const 저장버전 = (raw as { schemaVersion?: unknown } | null)?.schemaVersion;
    if (client) clients.push(예시고객기본값(client, typeof 저장버전 === 'number' ? 저장버전 : undefined));
    else dropped += 1;
  }
  return { clients, dropped };
}

function droppedMessage(dropped: number): string {
  return `고객 ${dropped}명의 자료를 읽을 수 없어 목록에서 제외했습니다. 나머지 고객은 그대로 사용할 수 있어요.`;
}

/**
 * v4 → v3 → v2 → v1 순서로 읽는다.
 *
 * 옛 버전에서 올라올 때만 한 번씩 보정을 적용한다 — 현재 버전 자료를 다시 읽을 때는
 * 건드리지 않으므로 사용자가 나중에 바꾼 값이 되돌려지지 않는다.
 *
 * @param v4raw `lifeplan.clients.v4` 원문 (현재 버전)
 * @param v3raw `lifeplan.clients.v3` 원문
 * @param v2raw `lifeplan.clients.v2` 원문
 * @param v1raw `lifeplan.clients.v1` 원문
 * @param legacyChecklistRaw `lifeplan.checklist.v1` 원문
 */
export function migrateStored(
  v4raw: string | null,
  v3raw: string | null = null,
  v2raw: string | null = null,
  v1raw: string | null = null,
  legacyChecklistRaw: string | null = null,
): MigrationResult {
  const legacyChecklist = parseLegacyChecklist(legacyChecklistRaw);
  const 읽을수없음 = (migrated = false): MigrationResult => ({
    clients: [sampleClient()],
    error: '저장된 고객 자료를 읽을 수 없습니다. 현재 변경은 저장되지 않을 수 있어요. 브라우저 저장 권한을 확인해 주세요.',
    migrated,
    backup: null,
  });

  // --- 현재 버전 ---
  const v4 = parse(v4raw);
  if (v4 === undefined) return 읽을수없음();
  if (v4 !== null) {
    const read = readClients(v4, legacyChecklist);
    if (!read) return 읽을수없음();
    if (read.clients.length === 0) {
      return { clients: [sampleClient()], error: read.dropped > 0 ? droppedMessage(read.dropped) : null, migrated: read.dropped > 0, backup: null };
    }
    return { clients: read.clients, error: read.dropped > 0 ? droppedMessage(read.dropped) : null, migrated: false, backup: null };
  }

  // --- 옛 버전에서 올리기 ---
  const 단계: { raw: string | null; 버전: number; 주택보정: boolean }[] = [
    { raw: v3raw, 버전: 3, 주택보정: false },
    { raw: v2raw, 버전: 2, 주택보정: true },
    { raw: v1raw, 버전: 1, 주택보정: true },
  ];

  for (const { raw, 버전, 주택보정 } of 단계) {
    const data = parse(raw);
    if (data === undefined) return 읽을수없음();
    if (data === null) continue;

    const read = readClients(data, legacyChecklist);
    if (!read) return 읽을수없음();
    const backup = raw === null ? null : { key: 백업키(버전), raw };
    if (read.clients.length === 0) {
      return { clients: [sampleClient()], error: read.dropped > 0 ? droppedMessage(read.dropped) : null, migrated: true, backup };
    }
    const 보정 = 주택보정 ? read.clients.map(예시고객주택목표보정) : read.clients;
    return {
      clients: 제출사례지정(보정.map(올린버전표시)),
      error: read.dropped > 0 ? droppedMessage(read.dropped) : null,
      migrated: true,
      backup,
    };
  }

  // --- 저장된 자료가 아예 없다 ---
  const example = sampleClient();
  return {
    clients: [legacyChecklist ? { ...example, checklist: { ...legacyChecklist } } : example],
    error: null,
    migrated: legacyChecklist !== undefined,
    backup: null,
  };
}

/** 변환을 마친 레코드에 현재 버전을 적는다. */
function 올린버전표시(client: ClientRecord): ClientRecord {
  return client.schemaVersion === SCHEMA_VERSION ? client : { ...client, schemaVersion: SCHEMA_VERSION };
}

export function serialize(clients: ClientRecord[]): string {
  return JSON.stringify({ version: STORAGE_VERSION, clients } satisfies Stored);
}
