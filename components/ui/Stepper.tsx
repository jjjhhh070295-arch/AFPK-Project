"use client";
import { steps } from "../screens/previewData";
import u from "./ui.module.css";

/**
 * 화면 진행 표시.
 *
 * 화면은 7개이고 재무설계 과정은 6단계다. 버튼에는 **화면 번호(1~7)** 를 쓰고,
 * 같은 번호가 두 번 나오지 않게 한다. 어느 재무설계 단계에 속하는지는 보조 설명으로 읽힌다.
 */
export default function Stepper({
  active,
  go,
}: {
  active: number;
  go: (n: number) => void;
}) {
  return (
    <nav className={u.stepper} aria-label="설계 화면 7단계">
      {steps.map((s, i) => (
        <button
          key={s.키}
          type="button"
          className={`${u.step} ${i === active ? u.stepCurrent : i < active ? u.stepDone : ""}`}
          aria-current={i === active ? "step" : undefined}
          onClick={() => go(i)}
          aria-label={`${s.단계}단계 ${s.이름} (재무설계 ${s.재무설계단계}단계)`}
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
