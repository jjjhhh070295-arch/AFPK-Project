import { 대출고지문구, sources } from "../../lib/data/sources";
import u from "./ui.module.css";

/** 대출 관련 화면 하단 고정 문구 (SPEC 4장 공통) */
export default function Disclaimer() {
  return (
    <p className={u.disclaimer}>
      <b>고지</b>
      <span>{대출고지문구}</span>
    </p>
  );
}

/** 출처 각주 목록 — 6단계 리포트와 각 화면 하단에서 쓴다. */
export function SourceList({ ids }: { ids?: string[] }) {
  const 목록 = ids ? sources.filter((s) => ids.includes(s.id)) : sources;
  return (
    <ul className={u.footnotes}>
      {목록.map((s) => (
        <li key={s.id}>
          <b>[{s.id}]</b>
          <span>
            {s.제목} ·{" "}
            <a href={s.url} target="_blank" rel="noreferrer noopener">
              {s.url}
            </a>{" "}
            (확인일 {s.확인일})
          </span>
        </li>
      ))}
    </ul>
  );
}
