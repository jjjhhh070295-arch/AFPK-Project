"use client";
import { useId, useState } from "react";

import { sourceById } from "../../lib/data/sources";
import u from "./ui.module.css";

/**
 * 수치 옆 ⓘ 툴팁. 계산식 또는 출처를 보여준다.
 * 마우스와 키보드(Tab + Enter/Esc) 모두로 열 수 있다.
 */
export default function InfoTip({
  label,
  formula,
  cell,
  sources = [],
}: {
  /** 설명 문장 */
  label: string;
  /** 계산식 — 있으면 코드 블록으로 보여준다 */
  formula?: string;
  /** 엑셀 셀 주소 */
  cell?: string;
  /** sources.ts 의 id 목록 */
  sources?: string[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <span
      className={u.tip}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <button
        type="button"
        className={u.tipBtn}
        aria-label={`설명 보기: ${label}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        i
      </button>
      {open && (
        <span className={u.tipBody} role="tooltip" id={id}>
          {label}
          {formula && <code>{formula}</code>}
          {cell && <code>엑셀 {cell}</code>}
          {sources.length > 0 && (
            <span className={u.tipSources}>
              {sources.map((sid) => {
                const s = sourceById.get(sid);
                if (!s) return null;
                return (
                  <a key={sid} href={s.url} target="_blank" rel="noreferrer noopener">
                    [{sid}] {s.제목}
                  </a>
                );
              })}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
