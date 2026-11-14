/**
 * DB 저장소 — 계정 조회와 고객 CRUD.
 *
 * 모든 고객 질의에 **소유자 조건을 코드에서 직접 붙인다.** `service_role` 키는 RLS 를
 * 우회하므로 DB 정책에 기대면 사용자 간 자료가 섞인다. 테스트가 이 조건을 검증한다.
 *
 * 서버에서만 쓴다.
 */

import { normalizeClient, 예시고객기본값 } from '../client-migrate';
import type { ClientRecord } from '../plan';
import { 비밀번호확인 } from './password';
import { eq, fetchTransport, type DB설정, type Transport } from './supabase';

export type 사용자 = { id: string; username: string };

export type Repo = {
  /** username 으로 계정을 찾고 비밀번호를 확인한다. 실패하면 null. */
  로그인(username: string, 비밀번호: string): Promise<사용자 | null>;
  /** 이 계정이 가진 고객 전부 */
  고객목록(ownerId: string): Promise<ClientRecord[]>;
  /** 고객 한 명 저장(있으면 갱신) */
  고객저장(ownerId: string, client: ClientRecord): Promise<void>;
  /** 여러 명 한 번에 — 브라우저 자료 가져오기에 쓴다. 이미 있는 id 는 건너뛴다. */
  고객가져오기(ownerId: string, clients: ClientRecord[]): Promise<{ 넣음: number; 건너뜀: number }>;
  /** AI 자유 질문 하루 호출 수를 1 올리고 결과 횟수를 돌려준다. */
  호출수올리기(userId: string, day: string): Promise<number>;
};

type 행 = Record<string, unknown>;

function 행들(body: unknown): 행[] {
  return Array.isArray(body) ? (body as 행[]) : [];
}

export function makeRepo(설정: DB설정, transport: Transport = fetchTransport): Repo {
  const call = (요청: Parameters<Transport>[0]) => transport(요청, 설정);

  return {
    async 로그인(username, 비밀번호) {
      const 이름 = (username ?? '').trim();
      if (이름 === '' || !비밀번호) return null;

      const res = await call({
        method: 'GET',
        path: `users?select=id,username,password_hash&username=${eq(이름)}&limit=1`,
      });
      if (!res.ok) return null;
      const row = 행들(res.body)[0];
      if (!row) return null;

      const hash = typeof row.password_hash === 'string' ? row.password_hash : '';
      const id = typeof row.id === 'string' ? row.id : '';
      if (hash === '' || id === '') return null;
      if (!(await 비밀번호확인(비밀번호, hash))) return null;
      return { id, username: String(row.username ?? 이름) };
    },

    async 고객목록(ownerId) {
      if (!ownerId) return [];
      const res = await call({
        method: 'GET',
        // 소유자 조건을 반드시 붙인다.
        path: `clients?select=id,record,updated_at&owner_user_id=${eq(ownerId)}&order=updated_at.desc`,
      });
      if (!res.ok) return [];
      const out: ClientRecord[] = [];
      for (const row of 행들(res.body)) {
        // DB 자료도 그대로 믿지 않고 기존 검증·변환을 거친다.
        // 예시 고객은 `/demo` 와 같은 기본값이 되도록 한 번 더 보정한다 —
        // seed 레코드가 낡아도 두 경로의 설계가 갈리지 않게 한다.
        const client = normalizeClient(row.record);
        const 저장버전 = (row.record as { schemaVersion?: unknown } | null)?.schemaVersion;
        if (client) out.push(예시고객기본값(client, typeof 저장버전 === 'number' ? 저장버전 : undefined));
      }
      return out;
    },

    async 고객저장(ownerId, client) {
      if (!ownerId) throw new Error('소유자 없이 저장할 수 없습니다.');
      await call({
        method: 'POST',
        path: 'clients?on_conflict=owner_user_id,id',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: [{ id: client.id, owner_user_id: ownerId, record: client }],
      });
    },

    async 고객가져오기(ownerId, clients) {
      if (!ownerId || clients.length === 0) return { 넣음: 0, 건너뜀: 0 };
      const 있는것 = new Set((await this.고객목록(ownerId)).map(c => c.id));
      const 넣을것 = clients.filter(c => !있는것.has(c.id));
      if (넣을것.length === 0) return { 넣음: 0, 건너뜀: clients.length };
      await call({
        method: 'POST',
        path: 'clients',
        // 이미 있는 id 는 건드리지 않는다 — **자동 덮어쓰기 금지** (지시서 4-5)
        prefer: 'resolution=ignore-duplicates,return=minimal',
        body: 넣을것.map(c => ({ id: c.id, owner_user_id: ownerId, record: c })),
      });
      return { 넣음: 넣을것.length, 건너뜀: clients.length - 넣을것.length };
    },

    async 호출수올리기(userId, day) {
      const 읽기 = await call({
        method: 'GET',
        path: `advisor_usage?select=count&user_id=${eq(userId)}&day=${eq(day)}&limit=1`,
      });
      const 현재 = 읽기.ok ? Number(행들(읽기.body)[0]?.count ?? 0) : 0;
      const 다음 = (Number.isFinite(현재) ? 현재 : 0) + 1;
      await call({
        method: 'POST',
        path: 'advisor_usage?on_conflict=user_id,day',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: [{ user_id: userId, day, count: 다음 }],
      });
      return 다음;
    },
  };
}
