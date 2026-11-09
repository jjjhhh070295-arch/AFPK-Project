/**
 * 고객 저장소 인터페이스 — 하나의 계약, 두 구현.
 *
 *   - `lib/storage/local.ts`  — 브라우저 `localStorage` (DB 환경변수가 없을 때)
 *   - `lib/storage/remote.ts` — 서버 `/api/clients` → Supabase (DB 가 켜졌을 때)
 *
 * 화면은 이 인터페이스만 본다. 어느 구현이 꽂혔는지 알 필요가 없다.
 * 비동기로 둔 이유는 DB 구현이 네트워크를 타기 때문이다 — `localStorage` 구현도
 * 같은 모양을 맞춘다.
 */

import type { ClientRecord } from '../plan';

export type 저장결과 = {
  clients: ClientRecord[];
  /** 사용자에게 보여줄 오류 (저장 실패 등). 없으면 null */
  error: string | null;
};

export type 가져오기결과 = { 넣음: number; 건너뜀: number };

export interface ClientStore {
  /** 어디에 저장하는지 — 화면에 알린다 */
  readonly 종류: 'local' | 'db';
  /** 전체 목록 */
  목록(): Promise<저장결과>;
  /** 한 명 저장(있으면 갱신) */
  저장(client: ClientRecord): Promise<저장결과>;
  /**
   * 브라우저에 남아 있던 고객을 계정으로 옮긴다.
   * **이미 있는 id 는 건드리지 않는다** — 자동 덮어쓰기 금지.
   * `local` 구현에서는 할 일이 없다.
   */
  가져오기(clients: ClientRecord[]): Promise<가져오기결과>;
}
