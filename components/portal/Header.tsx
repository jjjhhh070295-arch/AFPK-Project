import Link from 'next/link';
import { logout } from '@/app/actions';
import { DEMO_PATH } from '@/lib/demo';
import s from './portal.module.css';

export function Brand() {
  return <Link href="/" className={s.brand} aria-label="라이프플랜 홈"><span>↗</span><b>LIFEPLAN<small>라이프플랜 AI</small></b></Link>;
}
export default function Header({ signedIn = false }: { signedIn?: boolean }) {
  return <header className={s.header} data-print="hide"><div><Brand /><nav aria-label="주요 메뉴"><Link href="/">홈</Link><Link href="/clients">고객 목록</Link>{!signedIn && <Link href={DEMO_PATH}>예시 고객</Link>}{signedIn ? <><span className={s.accountName}>데모 플래너</span><form action={logout}><button className={s.secondary}>로그아웃</button></form></> : <Link className={s.primary} href="/login">로그인 <span>↗</span></Link>}</nav></div></header>;
}
