"use client";

/**
 * 연봉 조정 (로드맵 A5).
 *
 * 솔로는 본인 기준, 부부는 합산이 기본이고 각자 상세 조정도 제공한다.
 * 배분 규칙을 화면에 적고, 0 소득 배우자에게 급여를 임의로 만들지 않는다.
 * 세전액이 없으면 슬라이더를 만들지 않고 입력 안내만 보여 준다.
 */

import { useId, useState } from "react";

import { formatKRW } from "../../lib/format";
import { 만원라벨 } from "../../lib/money";
import {
  가구에반영,
  개별조정,
  소득조정읽기,
  세후직접수정,
  합산배분,
  type 소득칸,
} from "../../lib/household/income-adjust";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";

export default function IncomeAdjust() {
  const { client, updateClient, readOnly } = usePlan();
  const id = useId();
  const [열림, set열림] = useState(false);
  const [안내, set안내] = useState<string | null>(null);

  const 상태 = 소득조정읽기(client.household);

  function 적용(칸: 소득칸[], 설명: string, 주의: string[]) {
    updateClient(c => ({ ...c, household: 가구에반영(c.household, 칸) }));
    set안내([설명, ...주의].join(" "));
  }

  if (상태.상태 !== "가능") {
    return (
      <section className={s.panel}>
        <Heading tag="INCOME" title="연봉 조정" />
        <p className={s.note}>{상태.사유}</p>
        <div className={s.checks} style={{ marginTop: 14 }}>
          {상태.칸.map(c => (
            <div key={c.memberId}>
              <i />
              <span>{c.표시명}</span>
              <small>{c.세전 === null ? "세전 미입력" : 만원라벨(c.세전, "연")}</small>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const 부부 = 상태.모드 === "합산";
  const 최대 = Math.max(200_000_000, 상태.합산세전 * 2);
  const 출처글: Record<소득칸["출처"], string> = {
    직접입력: "직접입력",
    추정: "추정",
    미입력: "실제 미입력",
    영: "0원",
  };

  return (
    <section className={s.panel}>
      <Heading tag="INCOME" title={부부 ? "연봉 조정 — 부부 합산" : "연봉 조정"}>
        {!readOnly && 부부 && (
          <button type="button" className={s.badge} onClick={() => set열림(v => !v)}>
            {열림 ? "각자 상세 닫기" : "각자 상세 조정"}
          </button>
        )}
      </Heading>

      <p className={s.note} style={{ marginBottom: 14 }}>
        {상태.슬라이더안내
          ? 상태.슬라이더안내
          : 부부
            ? "합산 세전 연봉을 움직이면 기존 각자 세전 비율로 변경분을 배분합니다. 한 명이 0원이면 0원을 유지합니다. 화면에 보인 합산은 두 사람 연봉의 합입니다."
            : "본인 세전 연봉을 기준으로 조정합니다."}
        <InfoTip label={client.household.members.some(m => m.교원상세) ? "세전 금액은 연봉·대출 한도·DSR 계산에 쓰고, 현금흐름은 실수령액으로 계산합니다. 교사 호봉 소득은 추정입니다." : "세전 금액은 연봉·대출 한도·DSR 계산에 쓰고, 현금흐름은 실수령액으로 계산합니다."} />
      </p>

      <div className={u.slider}>
        <div>
          <label htmlFor={id}>{부부 ? "합산 세전 연봉" : "세전 연봉"}</label>
          <b>{formatKRW(상태.합산세전)}</b>
        </div>
        <input
          id={id}
          type="range"
          min={0}
          max={최대}
          step={1_000_000}
          value={상태.합산세전}
          disabled={readOnly || !상태.합산슬라이더}
          onChange={e => {
            const r = 합산배분(상태.칸, Number(e.target.value));
            적용(r.칸, r.설명, r.주의);
          }}
        />
      </div>

      <div className={s.three} style={{ marginTop: 16 }}>
        {상태.칸.map(c => (
          <div key={c.memberId}>
            <span className={s.eyebrow}>{c.표시명}</span>
            <h3>{c.출처 === "미입력" ? "실제 미입력" : c.출처 === "영" ? "0원" : 만원라벨(c.세전, "연")}</h3>
            <p>
              실수령 {c.세후 === null ? "실제 미입력" : c.출처 === "영" ? "0원" : 만원라벨(c.세후, "연")}
              <span className={s.badge} style={{ marginLeft: 6 }}>{출처글[c.출처]}</span>
              {c.비례추정 && <span className={s.badge} style={{ marginLeft: 6 }}>비례 추정</span>}
            </p>
            {c.근거 && <p className={s.note}>{c.근거}</p>}
          </div>
        ))}
      </div>

      {열림 && !readOnly && (
        <div style={{ marginTop: 18, display: "grid", gap: 16 }}>
          {상태.칸.map(c => c.저장 === false ? (
            <p key={c.memberId} className={s.note}>
              {c.표시명}은 {출처글[c.출처]}입니다. {c.근거} 이 화면의 연봉 슬라이더로는 바꾸지 않습니다.
            </p>
          ) : (
            <div key={c.memberId} className={u.slider}>
              <div>
                <label>{c.표시명} 세전</label>
                <b>{c.세전 === null ? "미입력" : formatKRW(c.세전)}</b>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(200_000_000, (c.세전 ?? 0) * 2)}
                step={1_000_000}
                value={c.세전 ?? 0}
                onChange={e => {
                  const r = 개별조정(상태.칸, c.memberId, Number(e.target.value));
                  적용(r.칸, r.설명, r.주의);
                }}
              />
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 11, marginTop: 8 }}>
                실제 실수령 (만원·연)
                <input
                  type="text"
                  inputMode="decimal"
                  defaultValue={c.세후 === null ? "" : String(c.세후 / 10_000)}
                  placeholder="미입력"
                  style={{ width: 110, padding: "7px 9px", border: "1px solid #dce4ef", borderRadius: 6 }}
                  onBlur={e => {
                    const 글 = e.target.value.trim().replace(/,/g, "");
                    if (글 === "") {
                      const r = 세후직접수정(상태.칸, c.memberId, null);
                      적용(r.칸, r.설명, r.주의);
                      return;
                    }
                    const v = Number(글);
                    if (!Number.isFinite(v) || v < 0) return;
                    const r = 세후직접수정(상태.칸, c.memberId, Math.round(v * 10_000));
                    적용(r.칸, r.설명, r.주의);
                  }}
                />
              </label>
            </div>
          ))}
        </div>
      )}

      {안내 && (
        <p className={s.note} role="status" style={{ marginTop: 14 }}>
          {안내}
        </p>
      )}
    </section>
  );
}
