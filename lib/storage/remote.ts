/**
 * 서버 저장소 — `/api/clients` 를 거쳐 Supabase 에 저장한다.
 *
 * `service_role` 키는 서버에만 있다. 브라우저는 이 모듈로 서버를 부르기만 한다.
 */

import type { ClientRecord } from '../plan';
import type { ClientStore, 가져오기결과, 저장결과 } from './types';

const 네트워크오류 = '서버에 연결하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.';

async function 요청(init: RequestInit & { path?: string }): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  try {
    const res = await fetch(`/api/clients${init.path ?? ''}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, body };
  } catch {
    return { ok: false, body: { 오류: 네트워크오류 } };
  }
}

function 목록읽기(body: Record<string, unknown>): ClientRecord[] {
  return Array.isArray(body.clients) ? (body.clients as ClientRecord[]) : [];
}

export const remoteStore: ClientStore = {
  종류: 'db',

  async 목록(): Promise<저장결과> {
    const { ok, body } = await 요청({ method: 'GET' });
    return {
      clients: 목록읽기(body),
      error: ok ? null : String(body.오류 ?? '고객 자료를 불러오지 못했습니다.'),
    };
  },

  async 저장(client: ClientRecord): Promise<저장결과> {
    const { ok, body } = await 요청({ method: 'POST', body: JSON.stringify({ client }) });
    return {
      clients: 목록읽기(body),
      error: ok ? null : String(body.오류 ?? '고객 자료를 저장하지 못했습니다.'),
    };
  },

  async 가져오기(clients: ClientRecord[]): Promise<가져오기결과> {
    const { ok, body } = await 요청({
      method: 'POST',
      path: '?가져오기=1',
      body: JSON.stringify({ clients }),
    });
    if (!ok) return { 넣음: 0, 건너뜀: clients.length };
    return {
      넣음: Number(body.넣음 ?? 0),
      건너뜀: Number(body.건너뜀 ?? 0),
    };
  },
};
