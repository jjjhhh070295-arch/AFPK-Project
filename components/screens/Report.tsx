"use client";
import { persona } from "../../lib/data/persona";
import { 변경트리거, 점검주기 } from "../../lib/data/checklist";
import { goalLabel, goalTargetLabel, priorityLabel, selectedGoals, 반영전 } from "../../lib/goals";
import { 연금세액공제한도, 적자연도 } from "../../lib/calc/retirement";
import { formatEok, formatKRW, formatMan, formatPct } from "../../lib/format";
import { 리포트배분만들기 } from "../../lib/allocation/link";
import { 한줄소개 } from "../../lib/household/profile";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Icon from "../ui/Icon";
import { 판정라벨 } from "../../lib/household/feasibility";
import Heading from "../ui/Heading";
import Disclaimer, { SourceList } from "../ui/Disclaimer";
import { sources } from "../../lib/data/sources";
import RichText from "../ui/RichText";
import { StatusBadge } from "../ui/Badges";

/** 6단계 — 설계안 점검 */
export default function Report() {
  const { 배분, input, equity, housing, cashflow, selected, 투자수익률, 노후충격, 생활비방식, 생활수준, 보수적연금, 퇴직급여반영, 퇴직연금설정, 연금override, result, client, plan } = usePlan();
  const 조달 = housing[selected];
  const sc = cashflow.시나리오[selected];
  const { 선택노후, 결론 } = result;
  const 선택목표 = selectedGoals(client.goals);
  const 적자 = 적자연도(input, selected);
  const 납입시작 = (적자.at(-1) ?? input.시작연도 - 1) + 1;
  const 배분리포트 = 리포트배분만들기(배분);
  const 트리거 = 변경트리거.filter(t => input.자녀수 > 0 || !/출산|육아|자녀/.test(t));
  const 솔로 = input.가구인원 < 2;
  const 국민미확인 = client.household.members.some(m =>
    m.pensions.some(p => p.kind === "국민연금" && p.확인방법 === "미확인" && p.월수령액 === null),
  );
  const 교원배우자 = input.아내소득모드 === "교원상세";

  const 절 = [
    {
      n: "01",
      t: "고객 상황과 목표",
      d: 솔로
        ? `${client.name}(${client.id}). ${한줄소개(client.household)}. 희망 주택 가격 ${formatEok(input.희망매매가)}을 바탕으로 주거 대안을 비교했습니다.`
        : `${client.name}(${client.id}). ${input.결혼까지개월}개월 뒤 결혼을 앞둔 맞벌이 커플입니다. 남편 ${input.남편나이}세 사기업 사무직, 아내 ${input.아내나이}세 교사 ${input.아내호봉2026}호봉. 결혼 비용 ${formatKRW(input.결혼비용)}과 희망 주택 가격 ${formatEok(input.희망매매가)}을 바탕으로 주거 대안을 비교했습니다.`,
    },
    {
      n: "02",
      t: "현재 재무 현황과 진단",
      d: 솔로
        ? `금융자산 ${formatKRW(equity.현재금융자산)}, 등록 부채 ${formatKRW(plan.순자산.부채)}, 월 상환 ${formatKRW(plan.순자산.월부채상환)}. 비상자금을 뺀 주거 투입 가능 자기자금은 ${formatKRW(equity.합계)}입니다. 희망 주택 ${formatEok(input.희망매매가)}의 매수안은 현재 조달 기준 미해결 부족분 ${formatKRW(housing.매수.미해결부족분)}입니다. 이 부족분은 대출 승인을 뜻하지 않습니다. 향후 매수 가능성은 연도별 현금흐름을 함께 확인해야 합니다.`
        : `금융자산 ${formatKRW(equity.현재금융자산)}, 현재 부채는 0으로 가정(별도 확인 필요). 결혼 비용과 비상자금을 반영한 주거 투입 가능 자기자금은 ${formatKRW(equity.합계)}입니다. 희망 주택 ${formatEok(input.희망매매가)}의 매수안은 현재 조달 기준 미해결 부족분 ${formatKRW(housing.매수.미해결부족분)}입니다. 향후 매수 가능성은 연도별 현금흐름을 함께 확인해야 합니다.`,
    },
    {
      n: "03",
      t: "선택한 주거 계획",
      d: `${selected}안을 설계안으로 선택했습니다. 보증금 ${formatKRW(조달.필요액)}, 주 대출 ${formatKRW(조달.주대출실행액)}${조달.신용대출 > 0 ? `, 신용대출 ${formatKRW(조달.신용대출)}` : ""}. ${솔로 ? "첫해" : "결혼 첫해"} 월 주거비·상환 ${formatMan(조달.월주거비합계)}으로 세후 월소득의 ${formatPct(조달.세후월소득대비)}입니다. 10년 중 최저 월 여유는 ${sc.최저연도}년 ${formatMan(sc.최저월여유)}, 10년 끝 누적 여유는 ${formatKRW(sc.최종누적여유)}입니다. 통합 실행가능성 판정은 「${판정라벨[plan.feasibility.선택판정.종합]}」입니다 — ${plan.feasibility.선택판정.이유.join(" ")}${plan.feasibility.재검토필요 ? " 이 안은 실행안으로 확정할 수 없어 재검토가 필요합니다." : ""}`,
    },
    {
      n: "04",
      t: "실행 계획",
      d: `상담 초기에 고객 확인 항목을 정리하고, ${솔로 ? `${selected} 계약은 규정 한도 가정으로만 봅니다. 대출 승인 가능 여부는 단정하지 않습니다.` : `${input.시작연도}년 결혼·혼인신고 시 양가 증여 ${formatKRW(input.양가증여)}을 혼인공제 기한 안에 수령합니다. 같은 시점에 ${selected} 계약과 대출을 실행하고, ${input.첫째출생연도}년 첫째 출산 이후 대환 가능성을 점검합니다.`} 연금저축·IRP 납입은 ${적자.length ? `적자 연도(${적자.join("·")}년)를 피해` : "현금흐름을 점검하며"} ${납입시작}년부터 시작하고, 세액공제 한도는 1인당 연금저축 ${formatKRW(연금세액공제한도.연금저축_1인)}·IRP 합산 ${formatKRW(연금세액공제한도.합산_1인)}${솔로 ? "입니다." : "이라 부부가 각자 명의로 나눠 넣습니다."}`,
    },
    {
      n: "05",
      t: "선택한 노후설계와 결과",
      d: `명목 투자수익률 ${formatPct(투자수익률, 1)}, 생활비 ${생활비방식 === "직전70" ? "은퇴 직전 생활비의 70%" : `패널 ${생활수준} 수준`}, 은퇴 직전 −20% 충격 ${노후충격 ? "적용" : "미적용"}${교원배우자 ? `, 보수적 교원 연금 ${보수적연금 ? "적용" : "미적용"}` : ""}으로 계산했습니다. 퇴직급여 ${퇴직급여반영 ? "포함" : "제외"}, ${솔로 ? "본인" : "남편"} 퇴직연금은 ${퇴직연금설정.유형 ?? "DC"}${퇴직연금설정.유형 !== "DB" ? ` (적립률 ${formatPct(퇴직연금설정.적립률 ?? 1/12, 2)}, 수익률 ${formatPct(퇴직연금설정.수익률 ?? .03, 1)})` : ""} 가정입니다. 은퇴시점 자산은 명목 ${formatKRW(선택노후.은퇴시점자산)}, 2026년 가치로 ${formatKRW(선택노후.은퇴시점자산실질)}입니다. 국민연금은 ${국민미확인 ? "예상 수령액을 확인하지 않아 입력 필요·조건부입니다. 산식 월액은 확정 수령액이 아닙니다." : `월 ${formatKRW(선택노후.국민연금월액)} (${연금override.국민 !== null ? "직접 입력" : "추정"})`}${교원배우자 ? `, 공무원연금 월 ${formatKRW(선택노후.공무원연금월액)} (${연금override.공무원 !== null ? "직접 입력" : "추정"})` : ""}를 적용했습니다. ${결론.한줄요약} ${결론.권고} 노후 계산은 주거안의 대환 전 현금흐름을 기준으로 하며 대환 절감액을 노후 투자자산에 추가하지 않습니다.`,
    },
    {
      n: "06",
      t: "점검 주기와 변경 트리거",
      d: `${점검주기}. 아래 사건이 생기면 설계를 다시 봅니다 — ${트리거.join(", ")}.`,
    },
    {
      n: "07",
      t: "계산 가정과 참고자료",
      d: `고객이 입력한 재무정보와 선택한 가정을 기존 현금흐름 계산 모델에 반영했습니다. 예시 고객의 기본값은 원본 엑셀과 대조했으며, 고객별 변경값은 별도 가정입니다. 세법은 2026년 기준을 10년 고정하고 카드·월세·자녀 세액공제는 반영하지 않았습니다(보수적). 투자수익은 10년 현금흐름에 넣지 않았습니다. 기준일 ${persona.기준일}.`,
    },
  ];

  return (
    <>
      <div className={s.actions}>
        <span>선택한 설계안({selected}) 기준으로 정리한 리포트입니다.</span>
        <button type="button" className={s.primary} onClick={() => window.print()}>
          인쇄 · PDF로 저장 <Icon kind={5} size={16} />
        </button>
      </div>

      <article className={s.report}>
        <header>
          <span className={s.eyebrow}>LIFEPLAN AI · FINANCIAL PLAN</span>
          <span>{client.id}</span>
        </header>
        <h2>
          {솔로 ? (
            "생애주기 재무설계"
          ) : (
            <>
              우리의 새로운 시작을 위한
              <br />
              생애주기 재무설계
            </>
          )}
        </h2>
        <p>
          {client.name} · {new Date(client.updatedAt).toLocaleDateString("ko-KR")} 수정 · 설계안 {selected}
        </p>

        <div className={s.reportSummary}>
          <Icon kind={7} size={32} />
          <div>
            <b>{솔로 ? 한줄소개(client.household) : <>{input.남편나이}세 직장인 &amp; {input.아내나이}세 교사</>}</b>
            <p>{client.notes || "결혼 · 주거 · 자녀 · 노후 설계"}</p>
          </div>
        </div>

        {절.map((x) => (
          <section key={x.n}>
            <span>{x.n}</span>
            <div>
              <h3>{x.t}</h3>
              <p>{x.d}</p>
            </div>
          </section>
        ))}

        <footer>
          라이프플랜 AI <span>AFPK 영 플래너 챌린지 2026 · {client.name}</span>
        </footer>
      </article>

      <div className={s.grid}>
        <section className={s.panel}>
          <Heading tag="REVIEW CYCLE" title="점검 주기" />
          <p className={s.note} style={{ marginBottom: 14 }}>
            {점검주기}
          </p>
          <div className={s.checks}>
            {트리거.map((t) => (
              <div key={t}>
                <i />
                <span>{t}</span>
                <small>변경 트리거</small>
              </div>
            ))}
          </div>
        </section>

        <section className={s.panel}>
          <Heading tag="GOAL STATUS" title="재무목표 상태">
            <span className={s.badge}>{선택목표.length}건</span>
          </Heading>
          {선택목표.length === 0 ? (
            <p className={s.note}>선택한 재무목표가 없습니다.</p>
          ) : (
            선택목표.map((goal, i) => (
              <div key={goal.id} style={{ borderBottom: "1px solid #f0f3f8", paddingBottom: 10, marginBottom: 10 }}>
                <div className={s.detail}>
                  <span>
                    {i + 1}. {goalLabel(goal)}
                  </span>
                  {/* A6: 목표 상태 장식 라벨 제거. 계산 반영 여부는 아래 줄에 남는다. */}
                  <b>{goalTargetLabel(goal)}</b>
                </div>
                <div className={s.detail}>
                  <span style={{ fontSize: 11, color: "#6e7580" }}>
                    {goalTargetLabel(goal)} · 우선순위 {priorityLabel[goal.priority]}
                  </span>
                  <small style={{ fontSize: 10.5, color: "#97a3b4" }}>
                    {반영전(goal) ? "목표 등록됨 · 현금흐름 반영 전" : "현금흐름·노후 계산에 반영"}
                  </small>
                </div>
                <small style={{ display: "block", fontSize: 10, color: "#97a3b4", marginTop: 3 }}>
                  금액 출처: {goal.source.label}
                  {goal.source.referenceDate ? ` (${goal.source.referenceDate} 기준)` : ""}
                  {goal.source.checkedAt ? ` · 조회 ${new Date(goal.source.checkedAt).toLocaleString("ko-KR")}` : ""}
                </small>
              </div>
            ))
          )}
          {client.household.marriage ? (
            <p className={s.note}>
              신혼집 목표는 4단계에서 {selected}안을 고르면서 금액이 확정됩니다 — 보증금{" "}
              {formatKRW(조달.필요액)}. 「현금흐름 반영 전」 목표는 금액만 기록하고 계산에는 넣지 않았습니다.
            </p>
          ) : (
            <p className={s.note}>
              선택한 주거안의 보증금은 {formatKRW(조달.필요액)}입니다. 규정 기반 조달 시나리오의 가정이며, 대출 승인이나 목표 달성을 뜻하지 않습니다.
              「현금흐름 반영 전」 목표는 금액만 기록하고 계산에는 넣지 않았습니다.
            </p>
          )}
        </section>
      </div>

      <section className={s.panel}>
        <Heading tag="KEY NUMBERS" title="한눈에 보는 숫자" />
        <div className={u.scrollTable}>
          <table>
            <thead>
              <tr>
                <th>지표</th>
                <th>전세</th>
                <th>반전세</th>
                <th>월세</th>
                <th>매수</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["주 대출 실행액", (k: "전세" | "반전세" | "월세" | "매수") => formatKRW(housing[k].주대출실행액)],
                  ["신용대출", (k) => formatKRW(housing[k].신용대출)],
                  ["미해결 부족분", (k) => formatKRW(housing[k].미해결부족분)],
                  ["첫해 월 주거비", (k) => formatMan(housing[k].월주거비합계)],
                  [
                    "첫해 월 여유",
                    (k) => (k === "매수" ? "—" : formatMan(cashflow.시나리오[k].첫해월여유)),
                  ],
                  [
                    "10년 최저 월 여유",
                    (k) => (k === "매수" ? "—" : formatMan(cashflow.시나리오[k].최저월여유)),
                  ],
                  [
                    "10년 누적 여유",
                    (k) => (k === "매수" ? "—" : formatKRW(cashflow.시나리오[k].최종누적여유)),
                  ],
                  ["조달 시나리오 판정", (k) => housing[k].판정],
                ] as [string, (k: "전세" | "반전세" | "월세" | "매수") => string][]
              ).map(([라벨, get]) => (
                <tr key={라벨}>
                  <td>{라벨}</td>
                  {(["전세", "반전세", "월세", "매수"] as const).map((k) => (
                    <td key={k} style={{ fontWeight: k === selected ? 700 : undefined }}>
                      {get(k)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={s.panel}>
        <Heading
          tag="ALLOCATION"
          title={
            배분.달성 === "모두달성"
              ? (배분리포트.적용됨 ? "자산배분 — 최종 조정안" : "자산배분 — 목표를 채우는 배정")
              : "자산배분 — 현재 조건의 배정 (전체 목표 달성 아님)"
          }
        >
          <span className={s.muted}>
            {배분리포트.적용됨 && 배분리포트.적용시각
              ? `${new Date(배분리포트.적용시각).toLocaleString("ko-KR")} 적용`
              : "적용 전이라 노후·현금흐름 결과에는 반영되지 않았습니다"}
          </span>
        </Heading>
        <p className={s.muted}>
          {배분.달성설명} 내 집 마련 자금은 일반 투자금과 따로 운용하고, 목표시점 원금
          {배분.주택운용.원금준비금 === null ? "은 목표일이 있어야 계산합니다." : ` ${formatKRW(배분.주택운용.원금준비금)}을 인출하는 것으로 봅니다. 이 금액을 노후자산에 다시 넣지 않습니다.`}
        </p>
        <div className={s.table}>
          <table>
            <thead>
              <tr>
                <th>목표</th>
                <th>추천 월 금액</th>
                <th>최종 조정안</th>
                <th>월 적립 부족액</th>
              </tr>
            </thead>
            <tbody>
              {배분리포트.항목.map((it) => (
                <tr key={it.키}>
                  <td>{it.이름}</td>
                  <td>{formatKRW(it.추천)}</td>
                  <td style={{ fontWeight: it.최종 !== it.추천 ? 700 : undefined }}>{formatKRW(it.최종)}</td>
                  <td>{it.부족 > 0 ? formatKRW(it.부족) : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>합계 / 월 배분 가능액</td>
                <td>{formatKRW(배분리포트.합계.추천)}</td>
                <td>{formatKRW(배분리포트.합계.최종)}</td>
                <td>가능액 {formatKRW(배분리포트.합계.가능액)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <h3>일반 투자금</h3>
        <p className={s.muted}>
          {formatKRW(배분리포트.일반투자.금액)} 가운데 안전자산{" "}
          {Math.round(배분리포트.일반투자.안전비중 * 100)}% ({formatKRW(배분리포트.일반투자.안전금액)}) ·
          투자자산 {formatKRW(배분리포트.일반투자.투자금액)}. 나이 기준{" "}
          {솔로 ? 배분리포트.일반투자.나이기준.replace(/^남편/, "본인") : 배분리포트.일반투자.나이기준}.
        </p>

        {배분리포트.포트폴리오.length > 0 && (
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th>자산군</th>
                  <th>비중</th>
                  <th>월 금액</th>
                  <th>원금보장</th>
                </tr>
              </thead>
              <tbody>
                {배분리포트.포트폴리오.map((x) => (
                  <tr key={x.자산군}>
                    <td>{x.자산군}</td>
                    <td>{x.비중}%</td>
                    <td>{formatKRW(x.금액)}</td>
                    <td>{x.원금보장 ? "예 (예금자보호 한도 내)" : "아니오"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={s.muted}>
          포트폴리오 기대수익률 {배분리포트.지표.기대수익률}% (명목 · 가정) · 변동성{" "}
          {배분리포트.지표.변동성}% · 1년 손실 가능 범위 약 {Math.abs(배분리포트.지표.손실가능)}%
          {배분리포트.지표.희망차이 !== null &&
            ` · 희망수익률과의 차이 ${배분리포트.지표.희망차이}%p`}
        </p>

        {배분리포트.적자경고 && (
          <p className={s.note}>
            <b>유지 가능성</b> {배분리포트.적자경고}
          </p>
        )}

        <h3>아직 채우지 못한 목표</h3>
        {배분리포트.미충족.length === 0 ? (
          <p className={s.muted}>지금 배분으로 모든 목표의 월 필요액을 채웠습니다.</p>
        ) : (
          <ul className={s.checks}>
            {배분리포트.미충족.map((m) => (
              <li key={m.이름}>
                <b>{m.이름}</b> {m.부족 > 0 ? `${formatKRW(m.부족)} 부족 — ` : ""}
                {m.설명}
              </li>
            ))}
          </ul>
        )}

        <h3>계산 가정</h3>
        <ul className={s.checks}>
          {배분리포트.가정
            .filter(g => !솔로 || !/출산|육아/.test(g))
            .map(g => (솔로 ? g.replace("결혼 첫해", "첫해").replace("부부 세후", "세후") : g))
            .map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      </section>

      {/* 함께 읽어야 하는 경고·확인 필요 항목. 문구에 섞인 마크다운 강조는 RichText 가 처리한다. */}
      {(plan.warnings.length > 0 || plan.입력필요.length > 0) && (
        <section className={s.panel}>
          <Heading tag="CAUTIONS" title="함께 읽어야 할 주의·확인 사항">
            <span className={s.badge}>{plan.warnings.length + plan.입력필요.length}건</span>
          </Heading>
          <ul className={s.checks}>
            {plan.warnings.map((w) => (
              <li key={w.code}>
                <b>{w.수준}</b> — <RichText>{w.문구}</RichText>
              </li>
            ))}
            {plan.입력필요.map((v) => (
              <li key={`${v.구역}-${v.항목}`}>
                <b>입력 필요</b> — {v.항목}: {v.이유}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={s.panel}>
        <Heading tag="SOURCES" title="출처 목록">
          <span className={s.muted}>확인일 {persona.기준일}</span>
        </Heading>
        <SourceList ids={솔로 ? sources.filter(s => !/교원|육아휴직|공무원연금/.test(s.제목)).map(s => s.id) : undefined} />
      </section>

      <Disclaimer />
    </>
  );
}
