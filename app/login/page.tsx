import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import Header from '@/components/portal/Header';
import LoginForm from '@/components/portal/LoginForm';
import s from '@/components/portal/portal.module.css';
export default async function LoginPage() {
  if (await getSession()) redirect('/clients');
  return <><Header /><main className={s.loginPage}><section className={s.loginIntro}><span className={s.eyebrow}>YOUR NEXT CHAPTER</span><h1>좋은 계획은,<br />두 사람을 이해하는<br /><em>것에서 시작됩니다.</em></h1><p>처음 나누는 이야기부터 함께 정한 실행 계획까지.<br />라이프플랜에서 상담의 흐름을 이어가세요.</p><div className={s.loginQuote}><span>01 — 06</span><p>고객의 오늘을 듣고<br /><b>가능한 내일을 설계합니다.</b></p></div></section><section className={s.loginCard}><span className={s.eyebrow}>WELCOME BACK</span><h2>반가워요, 플래너님.</h2><p>로그인하고 고객의 재무계획을 이어가세요.</p><LoginForm /><small>로컬 데모 로그인입니다. 고객 자료는 이 브라우저에 저장됩니다.</small></section></main></>;
}
