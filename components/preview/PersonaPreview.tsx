"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { logout } from "../../app/actions";
import { DEMO_BADGE, DEMO_NOTE } from "../../lib/demo";
import { stepFromParam } from "../../lib/steps";
import portal from "../portal/portal.module.css";

import { usePlan } from "../PlanContext";
import s from "./preview.module.css";
import Icon from "../ui/Icon";
import Stepper from "../ui/Stepper";
import { 한줄소개 } from "../../lib/household/profile";
import { 매매가충돌 } from "../../lib/housing-price";
import { formatKRW } from "../../lib/format";
import Chat from "../screens/Chat";
import Information from "../screens/Information";
import Dashboard from "../screens/Dashboard";
import Compare from "../screens/Compare";
import Execution from "../screens/Execution";
import Allocation from "../screens/Allocation";
import Report from "../screens/Report";
import { steps } from "../screens/previewData";

/** 화면 순서 — 화면 7개가 재무설계 6단계를 덮는다 (자산배분은 「실행」 단계) */
function Screen({ active, go }: { active: number; go: (n: number) => void }) {
  switch (active) {
    case 0:
      return <Chat />;
    case 1:
      return <Information />;
    case 2:
      return <Dashboard go={go} />;
    case 3:
      return <Compare />;
    case 4:
      return <Execution />;
    case 5:
      return <Allocation />;
    default:
      return <Report />;
  }
}

export default function PersonaPreview({ storageError, readOnly = false, initialStep }: {
  storageError: string | null;
  readOnly?: boolean;
  /** 서버가 `?step=` 에서 정한 초기 화면. 주면 클라이언트 쿼리 대신 이 값을 쓴다. */
  initialStep?: number;
}) {
  const params = useSearchParams();
  const [active, setActive] = useState(() => initialStep ?? stepFromParam(params.get("step")));
  const { selected, input, client, 가격선택 } = usePlan();
  const meta = steps[active]!;
  const 솔로 = input.가구인원 < 2;
  const 부제 = 솔로
    ? meta.부제
        .replace("두 분의 이야기를", "고객의 이야기를")
        .replace("두 사람의 정보를", "고객 정보를")
        .replace("두 사람의 오늘을 살펴보고, 함께할 내일을 준비해요.", "오늘의 재무상태를 살펴보고 내일을 준비해요.")
        .replace("두 사람의 목표와 계획을", "목표와 계획을")
    : meta.부제;
  const 단계설명 = 솔로
    ? meta.단계설명
        .replace("생활비·자녀 입력값과 ", "생활비 입력값과 ")
        .replace("결혼 시점 자기자금을", "주거 투입 가능 자기자금을")
        .replace("확인이 필요한 12항목입니다.", "확인이 필요한 항목입니다.")
    : meta.단계설명;
  const 가격충돌 = 매매가충돌(client.household, client.goals, client.initialInput?.희망매매가);

  return (
    <div className={s.app}>
      <aside className={s.sidebar}>
        <Link href="/" className={s.logo}>
          <span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 18V6m0 12h16M7 14l4-5 4 3 5-7" />
            </svg>
          </span>
          <div>
            LIFEPLAN<small>라이프플랜 AI</small>
          </div>
        </Link>
        <div className={portal.customerNav}><Link href="/">홈</Link>{readOnly ? <Link href="/login">로그인</Link> : <Link href="/clients">고객 목록</Link>}</div>
        <p className={s.workspace}>재무설계 6단계 · 화면 {steps.length}개</p>
        <nav aria-label="재무설계 단계">
          {steps.map((t, i) => (
            <button
              key={t.이름}
              onClick={() => setActive(i)}
              aria-current={i === active ? "page" : undefined}
              className={i === active ? s.active : ""}
            >
              <Icon kind={t.icon} />
              {t.이름}
              <small>{t.단계}</small>
            </button>
          ))}
        </nav>
        <div className={s.sidebarBottom}>
          <div className={s.help}>
            <Icon kind={6} />
            <h3>선택한 설계안</h3>
            <p>
              <b>{selected}</b>
              <br />
              4단계에서 바꿀 수 있어요.
            </p>
          </div>
          <span>
            AFPK 영 플래너 챌린지 <i />
          </span>
          <p>고객 입력값과 공통 가정으로 계산</p>
        </div>
      </aside>

      <div className={s.body}>
        <header className={s.topbar}>
          <div>
            나의 재무계획 <span>/</span> <b>{meta.이름}</b>
          </div>
          <div className={s.account}>
            <i>{client.name.slice(0,1)}</i>
            <b>
              {client.name}<small>{client.id}</small>
            </b>
            {readOnly
              ? <b className={s.badge} data-demo="readonly">{DEMO_BADGE}</b>
              : <form action={logout}><button className={s.button}>로그아웃</button></form>}
          </div>
        </header>

        <main className={s.content}>
          {readOnly
            ? <><div className={portal.customerNav} data-print="hide"><Link href="/">← 홈</Link><Link href="/login">플래너 로그인</Link><b>{DEMO_BADGE}</b><span>저장하지 않습니다</span></div><p className={portal.notice}>{DEMO_NOTE}</p></>
            : <div className={portal.customerNav} data-print="hide"><Link href="/clients">← 고객 목록</Link><Link href={`/clients/${client.id}/edit`}>고객 정보 수정</Link>{/* A1·A2: 「예시 고객」 장식 배지와 「이 브라우저에 자동 저장」 상시 배지를 없앴다.
            실제 저장 실패는 아래 경고로 알린다 — 저장 상태를 숨기지는 않는다. */}{storageError && <span>저장 확인 필요</span>}</div>}
          {storageError && <p className={portal.error} role="alert">{storageError}</p>}
          {가격충돌 && (
            <div className={portal.error} role="alert">
              <b>목표 금액과 희망 주택 가격이 다릅니다 — 어느 값을 쓸지 선택</b>
              <p style={{ margin: "6px 0 0" }}>
                내 집 마련 목표 금액 {formatKRW(가격충돌.목표금액)} · 희망 주택 가격 {formatKRW(가격충돌.가구가격)}. 고르기
                전에는 어느 쪽도 설계 가격으로 쓰지 않습니다 — 아래 숫자는 희망 주택 가격 기준이라 목표 금액과 다를 수
                있습니다.
              </p>
              {!readOnly && (
                <p style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0 0" }}>
                  <button type="button" className={s.button} onClick={() => 가격선택(가격충돌.목표금액)}>
                    목표 금액 {formatKRW(가격충돌.목표금액)} 쓰기
                  </button>
                  <button type="button" className={s.button} onClick={() => 가격선택(가격충돌.가구가격)}>
                    희망 주택 가격 {formatKRW(가격충돌.가구가격)} 쓰기
                  </button>
                </p>
              )}
            </div>
          )}
          <Stepper active={active} go={setActive} />

          <div className={s.title}>
            <div>
              <span className={s.eyebrow}>{meta.eyebrow}</span>
              <h1>{meta.이름}</h1>
              <p>{부제}</p>
            </div>
            {/* A3: 「결혼 준비기」 고정 문구를 없애고 저장된 가구에서 조립한다. */}
            <span className={s.persona}>
              <Icon kind={7} size={16} />
              {한줄소개(client.household)}
            </span>
          </div>

          <p className={s.note} style={{ marginBottom: 20 }}>
            {단계설명}
          </p>

          <div className={s.view} key={active} role="region" aria-label={`${meta.이름} 화면`}>
            <Screen active={active} go={setActive} />
          </div>

          <footer className={s.footer}>
            <span>© 2026 LIFEPLAN AI</span>
            <span>AFPK 영 플래너 챌린지 · 가명 상담 · 금융상품 권유가 아닙니다</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
