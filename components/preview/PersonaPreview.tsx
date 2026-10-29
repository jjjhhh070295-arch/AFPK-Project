"use client";
import { useState } from "react";

import { PlanProvider, usePlan } from "../PlanContext";
import s from "./preview.module.css";
import Icon from "../ui/Icon";
import Stepper from "../ui/Stepper";
import Chat from "../screens/Chat";
import Information from "../screens/Information";
import Dashboard from "../screens/Dashboard";
import Compare from "../screens/Compare";
import Execution from "../screens/Execution";
import Report from "../screens/Report";
import { steps } from "../screens/previewData";

/** 화면 순서 = 재무설계 6단계 순서 */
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
    default:
      return <Report />;
  }
}

function Shell() {
  const [active, setActive] = useState(0);
  const { selected, input } = usePlan();
  const meta = steps[active]!;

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
        <p className={s.workspace}>재무설계 6단계</p>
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
          <p>모든 수치는 현금흐름표 v4 기준</p>
        </div>
      </aside>

      <div className={s.body}>
        <header className={s.topbar}>
          <div>
            나의 재무계획 <span>/</span> <b>{meta.이름}</b>
          </div>
          <div className={s.account}>
            <span>{meta.제목}</span>
            <i>김</i>
            <b>
              김OO 부부<small>LP-2026-0004</small>
            </b>
          </div>
        </header>

        <main className={s.content}>
          <Stepper active={active} go={setActive} />

          <div className={s.title}>
            <div>
              <span className={s.eyebrow}>{meta.eyebrow}</span>
              <h1>{meta.제목}</h1>
              <p>{meta.부제}</p>
            </div>
            <span className={s.persona}>
              <Icon kind={7} size={16} />
              결혼 준비기{" "}
              <small>
                {input.남편나이}세 · {input.아내나이}세
              </small>
            </span>
          </div>

          <p className={s.note} style={{ marginBottom: 20 }}>
            {meta.단계설명}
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

export default function PersonaPreview() {
  return (
    <PlanProvider>
      <Shell />
    </PlanProvider>
  );
}
