/**
 * 로그인 확인 — DB 가 있으면 `users` 테이블, 없으면 데모 계정.
 *
 * 순수 판정만 하고 쿠키는 만들지 않는다 (`app/actions.ts` 가 `createSession` 을 부른다).
 * 서버에서만 쓴다.
 */

import { DEMO_PASSWORD, DEMO_USERNAME } from '../auth';
import { makeRepo } from './repo';
import { db설정읽기, type Transport } from './supabase';

export type 로그인결과 =
  | { ok: true; username: string; userId?: string; 방식: 'db' | 'demo' }
  | { ok: false; 사유: string };

export const 자격오류 =
  '아이디 또는 비밀번호를 확인해 주세요. 아래 데모 계정으로 로그인할 수 있어요.';

/**
 * @param transport 테스트가 가짜 전송을 끼워 넣는다. 기본은 실제 fetch.
 * @param env 테스트가 환경변수를 주입한다.
 */
export async function 로그인확인(
  username: string,
   비밀번호: string,
  env: Record<string, string | undefined> = process.env,
  transport?: Transport,
): Promise<로그인결과> {
  const 이름 = (username ?? '').trim();
  const 상태 = db설정읽기(env);

  // --- DB 가 없으면 기존 데모 계정 방식을 그대로 쓴다 ---
  if (!상태.사용가능) {
    if (이름 !== DEMO_USERNAME || 비밀번호 !== DEMO_PASSWORD) {
      return { ok: false, 사유: 자격오류 };
    }
    return { ok: true, username: DEMO_USERNAME, 방식: 'demo' };
  }

  // --- DB 가 있으면 users 테이블을 본다 ---
  const repo = makeRepo(상태.설정, transport);
  let 사용자;
  try {
    사용자 = await repo.로그인(이름, 비밀번호);
  } catch {
    return {
      ok: false,
      사유: '로그인 서버에 연결하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.',
    };
  }
  if (!사용자) return { ok: false, 사유: 자격오류 };
  return { ok: true, username: 사용자.username, userId: 사용자.id, 방식: 'db' };
}
