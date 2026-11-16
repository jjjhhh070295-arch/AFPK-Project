import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { DEMO_PATH } from '@/lib/demo';
import Header from '@/components/portal/Header';
import s from '@/components/portal/portal.module.css';

/*
 * 「나의 재무설계 시작하기」는 **고객 목록(`/clients`)** 으로 간다.
 *
 * 전에는 로그인 상태에서 바로 신규 등록 화면으로 보냈다. 이미 등록한 고객이
 * 있어도 빈 등록 폼이 먼저 떠서, 이어서 하려면 뒤로 가야 했다. 로그인 전에는
 * `/login` 으로 보내고, 로그인 뒤 이동 경로(`app/actions.ts` 의 `login`)가
 * 이미 `/clients` 라 같은 자리로 돌아온다.
 *
 * 「예시 고객 살펴보기」(`/demo`)는 로그인과 무관하게 그대로 둔다.
 */
export default async function LandingPage() {
  const session = await getSession();
  return <><Header signedIn={!!session} /><main className={s.home}>
    <section className={s.hero}>
      <div className={s.heroCopy}><span className={s.eyebrow}><i /> LIFE, PLANNED TOGETHER</span><h1>오늘의 선택을,<br /><em>함께할 내일로.</em></h1><p>결혼, 첫 집, 그리고 그다음의 삶까지.<br />두 사람의 재무정보를 모아 더 나은 선택을 준비하세요.</p><div className={s.heroActions}><Link className={s.primary} href={session ? '/clients' : '/login'}>나의 재무설계 시작하기 <span>↗</span></Link><Link className={s.textLink} href={DEMO_PATH}>예시 고객 살펴보기 →</Link></div><div className={s.heroFoot}><span>01 / 06</span><p>첫 상담부터 실행·점검까지<br /><b>하나의 흐름으로 이어지는 재무설계</b></p></div></div>
      <div className={s.heroVisual} aria-label="결혼, 주거, 노후를 잇는 생애 계획 예시"><div className={s.visualGrid} /><div className={s.orbit} /><div className={s.visualLabel}>A PLAN FOR YOUR LIFE<span>OUR NEXT CHAPTER</span></div><div className={s.planIllustration}><div className={s.illustrationTop}><span>↗</span><b>두 사람의 라이프플랜</b><i>예시</i></div><h2>가능한 내일을<br />하나씩 그려보세요.</h2><svg viewBox="0 0 360 150" fill="none" aria-hidden="true"><path d="M10 135H350M10 90H350M10 45H350" stroke="#e7edf6" strokeDasharray="4 5"/><path d="M10 130C50 130 50 105 95 108S150 125 180 80S240 95 270 45S320 40 350 15" stroke="#3269ed" strokeWidth="4"/><circle cx="95" cy="108" r="6" fill="white" stroke="#3269ed" strokeWidth="3"/><circle cx="180" cy="80" r="6" fill="white" stroke="#3269ed" strokeWidth="3"/><circle cx="270" cy="45" r="6" fill="white" stroke="#3269ed" strokeWidth="3"/></svg><div className={s.visualMilestones}><span>결혼 준비</span><span>첫 집 마련</span><span>노후 준비</span></div></div><div className={s.floatingNote}><span>✓</span><div><small>우리에게 맞는 선택</small><b>계획은 구체적으로, 마음은 가볍게.</b></div></div><span className={s.visualCaption}>LIFEPLAN AI · FINANCIAL PLANNING</span></div>
    </section>
    <section className={s.journey}><div><span className={s.eyebrow}>FROM TODAY TO TOMORROW</span><h2>흩어진 숫자가<br />하나의 계획이 되도록.</h2><p>고객을 등록하고, 필요한 정보를 채운 뒤<br />같은 기준으로 여러 선택을 비교해 보세요.</p></div><ol>{[['01','두 사람의 오늘','소득과 자산, 앞으로의 목표를 직접 입력해요.'],['02','우리에게 맞는 선택','주거 방식과 현금흐름, 노후 가정을 비교해요.'],['03','실천으로 이어지는 계획','선택한 설계안을 리포트와 체크리스트로 남겨요.']].map(([n,t,d]) => <li key={n}><span>{n}</span><div><h3>{t}</h3><p>{d}</p></div><span>↗</span></li>)}</ol></section>
    <section className={s.homeCta}><div><span className={s.eyebrow}>LET’S MAKE A PLAN</span><h2>첫 번째 고객의 이야기를 시작해 볼까요?</h2><p>직접 등록하거나, 준비된 예비부부 예시로 흐름을 경험해 보세요.</p></div><Link href={session ? '/clients' : DEMO_PATH} className={s.primary}>{session ? '고객 목록 열기 →' : '예시 고객 살펴보기 →'}</Link></section>
  </main><footer className={s.siteFooter}><b>LIFEPLAN AI</b><span>AFPK 영 플래너 챌린지 · 로컬 데모</span><span>고객을 이해하는 일에서 시작하는 재무설계.</span></footer></>;
}
