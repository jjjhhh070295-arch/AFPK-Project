"use client";
import { 증여한도점검 } from "../../lib/calc/gift";
import { 증여공제 } from "../../lib/data/pension";
import { formatKRW, formatPct } from "../../lib/format";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "./ui.module.css";
import InfoTip from "./InfoTip";

/** 한도 초과 시에만 보이는 짧은 배지 — 입력값 옆에 붙인다. */
export function GiftBadge() {
  const { input } = usePlan();
  const r = 증여한도점검(input);
  if (!r.한도초과) return null;
  return (
    <span className={`${u.status} ${u.s확인필요}`} title={r.안내}>
      한도 {formatKRW(r.초과액)} 초과
    </span>
  );
}

/** 한도 초과 시 보이는 안내 문단 */
export default function GiftWarning() {
  const { input } = usePlan();
  const r = 증여한도점검(input);
  if (!r.한도초과) return null;

  return (
    <p className={u.disclaimer} style={{ background: "#fdf3f3", borderColor: "#f3dede" }}>
      <b style={{ color: "#8f3535" }}>증여세 주의</b>
      <span>
        {r.안내} 부부가 양가에서 절반씩 받아 각자 공제를 쓴다고 보면 1인당 {formatKRW(r.초과액 / 2)}씩 초과해,
        {formatPct(r.적용세율, 0)} 구간이 적용되어 <b>약 {formatKRW(r.예상증여세)}</b>의 증여세가 예상됩니다.
        <br />
        비과세 한도는 직계존속 기본공제 {formatKRW(증여공제.직계존속_기본.value)}(10년 합산)에 혼인공제{" "}
        {formatKRW(증여공제.혼인공제.value)}을 더한 1인당 1억 5,000만 원, 부부 합산{" "}
        {formatKRW(증여공제.부부합산한도)}입니다. {증여공제.기한설명}.
        <InfoTip
          label="상속세 및 증여세법 제53조(증여재산 공제) · 제53조의2(혼인·출산 증여재산 공제) · 제26조(세율)"
          formula="증여세 = (증여액 − 공제) × 세율 − 누진공제"
          sources={["S34", "S17"]}
        />
        <br />
        <span className={s.note}>
          실제 세액은 10년 내 사전 증여, 증여자별 관계, 신고세액공제에 따라 달라집니다. 세무 상담이 필요합니다.
        </span>
      </span>
    </p>
  );
}
