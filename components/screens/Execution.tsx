"use client";

import { 실행항목만들기 } from "../../lib/allocation/link";
import { 해당확인항목 } from "../../lib/data/checklist";
import { 적자연도 } from "../../lib/calc/retirement";
import { formatKRW, formatMan } from "../../lib/format";
import { 판정라벨 } from "../../lib/household/feasibility";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";
import Disclaimer from "../ui/Disclaimer";

/** 5단계 — 설계안 실행 */
export default function Execution() {
  const { input, housing, cashflow, selected, result, client, updateClient, 배분, plan } = usePlan();
  // 「배분안 적용」을 누른 뒤에만 실행 항목이 생긴다 — 추천값을 확정한 계획처럼 보여주지 않는다.
  const 배분실행 = 실행항목만들기(배분.적용);
  const done = client.checklist;
  const toggle = (id: string) => updateClient(c => ({ ...c, checklist: { ...c.checklist, [id]: !c.checklist[id] } }));

  const 조달 = housing[selected];
  const 적자 = 적자연도(input, selected);
  const 증여기한 = `${input.시작연도 - 2}년 ~ ${input.시작연도 + 2}년`;

  const 타임라인: { 시점: string; 제목: string; 설명: string; id: string }[] = [
    {
      id: "T1",
      시점: "상담 시작 시",
      제목: "고객 확인 12항목 정리",
      설명: `거주 형태·회사 규모·퇴직연금 유형 등 ${해당확인항목(input.가구인원).length}가지를 확인하면 설계값이 확정됩니다.`,
    },
    ...(input.결혼비용 > 0 || input.양가증여 > 0
      ? [{
      id: "T2",
      시점: `${input.시작연도}년`,
      제목: "결혼 · 혼인신고",
      설명: `혼인신고 전후 2년(${증여기한}) 안에 양가 증여 ${formatKRW(input.양가증여)}을 받아야 혼인공제가 적용됩니다.`,
    }]
      : []),
    {
      id: "T3",
      시점: `${input.시작연도}년`,
      제목: `${selected} 계약과 대출 실행`,
      설명: `보증금 ${formatKRW(조달.필요액)} · 주 대출 ${formatKRW(조달.주대출실행액)}${
        조달.신용대출 > 0 ? ` · 신용대출 ${formatKRW(조달.신용대출)}` : ""
      }. 첫해 월 부담 ${formatMan(조달.월주거비합계)}. 대출 실행액은 규정 한도 가정이라 승인 가능 여부가 아닙니다.`,
    },
    ...(input.자녀수 > 0
      ? [{
      id: "T4",
      시점: `${input.첫째출생연도}`,
      제목: "첫째 출산",
      설명: `육아휴직 7개월, 다음 해 5개월. 부모급여·아동수당이 들어옵니다.`,
    }]
      : []),
    {
      id: "T5",
      시점: 적자.length ? 적자.join(" · ") : input.자녀수 > 1 ? `${input.둘째출생연도}` : `${input.시작연도}년`,
      제목: 적자.length ? "적자 연도 대비" : input.자녀수 > 1 ? "둘째 출산" : "현금흐름 점검",
      설명: 적자.length
        ? `${selected} 기준 ${적자.join("·")}년이 적자입니다. 비상자금 ${formatKRW(input.비상자금)}과 저축으로 메울 계획을 미리 세웁니다.`
        : input.자녀수 > 1
          ? "소득·양육비 변화를 점검합니다."
          : "소득과 지출이 바뀌면 여유자금을 다시 봅니다.",
    },
    {
      id: "T6",
      시점: `${(적자.at(-1) ?? (input.자녀수 > 1 ? input.둘째출생연도 : input.시작연도)) + 1}`,
      제목: "연금저축 · IRP 납입 개시",
      설명: "적자 연도를 지나 현금흐름이 회복된 뒤 세액공제 한도 안에서 시작합니다.",
    },
    {
      id: "T7",
      시점: "2년마다",
      제목: "임대차 갱신 대비",
      설명: `보증금·월세가 5%씩 오릅니다. 증액분은 그해 현금으로 납입하는 것으로 계산했습니다.`,
    },
  ];

  const 완료수 = 타임라인.filter((t) => done[t.id]).length;

  return (
    <>
      <section className={s.panel}>
        <Heading tag="YOUR ACTION PLAN" title={`${selected} 설계안을 일상으로 옮기는 순서`}>
          <span className={s.badge}>
            {완료수} / {타임라인.length} 완료
          </span>
        </Heading>
        <div className={s.tasks}>
          {타임라인.map((t, i) => (
            <div key={t.id} style={{ opacity: done[t.id] ? 0.55 : 1 }}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <div>
                <small className={s.eyebrow}>{t.시점}</small>
                <h3 style={{ textDecoration: done[t.id] ? "line-through" : undefined }}>{t.제목}</h3>
                <p>{t.설명}</p>
              </div>
              <button type="button" className={done[t.id] ? s.primary : s.button} onClick={() => toggle(t.id)}>
                {done[t.id] ? "완료됨" : "완료 표시"}
              </button>
            </div>
          ))}
        </div>
        {배분실행.length > 0 && (
          <>
            <h3>확정한 자산배분 — 매달 할 일</h3>
            <div className={s.tasks}>
              {배분실행.map((t, i) => (
                <div key={t.id} style={{ opacity: done[t.id] ? 0.55 : 1 }}>
                  <span>{String(타임라인.length + i + 1).padStart(2, "0")}</span>
                  <div>
                    <small className={s.eyebrow}>매달 · {formatKRW(t.월금액)}</small>
                    <h3 style={{ textDecoration: done[t.id] ? "line-through" : undefined }}>{t.제목}</h3>
                    <p>{t.설명}</p>
                  </div>
                  <button type="button" className={done[t.id] ? s.primary : s.button} onClick={() => toggle(t.id)}>
                    {done[t.id] ? "완료됨" : "완료 표시"}
                  </button>
                </div>
              ))}
            </div>
            <p className={s.note}>
              6단계 자산배분 화면에서 적용한 금액입니다 (적용 시각{" "}
              {new Date(배분.적용!.적용시각).toLocaleString("ko-KR")}). 배분을 다시 적용하면 이 금액도 바뀝니다.
              {배분.적용?.기준희망매매가 !== undefined && 배분.적용.기준희망매매가 !== input.희망매매가 && (
                <> 이 적용은 주택 가격 {formatKRW(배분.적용.기준희망매매가)} 기준입니다. 지금 설계 가격은 {formatKRW(input.희망매매가)}이라, 다시 적용하기 전까지는 이전 조건입니다.</>
              )}
            </p>
          </>
        )}
        {배분실행.length === 0 && (
          <p className={s.note}>
            자산배분 화면에서 「배분안 적용」을 누르면 목표별 매달 금액이 실행 항목으로 들어옵니다.
          </p>
        )}
        <p className={s.note}>
          완료 표시는 이 브라우저에만 저장됩니다
          <InfoTip label="체크 상태는 이 브라우저에 저장됩니다. 저장이 막혀 있으면 체크 표시만 남지 않고 화면은 그대로 쓸 수 있어요." />
        </p>
      </section>

      <div className={s.grid}>
        <section className={s.panel}>
          <Heading tag="FUNDING PLAN" title="조달 실행 요약" />
          {(
            [
              ["설계안", selected],
              ["보증금 / 가격", formatKRW(조달.필요액)],
              ["자기자금 투입", formatKRW(조달.자기자금투입)],
              ["주 대출 실행액", formatKRW(조달.주대출실행액)],
              ["신용대출", formatKRW(조달.신용대출)],
              ["첫해 월 부담", formatMan(조달.월주거비합계)],
              ["현재 주거안 유지", 판정라벨[plan.feasibility.선택판정.종합]],
              ["전체 재무목표", plan.allocation.보기.달성설명],
              ["조달 시나리오 판정", 조달.판정],
            ] as [string, string][]
          ).map(([k, v]) => (
            <div className={s.detail} key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </section>

        <section className={s.panel}>
          <Heading tag="CASH BUFFER" title="적자 연도 대비" />
          {적자.length === 0 ? (
            <div className={s.appointment}>
              <span>적자 연도가 없습니다</span>
              <h3>
                {selected} 설계안은
                <br />
                10년 내내 흑자입니다.
              </h3>
              <p>비상자금을 유지하면서 저축 계획을 세우면 됩니다.</p>
            </div>
          ) : (
            <>
              {적자.map((y) => {
                const r = cashflow.시나리오[selected].연도별.find((x) => x.연도 === y);
                return (
                  <div className={s.detail} key={y}>
                    <span>{y}년 부족액</span>
                    <b className={u.neg}>{formatKRW(r?.연여유 ?? 0)}</b>
                  </div>
                );
              })}
              <div className={s.total}>
                <span>보유 비상자금</span>
                <b>{formatKRW(input.비상자금)}</b>
              </div>
              <p className={s.note}>
                부족분은 그간 쌓은 누적 여유로 메웁니다. {적자.at(-1)}년 말 누적 여유는{" "}
                {formatKRW(cashflow.시나리오[selected].연도별.find((x) => x.연도 === 적자.at(-1))?.누적여유 ?? 0)}
                입니다.
              </p>
            </>
          )}
        </section>
      </div>

      <Disclaimer />
    </>
  );
}
