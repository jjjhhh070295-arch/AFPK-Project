'use client';
import { useActionState, useState } from 'react';
import { login } from '@/app/actions';
import s from './portal.module.css';
export default function LoginForm() {
  const [state, action, pending] = useActionState(login, { error: '' });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  return <><form action={action} className={s.loginForm}>
    <label>아이디<input name="username" type="text" autoComplete="username" placeholder="아이디를 입력해 주세요" value={username} onChange={e => setUsername(e.target.value)} required /></label>
    <label>비밀번호<input name="password" type="password" autoComplete="current-password" placeholder="비밀번호를 입력해 주세요" value={password} onChange={e => setPassword(e.target.value)} required /></label>
    {state.error && <p role="alert" className={s.error}>{state.error}</p>}
    <button className={s.primary} disabled={pending}>{pending ? '로그인 중…' : '로그인하고 시작하기'} <span>→</span></button>
  </form><div className={s.demoBox}><b>먼저 둘러보고 싶다면</b><p>로컬 미리보기용 데모 계정을 사용해 보세요.</p><dl><div><dt>아이디</dt><dd>1234</dd></div><div><dt>비밀번호</dt><dd>1234</dd></div></dl><button type="button" className={s.secondary} onClick={() => { setUsername('1234'); setPassword('1234'); }}>데모 계정 채우기</button></div></>;
}
