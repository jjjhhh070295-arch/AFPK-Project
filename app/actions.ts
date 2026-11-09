'use server';
import { redirect } from 'next/navigation';
import { createSession, clearSession, sessionSetupError } from '@/lib/auth';
import { 로그인확인 } from '@/lib/db/login';

export async function login(_state: { error: string }, form: FormData) {
  // 서명 키를 쓸 수 없는 운영 환경에서는 자격 증명을 확인하기 전에 막는다.
  const setup = sessionSetupError();
  if (setup) return { error: setup };

  // DB 환경변수가 있으면 users 테이블, 없으면 데모 계정(1234/1234).
  const 결과 = await 로그인확인(String(form.get('username') ?? ''), String(form.get('password') ?? ''));
  if (!결과.ok) return { error: 결과.사유 };

  if (!(await createSession(결과.username, 결과.userId))) {
    return { error: sessionSetupError() ?? '로그인에 실패했습니다. 잠시 뒤에 다시 시도해 주세요.' };
  }
  redirect('/clients');
}

export async function logout() { await clearSession(); redirect('/'); }
