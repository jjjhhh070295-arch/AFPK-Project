"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { 은퇴시뮬레이션결과 } from "../../lib/calc/retirement";
import { formatKRW } from "../../lib/format";
import u from "../ui/ui.module.css";

const 색 = ["#8a7054", "#3269ed", "#4a7d79", "#647591"];

/** 은퇴 후 자산 잔액 추이 (남편 60세 → 90세), 수익률별 */
export default function RetirementChart({
  결과,
  기준이름 = "남편",
}: {
  결과: 은퇴시뮬레이션결과[];
  물가상승률?: number;
  /** 축 라벨. 1인 가구는 본인, 예비부부는 남편. */
  기준이름?: string;
}) {
  const 기준 = 결과[0];
  if (!기준) return null;

  const data = 기준.연도별.map((row, i) => {
    const o: Record<string, number> = { 나이: row.남편나이, 연도: row.연도 };
    for (const r of 결과) {
      const v = r.연도별[i];
      // 장기 금액이라 명목으로 두면 물가 때문에 과대해 보인다. 2026년 실질로 그린다.
      if (v) o[`${(r.수익률 * 100).toFixed(0)}%`] = Math.round(v.기말잔액실질);
    }
    return o;
  });

  const 억 = (v: number) => (v / 100_000_000).toFixed(0);

  return (
    <>
      <div className={u.chartLegend}>
        <span>{기준이름} 나이별 자산 잔액 — 금액은 2026년 실질 가치, 수익률은 명목</span>
        <span style={{ marginLeft: "auto" }}>단위: 억 원</span>
      </div>
      <div className={u.chartBox}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 12, right: 10, left: 4, bottom: 4 }}>
            <defs>
              {결과.map((r, i) => (
                <linearGradient key={r.수익률} id={`g${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={색[i]} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={색[i]} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke="#eef2f8" vertical={false} />
            <XAxis
              dataKey="나이"
              tick={{ fontSize: 11, fill: "#6d7582" }}
              tickLine={false}
              axisLine={{ stroke: "#e3e9f2" }}
              tickFormatter={(v) => `${v}세`}
            />
            <YAxis
              tickFormatter={억}
              tick={{ fontSize: 11, fill: "#6d7582" }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <ReferenceLine y={0} stroke="#c04949" strokeDasharray="4 3" strokeWidth={1.4} />
            <Tooltip
              formatter={(v: number, name) => [formatKRW(v), `명목 수익률 ${name}`]}
              labelFormatter={(l) => `${기준이름} ${l}세`}
              contentStyle={{ fontSize: 12, borderRadius: 9, border: "1px solid #e3e9f2" }}
            />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
            {결과.map((r, i) => (
              <Area
                key={r.수익률}
                type="monotone"
                dataKey={`${(r.수익률 * 100).toFixed(0)}%`}
                stroke={색[i]}
                strokeWidth={1.9}
                fill={`url(#g${i})`}
              />
            ))}
            {결과.map((r, i) =>
              r.소진나이 !== null ? (
                <ReferenceDot
                  key={`x${r.수익률}`}
                  x={r.소진나이}
                  y={0}
                  r={5}
                  fill="#fff"
                  stroke={색[i]}
                  strokeWidth={2.4}
                />
              ) : null,
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className={u.chartLegend}>
        {결과.map((r, i) => (
          <span key={r.수익률}>
            <i style={{ background: 색[i] }} />
            {(r.수익률 * 100).toFixed(0)}% ·{" "}
            {r.소진나이 !== null ? `${r.소진나이}세 소진` : `90세 잔액 ${formatKRW(r.최종잔액실질)}`}
          </span>
        ))}
      </div>
    </>
  );
}
