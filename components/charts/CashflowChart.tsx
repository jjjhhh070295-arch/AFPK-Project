"use client";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { 현금흐름결과 } from "../../lib/calc/cashflow";
import { formatKRW, formatMan } from "../../lib/format";
import { scenarioColors } from "../screens/previewData";
import u from "../ui/ui.module.css";

const 시나리오들 = ["전세", "반전세", "월세"] as const;

export default function CashflowChart({ cf }: { cf: 현금흐름결과 }) {
  const [mode, setMode] = useState<"월여유" | "누적여유">("월여유");

  const data = cf.공통.map((c, i) => {
    const row: Record<string, number | string> = { 연도: c.연도 };
    for (const k of 시나리오들) {
      const r = cf.시나리오[k].연도별[i];
      if (r) row[k] = mode === "월여유" ? Math.round(r.월여유) : Math.round(r.누적여유);
    }
    return row;
  });

  const 만원 = (v: number) => Math.round(v / 10_000).toLocaleString("ko-KR");

  return (
    <>
      <div className={u.chartLegend}>
        <div className={u.chartToggle}>
          <button type="button" className={mode === "월여유" ? u.on : ""} onClick={() => setMode("월여유")}>
            월 여유 추이
          </button>
          <button type="button" className={mode === "누적여유" ? u.on : ""} onClick={() => setMode("누적여유")}>
            누적 여유
          </button>
        </div>
        <span style={{ marginLeft: "auto" }}>단위: 만 원</span>
      </div>

      <div className={u.chartBox}>
        <ResponsiveContainer width="100%" height="100%">
          {mode === "월여유" ? (
            <LineChart data={data} margin={{ top: 12, right: 10, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#eef2f8" vertical={false} />
              <XAxis dataKey="연도" tick={{ fontSize: 11, fill: "#8d98a9" }} tickLine={false} axisLine={{ stroke: "#e3e9f2" }} />
              <YAxis tickFormatter={만원} tick={{ fontSize: 11, fill: "#8d98a9" }} tickLine={false} axisLine={false} width={48} />
              <ReferenceLine y={0} stroke="#c04949" strokeDasharray="4 3" strokeWidth={1.4} />
              <Tooltip
                formatter={(v: number, name) => [formatMan(v), name as string]}
                labelFormatter={(l) => `${l}년 · 월 여유금액`}
                contentStyle={{ fontSize: 12, borderRadius: 9, border: "1px solid #e3e9f2" }}
              />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
              {시나리오들.map((k) => (
                <Line
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stroke={scenarioColors[k]}
                  strokeWidth={k === "반전세" ? 2.6 : 1.8}
                  dot={{ r: 2.5 }}
                  activeDot={{ r: 5 }}
                />
              ))}
              {시나리오들.map((k) => {
                const s = cf.시나리오[k];
                return (
                  <ReferenceDot
                    key={`low-${k}`}
                    x={s.최저연도}
                    y={Math.round(s.최저월여유)}
                    r={5}
                    fill="#fff"
                    stroke={scenarioColors[k]}
                    strokeWidth={2.4}
                  />
                );
              })}
            </LineChart>
          ) : (
            <BarChart data={data} margin={{ top: 12, right: 10, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#eef2f8" vertical={false} />
              <XAxis dataKey="연도" tick={{ fontSize: 11, fill: "#8d98a9" }} tickLine={false} axisLine={{ stroke: "#e3e9f2" }} />
              <YAxis tickFormatter={만원} tick={{ fontSize: 11, fill: "#8d98a9" }} tickLine={false} axisLine={false} width={56} />
              <ReferenceLine y={0} stroke="#c04949" strokeDasharray="4 3" strokeWidth={1.4} />
              <Tooltip
                formatter={(v: number, name) => [formatKRW(v), name as string]}
                labelFormatter={(l) => `${l}년 · 누적 여유금액`}
                contentStyle={{ fontSize: 12, borderRadius: 9, border: "1px solid #e3e9f2" }}
              />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
              {시나리오들.map((k) => (
                <Bar key={k} dataKey={k} fill={scenarioColors[k]} radius={[3, 3, 0, 0]} />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className={u.chartLegend}>
        {시나리오들.map((k) => {
          const s = cf.시나리오[k];
          return (
            <span key={k}>
              <i style={{ background: scenarioColors[k] }} />
              {k} 최저 {s.최저연도}년 · {formatMan(s.최저월여유)}
            </span>
          );
        })}
      </div>
    </>
  );
}
