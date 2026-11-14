"use client";
import { useState } from "react";

import { 상담범위 } from "../../lib/data/checklist";
import { ruleBasedAdvisor, type AdvisorContext } from "../../lib/advisor";
import { faq답들, 숨긴faq, 제외질문 } from "../../lib/household/faq";
import { 지표표시 } from "../../lib/household/plan-result";
import RichText from "../ui/RichText";
import AdvisorAsk from "./AdvisorAsk";
import { formatKRW } from "../../lib/format";
import { 프로필만들기, 한줄소개 } from "../../lib/household/profile";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Icon from "../ui/Icon";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";
import { SourceList } from "../ui/Disclaimer";

/** 1단계 — 고객과의 관계 정립 */
export default function Chat() {
  const { input, equity, client, selected, readOnly, plan } = usePlan();
  // A3: 프로필을 저장된 가구·나이·직업·목표에서 조립한다.
  // 솔로 고객에게 배우자·결혼예정·교사 문구가 나오지 않는다.
  const 프로필 = 프로필만들기(client.household, client.goals);
  // 고객의 목표와 고른 주거안까지 넘긴다 — 답변이 고객별로 갈린다.
  const ctx: AdvisorContext = { input, goals: client.goals, selected };
  // A4·11쪽: 추천 FAQ 는 **계산 결과로 검증할 수 있는 6개 질문만** 둔다.
  // 답은 전부 PlanResult 의 지표에서 꺼낸다 — FAQ 가 자체 재계산하지 않는다.
  const 질문들 = faq답들(plan);
  const 숨긴질문 = [...숨긴faq(plan), ...제외질문];
  const [열린질문, set열린질문] = useState<string>("");
  // 고객이 바뀌면 열려 있던 질문이 목록에서 사라질 수 있다.
  const 현재질문: string = 질문들.some((q) => q.id === 열린질문) ? 열린질문 : (질문들[0]?.id ?? "");
  const 답 = 질문들.find((q) => q.id === 현재질문);
  const 인용출처 = Array.from(new Set(질문들.flatMap((q) => q.출처)));
  void ctx;
  void ruleBasedAdvisor;

  return (
    <>
      <div className={s.grid}>
        <section className={s.panel}>
          <Heading tag="CLIENT PROFILE" title="고객 개요">
            <span className={s.badge}>{client.id}</span>
          </Heading>
          <div className={s.profileIcon}>
            <Icon kind={7} size={29} />
          </div>
          <h3>{client.name}</h3>
          <p className={s.muted}>{한줄소개(client.household)}</p>
          {[
            ...프로필.항목.map(a => [a.라벨, a.값] as [string, string]),
            ["상담 목표", client.notes || "상담에서 확인 예정"],
            ["주거 투입 가능 자기자금", formatKRW(equity.합계)],
            ["최근 상담일", client.lastConsultedAt ? new Date(client.lastConsultedAt).toLocaleDateString("ko-KR") : "기록 없음"],
          ].map(([k, v]) => (
            <div className={s.detail} key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          {plan.입력필요.length > 0 && (
            <p className={s.note} style={{ marginTop: 14 }}>
              <b>입력 필요</b> — {plan.입력필요.slice(0, 4).map(v => v.항목).join(" · ")}
              {plan.입력필요.length > 4 ? ` 외 ${plan.입력필요.length - 4}건` : ""}. 「고객 정보 수정」에서 채우면 계산에
              반영됩니다.
            </p>
          )}
        </section>

        <section className={s.panel}>
          <Heading tag="SCOPE" title="상담 범위와 원칙" />
          <div className={s.checks}>
            {상담범위.범위.map((v) => (
              <div key={v}>
                <i />
                <span>{v}</span>
                <small>상담 범위</small>
              </div>
            ))}
          </div>
          <p className={s.note} style={{ marginTop: 14 }}>
            <b>범위 밖</b> — {상담범위.범위밖.join(" · ")}
          </p>
          <div className={s.soft}>
            개인정보 원칙
            <br />
            <b>{상담범위.개인정보}</b>
          </div>
        </section>
      </div>

      <section className={s.panel}>
        <Heading tag="AI CONSULTATION" title="계산 결과로 답할 수 있는 질문">
          <span className={s.badge}>계산 결과 기반 · {질문들.length}문항</span>
        </Heading>
        <p className={s.note} style={{ marginBottom: 16 }}>
          답변 수치는 모두 이 고객의 계산 결과(`{plan.inputVersion}`)에서 가져옵니다. 화면·리포트와 같은 값입니다. 이 목록은
          실제 AI 모델을 호출하지 않습니다.
        </p>

        <div className={s.chips} style={{ marginBottom: 18 }}>
          {질문들.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => set열린질문(q.id)}
              className={q.id === 현재질문 ? u.on : ""}
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: "8px 13px",
                borderRadius: 8,
                border: "1px solid #e3e9f2",
                background: q.id === 현재질문 ? "#edf3ff" : "#fff",
                color: q.id === 현재질문 ? "#285bd3" : "#606e81",
              }}
            >
              {q.질문}
              {q.상태 === "입력필요" && <span className={s.badge} style={{ marginLeft: 6 }}>입력 필요</span>}
            </button>
          ))}
          {숨긴질문.length > 0 && (
            <ul className={u.hiddenQuestions}>
              {숨긴질문.map((q) => (
                <li key={q.질문}>
                  <b>{q.질문}</b>
                  <span>{q.이유}</span>
                </li>
              ))}
            </ul>
          )}
          {/* 자유 질문은 로그인 사용자만 — /demo(읽기 전용)에서는 숨긴다 */}
          {!readOnly && <AdvisorAsk />}
        </div>

        {답 && (
          <>
            <div className={s.userMessage}>{답.질문}</div>
            <div className={s.aiMessage}>
              <span className={s.aiLabel}>
                <Icon kind={6} /> 라이프플랜 AI
              </span>
              {/* 마크다운 강조(`**`)를 별표로 내보내지 않는다 */}
              {답.본문.map((p, i) => (
                <p key={i}>
                  <RichText>{p}</RichText>
                </p>
              ))}
              {답.누락.length > 0 && (
                <p className={s.note}>
                  <b>입력이 필요한 항목</b> — {답.누락.map((n) => n.항목).join(" · ")}.{" "}
                  {!readOnly && <a href={`/clients/${client.id}/edit#${답.누락[0]!.구역}`}>입력 화면으로 이동 ↗</a>}
                </p>
              )}
              {/* 사실 표 — 금액은 공통 만원 formatter 를 쓴다 */}
              <div className={s.chips}>
                {답.인용.map((m) => (
                  <span key={`${m.metricId}-${m.memberId ?? ""}`}>
                    {m.라벨} <b>{지표표시(m)}</b>
                  </span>
                ))}
              </div>
              {답.계산근거.length > 0 && (
                <p className={s.note} style={{ marginTop: 12 }}>
                  계산 근거 — {답.계산근거.join(" · ")}
                </p>
              )}
              {답.출처.length > 0 && (
                <p className={s.note} style={{ marginTop: 8 }}>
                  인용 출처 {답.출처.map((id) => `[${id}]`).join(" ")}
                  <InfoTip label="이 답이 실제로 쓴 값의 출처입니다. 아래 출처 목록에서 전체 주소를 확인할 수 있습니다." sources={답.출처} />
                </p>
              )}
            </div>
          </>
        )}
      </section>

      <section className={s.panel}>
        <Heading tag="NEXT" title="다음 단계로" />
        <p className={s.note}>
          상담 범위를 맞췄으니 2단계에서 소득·자산·생활비 자료를 정리합니다. 현재 부부 금융자산은{" "}
          <b>{formatKRW(equity.현재금융자산)}</b>이고, 항목별 내역과 아직 확인이 필요한 12가지는 2단계 화면에
          있습니다.
        </p>
      </section>

      <section className={s.panel}>
        <Heading tag="SOURCES" title="이 화면이 인용한 출처" />
        <SourceList ids={인용출처} />
      </section>
    </>
  );
}
