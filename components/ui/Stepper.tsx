"use client";
import { steps } from "../screens/previewData";
import u from "./ui.module.css";

/** 재무설계 6단계 진행 표시. 메뉴 순서와 같다. */
export default function Stepper({
  active,
  go,
}: {
  active: number;
  go: (n: number) => void;
}) {
  return (
    <nav className={u.stepper} aria-label="재무설계 6단계">
      {steps.map((s, i) => (
        <button
          key={s.단계}
          type="button"
          className={`${u.step} ${i === active ? u.stepCurrent : i < active ? u.stepDone : ""}`}
          aria-current={i === active ? "step" : undefined}
          onClick={() => go(i)}
        >
          <b>{s.단계}</b>
          <span>
            <small>STEP {s.단계}</small>
            {s.이름}
          </span>
        </button>
      ))}
    </nav>
  );
}
