/**
 * 브라우저 저장 자료의 버전 변환.
 *
 * `localStorage` 를 직접 만지지 않는 순수 함수만 둔다 — `lib/client-store.ts` 가
 * 읽은 문자열을 넘기고, 테스트는 같은 함수를 그대로 호출한다.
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
import { sampleClient, type ClientRecord, type PlanSettings } from './plan';
import { validateInput } from './client-fields';
import { 출생연도들 } from './data/persona';
import {
  defaultGoals,
  goalCatalog,
  isGoal,
  manualSource,
  sampleGoals,
  type FinancialGoal,
} from './goals';

export const STORAGE_KEY = 'lifeplan.clients.v3';
export const STORAGE_KEY_V2 = 'lifeplan.clients.v2';
export const STORAGE_KEY_V1 = 'lifeplan.clients.v1';
/** 포털 이전 버전이 실행 체크리스트를 따로 저장했던 키 */
export const LEGACY_CHECKLIST_KEY = 'lifeplan.checklist.v1';
export const STORAGE_VERSION = 3;
export const EXAMPLE_CLIENT_ID = 'LP-2026-0004';

export type Stored = { version: number; clients: ClientRecord[] };

export type MigrationResult = {
  clients: ClientRecord[];
  error: string | null;
  /** v1 자료를 변환해서 만든 결과인지 — 그렇다면 호출한 쪽이 v2 로 저장한다. */
  migrated: boolean;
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

/** 목표를 제외한 기본 모양이 맞는지 — v1 자료도 이 검사를 통과한다. */
function hasClientShape(value: unknown): value is Omit<ClientRecord, 'goals'> & { goals?: unknown } {
  if (!value || typeof value !== 'object') return false;
  const c = value as ClientRecord;
  if (typeof c.id !== 'string' || !c.id) return false;
  if (typeof c.name !== 'string' || typeof c.notes !== 'string' || typeof c.isExample !== 'boolean') return false;
  if (typeof c.createdAt !== 'string' || typeof c.updatedAt !== 'string') return false;
  if (!c.input || !c.initialInput || !isSettings(c.settings)) return false;
  if (!isBoolMap(c.checklist) || !isBoolMap(c.informationChecks)) return false;
  return validateInput(c.input) === null && validateInput(c.initialInput) === null;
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
export function goalsForMigratedClient(client: Omit<ClientRecord, 'goals'>): FinancialGoal[] {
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
  const base = raw as Omit<ClientRecord, 'goals'> & { goals?: unknown };

  const storedGoals = Array.isArray(base.goals) && base.goals.every(isGoal)
    ? (base.goals as FinancialGoal[])
    : goalsForMigratedClient(base);

  const isExample = base.isExample || base.id === EXAMPLE_CLIENT_ID;
  const checklist = legacyChecklist && isExample
    ? { ...legacyChecklist, ...base.checklist }
    : base.checklist;

  return {
    ...base,
    checklist,
    goals: ensureGoalCatalog(storedGoals),
    // 멱등이다 — 이미 있으면 그 값을 그대로 쓴다.
    allocation: ensureAllocation((base as { allocation?: unknown }).allocation),
  };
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
    if (client) clients.push(client);
    else dropped += 1;
  }
  return { clients, dropped };
}

function droppedMessage(dropped: number): string {
  return `고객 ${dropped}명의 자료를 읽을 수 없어 목록에서 제외했습니다. 나머지 고객은 그대로 사용할 수 있어요.`;
}

/**
 * v2 → v1 순서로 읽는다.
 *
 * v3 → v2 → v1 순서로 읽는다.
 *
 * @param v3raw `lifeplan.clients.v3` 원문 (현재 버전)
 * @param v2raw `lifeplan.clients.v2` 원문
 * @param v1raw `lifeplan.clients.v1` 원문
 * @param legacyChecklistRaw `lifeplan.checklist.v1` 원문
 */
export function migrateStored(
  v3raw: string | null,
  v2raw: string | null,
  v1raw: string | null = null,
  legacyChecklistRaw: string | null = null,
): MigrationResult {
  const legacyChecklist = parseLegacyChecklist(legacyChecklistRaw);

  const v3 = parse(v3raw);
  if (v3 === undefined) {
    return {
      clients: [sampleClient()],
      error: '저장된 고객 자료를 읽을 수 없습니다. 현재 변경은 저장되지 않을 수 있어요. 브라우저 저장 권한을 확인해 주세요.',
      migrated: false,
    };
  }
  if (v3 !== null) {
    // 현재 버전 자료다 — 예시 고객 보정을 다시 적용하지 않는다.
    const read = readClients(v3, legacyChecklist);
    if (!read) {
      return {
        clients: [sampleClient()],
        error: '저장된 고객 자료를 읽을 수 없습니다. 현재 변경은 저장되지 않을 수 있어요. 브라우저 저장 권한을 확인해 주세요.',
        migrated: false,
      };
    }
    if (read.clients.length === 0) {
      return {
        clients: [sampleClient()],
        error: read.dropped > 0 ? droppedMessage(read.dropped) : null,
        migrated: read.dropped > 0,
      };
    }
    return {
      clients: read.clients,
      error: read.dropped > 0 ? droppedMessage(read.dropped) : null,
      migrated: false,
    };
  }

  // v3 이 없다 → v2 변환 (예시 고객 주택 목표 보정을 한 번 적용한다)
  const v2 = parse(v2raw);
  if (v2 !== undefined && v2 !== null) {
    const read = readClients(v2, legacyChecklist);
    if (read && read.clients.length > 0) {
      return {
        clients: read.clients.map(예시고객주택목표보정),
        error: read.dropped > 0 ? droppedMessage(read.dropped) : null,
        migrated: true,
      };
    }
    if (read && read.clients.length === 0) {
      return {
        clients: [sampleClient()],
        error: read.dropped > 0 ? droppedMessage(read.dropped) : null,
        migrated: true,
      };
    }
    return {
      clients: [sampleClient()],
      error: '저장된 고객 자료를 읽을 수 없습니다. 현재 변경은 저장되지 않을 수 있어요. 브라우저 저장 권한을 확인해 주세요.',
      migrated: false,
    };
  }
  if (v2 === undefined) {
    return {
      clients: [sampleClient()],
      error: '저장된 고객 자료를 읽을 수 없습니다. 현재 변경은 저장되지 않을 수 있어요. 브라우저 저장 권한을 확인해 주세요.',
      migrated: false,
    };
  }

  // v2 도 없다 → v1 변환
  const v1 = parse(v1raw);
  if (v1 === undefined) {
    return {
      clients: [sampleClient()],
      error: '이전 버전의 고객 자료를 읽을 수 없어 예시 고객으로 시작합니다.',
      migrated: false,
    };
  }
  if (v1 === null) {
    const example = sampleClient();
    return {
      clients: [legacyChecklist ? { ...example, checklist: { ...legacyChecklist } } : example],
      error: null,
      migrated: legacyChecklist !== undefined,
    };
  }

  const read = readClients(v1, legacyChecklist);
  if (!read || read.clients.length === 0) {
    return {
      clients: [sampleClient()],
      error: read && read.dropped > 0 ? droppedMessage(read.dropped) : '이전 버전의 고객 자료를 읽을 수 없어 예시 고객으로 시작합니다.',
      migrated: true,
    };
  }
  return {
    clients: read.clients.map(예시고객주택목표보정),
    error: read.dropped > 0 ? droppedMessage(read.dropped) : null,
    migrated: true,
  };
}

export function serialize(clients: ClientRecord[]): string {
  return JSON.stringify({ version: STORAGE_VERSION, clients } satisfies Stored);
}
