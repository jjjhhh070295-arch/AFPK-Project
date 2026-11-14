/**
 * 고객 자료 CRUD — 서버 Route Handler.
 *
 * `SUPABASE_SERVICE_ROLE_KEY` 는 **이 파일 쪽(서버)에서만** 읽는다. 브라우저로
 * 내려가지 않는다. 모든 질의에 로그인한 계정의 소유자 조건을 붙인다.
 *
 * DB 환경변수가 없으면 **503 과 안내**를 돌려준다. 그때 화면은 `localStorage`
 * 구현을 쓰므로 이 경로를 부르지 않는다 — 혹시 불려도 자료가 섞이지 않게 막는다.
 */

import type { NextRequest } from 'next/server';

import { getSession } from '@/lib/auth';
import { normalizeClient, 제출사례지정 } from '@/lib/client-migrate';
import { makeRepo } from '@/lib/db/repo';
import { db설정읽기 } from '@/lib/db/supabase';
import type { ClientRecord } from '@/lib/plan';

export const dynamic = 'force-dynamic';

function 오류(상태: number, 메시지: string) {
  return Response.json({ 오류: 메시지 }, { status: 상태 });
}

/** 로그인 + DB 설정을 함께 확인한다. */
async function 준비() {
  const session = await getSession();
  if (!session) return { ok: false as const, res: 오류(401, '로그인이 필요합니다. 다시 로그인해 주세요.') };

  const 상태 = db설정읽기();
  if (!상태.사용가능) return { ok: false as const, res: 오류(503, 상태.사유) };

  // 세션에 사용자 id 가 있으면 그것을 쓰고, 없으면 username 으로 찾는다.
  const repo = makeRepo(상태.설정);
  const ownerId = session.userId;
  if (!ownerId) {
    return {
      ok: false as const,
      res: 오류(409, '이 세션에는 계정 정보가 없습니다. 다시 로그인한 뒤 시도해 주세요.'),
    };
  }
  return { ok: true as const, repo, ownerId };
}

export async function GET() {
  const p = await 준비();
  if (!p.ok) return p.res;
  const clients = await p.repo.고객목록(p.ownerId);
  /*
   * 제출 사례 기본 지정 (팀 결정 D1).
   *
   * `제출사례지정` 은 **아무도 지정되지 않았을 때만** 예시 고객을 켠다. 사용자가
   * 고른 고객이 있으면 그 지정이 그대로 이긴다. 그래서 `supabase/migrations/
   * 0002_household_schema.sql` 을 실행하지 않아도 고정 카드가 보인다.
   */
  return Response.json({ clients: 제출사례지정(clients), 저장소: 'db' });
}

export async function POST(request: NextRequest) {
  const p = await 준비();
  if (!p.ok) return p.res;

  let payload: { client?: unknown; clients?: unknown };
  try {
    payload = await request.json();
  } catch {
    return 오류(400, '요청을 읽을 수 없습니다.');
  }

  // --- 브라우저 자료 가져오기 (1회성) ---
  if (request.nextUrl.searchParams.has('가져오기')) {
    const 들어온것 = Array.isArray(payload.clients) ? payload.clients : [];
    const 검증된: ClientRecord[] = [];
    for (const raw of 들어온것) {
      const c = normalizeClient(raw);
      if (c) 검증된.push(c);
    }
    if (검증된.length === 0) return 오류(400, '가져올 수 있는 고객 자료가 없습니다.');
    const 결과 = await p.repo.고객가져오기(p.ownerId, 검증된);
    const clients = await p.repo.고객목록(p.ownerId);
    return Response.json({ ...결과, clients, 저장소: 'db' });
  }

  // --- 한 명 저장 ---
  const client = normalizeClient(payload.client);
  if (!client) return 오류(400, '고객 자료를 읽을 수 없습니다. 화면을 새로고침한 뒤 다시 시도해 주세요.');

  await p.repo.고객저장(p.ownerId, { ...client, updatedAt: new Date().toISOString() });
  const clients = await p.repo.고객목록(p.ownerId);
  return Response.json({ clients, 저장소: 'db' });
}
