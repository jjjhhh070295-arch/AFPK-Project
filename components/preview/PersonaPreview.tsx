"use client";
import { useState } from "react";
import s from "./preview.module.css";
import Icon from "../ui/Icon";
import Dashboard from "../screens/Dashboard";
import Information from "../screens/Information";
import Chat from "../screens/Chat";
import Compare from "../screens/Compare";
import Execution from "../screens/Execution";
import Report from "../screens/Report";
import { tabs, screenSubtitles } from "../screens/previewData";

function Screen({ active, go }: { active: number; go: (n: number) => void }) {
  switch (active) {
    case 0:
      return <Dashboard go={go} />;
    case 1:
      return <Information />;
    case 2:
      return <Chat />;
    case 3:
      return <Compare />;
    case 4:
      return <Execution />;
    default:
      return <Report />;
  }
}

export default function PersonaPreview() {
  const [active, setActive] = useState(0);

  return (
    <div className={s.app}>
      <aside className={s.sidebar}>
        <a href="/" className={s.logo}>
          <span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 18V6m0 12h16M7 14l4-5 4 3 5-7" />
            </svg>
          </span>
          <div>
            LIFEPLAN<small>라이프플랜 AI</small>
          </div>
        </a>
        <p className={s.workspace}>MY FINANCIAL PLAN</p>
        <nav aria-label="화면 미리보기">
          {tabs.map((t, i) => (
            <button
              key={t}
              onClick={() => setActive(i)}
              aria-current={i === active ? "page" : undefined}
              className={i === active ? s.active : ""}
            >
              <Icon kind={i} />
              {t}
              {i === 2 && <small>AI</small>}
            </button>
          ))}
        </nav>
        <div className={s.sidebarBottom}>
          <div className={s.help}>
            <Icon kind={6} />
            <h3>내일을 위한 한 걸음</h3>
            <p>
              나의 삶에 맞는
              <br />
              재무계획을 시작하세요.
            </p>
          </div>
          <span>
            DESIGN PREVIEW <i />
          </span>
          <p>화면 이동만 가능한 디자인 시안</p>
        </div>
      </aside>

      <div className={s.body}>
        <header className={s.topbar}>
          <div>
            나의 재무계획 <span>/</span> <b>{tabs[active]}</b>
          </div>
          <div className={s.account}>
            <span>페르소나 미리보기</span>
            <i>P</i>
            <b>
              예비부부<small>Persona 01</small>
            </b>
          </div>
        </header>

        <main className={s.content}>
          <div className={s.title}>
            <div>
              <span className={s.eyebrow}>MY LIFE, MY PLAN</span>
              <h1>{active === 0 ? "우리의 재무 한눈에 보기" : tabs[active]}</h1>
              <p>{screenSubtitles[active]}</p>
            </div>
            <span className={s.persona}>
              <Icon kind={7} size={16} />
              결혼 준비기 <small>32세 · 31세</small>
            </span>
          </div>

          <div className={s.view} key={active} role="region" aria-label={`${tabs[active]} 화면`}>
            <Screen active={active} go={setActive} />
          </div>

          <footer className={s.footer}>
            <span>© 2026 LIFEPLAN AI</span>
            <span>AFPK 영 플래너 챌린지 · 정적 화면 시안 · 저장 및 AI 연결 없음</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
