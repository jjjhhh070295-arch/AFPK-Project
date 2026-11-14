/**
 * `localStorage` 저장소 — DB 환경변수가 없을 때 쓴다.
 *
 * 기존 `lib/client-migrate.ts` 의 검증·변환을 그대로 쓰고, 읽기·쓰기만 감싼다.
 * 브라우저에서만 동작한다.
 */

import {
  LEGACY_CHECKLIST_KEY,
  STORAGE_KEY,
  STORAGE_KEY_V1,
  STORAGE_KEY_V2,
  STORAGE_KEY_V3,
  migrateStored,
  serialize,
} from '../client-migrate';
import { sampleClient, type ClientRecord } from '../plan';
import type { ClientStore, 가져오기결과, 저장결과 } from './types';

const 저장실패 =
  '브라우저 저장에 실패했습니다. 현재 화면에서는 사용할 수 있지만 새로고침하면 변경이 사라질 수 있어요.';

function item(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function 읽기(): 저장결과 {
  try {
    const r = migrateStored(
      item(STORAGE_KEY),
      item(STORAGE_KEY_V3),
      item(STORAGE_KEY_V2),
      item(STORAGE_KEY_V1),
      item(LEGACY_CHECKLIST_KEY),
    );
    if (r.migrated) {
      try {
        // 변환 전 원본을 먼저 백업한다 — 되돌릴 수 있어야 한다.
        if (r.backup) localStorage.setItem(r.backup.key, r.backup.raw);
        localStorage.setItem(STORAGE_KEY, serialize(r.clients));
      } catch {
        /* 저장이 막힌 환경 */
      }
    }
    return { clients: r.clients, error: r.error };
  } catch {
    return {
      clients: [sampleClient()],
      error: '저장된 고객 자료를 읽을 수 없습니다. 브라우저 저장 권한을 확인해 주세요.',
    };
  }
}

export const localStore: ClientStore = {
  종류: 'local',

  async 목록() {
    return 읽기();
  },

  async 저장(client: ClientRecord) {
    const 현재 = 읽기().clients;
    const 있음 = 현재.some(c => c.id === client.id);
    const 다음 = 있음
      ? 현재.map(c => (c.id === client.id ? client : c))
      : [...현재, client];
    try {
      localStorage.setItem(STORAGE_KEY, serialize(다음));
      return { clients: 다음, error: null };
    } catch {
      return { clients: 다음, error: 저장실패 };
    }
  },

  async 가져오기(): Promise<가져오기결과> {
    // 이미 이 브라우저에 있는 자료다 — 옮길 곳이 없다.
    return { 넣음: 0, 건너뜀: 0 };
  },
};
