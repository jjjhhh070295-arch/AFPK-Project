'use server';
import { redirect } from 'next/navigation';
import { createSession, clearSession, DEMO_USERNAME, DEMO_PASSWORD } from '@/lib/auth';

export async function login(_state: { error: string }, form: FormData) {
  if (String(form.get('username')).trim() !== DEMO_USERNAME || form.get('password') !== DEMO_PASSWORD) {
    return { error: '아이디 또는 비밀번호를 확인해 주세요. 아래 데모 계정으로 로그인할 수 있어요.' };
  }
  await createSession();
  redirect('/clients');
}
export async function logout() { await clearSession(); redirect('/'); }
