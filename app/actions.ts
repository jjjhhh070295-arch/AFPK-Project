'use server';
import { redirect } from 'next/navigation';
import { createSession, clearSession, sessionSetupError, DEMO_USERNAME, DEMO_PASSWORD } from '@/lib/auth';

export async function login(_state: { error: string }, form: FormData) {
  // 서명 키를 쓸 수 없는 운영 환경에서는 자격 증명을 확인하기 전에 막는다.
  const setup = sessionSetupError();
  if (setup) return { error: setup };

  if (String(form.get('username')).trim() !== DEMO_USERNAME || form.get('password') !== DEMO_PASSWORD) {
    return { error: '아이디 또는 비밀번호를 확인해 주세요. 아래 데모 계정으로 로그인할 수 있어요.' };
  }
  if (!(await createSession())) return { error: sessionSetupError() ?? '로그인에 실패했습니다. 잠시 뒤에 다시 시도해 주세요.' };
  redirect('/clients');
}
export async function logout() { await clearSession(); redirect('/'); }
