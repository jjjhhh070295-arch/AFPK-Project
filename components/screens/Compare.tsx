"use client";

import { 적용규제칩, regulations, v5반영예정 } from "../../lib/data/regulations";
import LandPermitNotice from "../ui/LandPermitNotice";
import { 주택지역 } from "../../lib/goals";
import {
  노후계산식설명,
  노후기준,
  노후단순화가정,
  공무원기준소득상한실질,
  실질수익률,
  실질화,
  수익률라벨,
  은퇴직전생활비,
  은퇴후생활비비율,
  연금세액공제한도,
  퇴직연금기본,
  패널주거포함,
} from "../../lib/calc/retirement";
import type { ScenarioKey } from "../../lib/calc/housing";
import { formatEok, formatKRW, formatMan, formatPct } from "../../lib/format";
import { 공무원기준소득월액 } from "../../lib/data/pension";
import { 노후생활비참고값, 노후참고생활비 } from "../../lib/household/policy";
import { 주거안배지, 판정라벨, 판정수준 } from "../../lib/household/feasibility";
import { 임대조건출처 } from "../../lib/household/project";
import { usePlan } from "../PlanContext";
import CashflowChart from "../charts/CashflowChart";
import RetirementChart from "../charts/RetirementChart";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Icon from "../ui/Icon";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";
import Disclaimer from "../ui/Disclaimer";
import { StatusBadge, V5Badge } from "../ui/Badges";
import { scenarioColors, scenarioNotes, scenarioTags } from "./previewData";

const 선택가능: Exclude<ScenarioKey, "매수">[] = ["전세", "반전세", "월세"];

/** 판정 수준별 색 — 가능/확인/불가를 한눈에 구분한다. */
const 판정색: Record<"불가" | "확인" | "가능", { 배경: string; 글자: string }> = {
  불가: { 배경: "#fdeaea", 글자: "#a32b2b" },
  확인: { 배경: "#fdf3e3", 글자: "#90641b" },
  가능: { 배경: "#e6f6ec", 글자: "#1d6b3a" },
};

/** 4단계 — 설계안 수립과 제시 */
export default function Compare() {
  const {
    input,
    result,
    housing,
    cashflow,
    selected,
    select,
    투자수익률,
    set투자수익률,
    노후충격,
    set노후충격,
    생활수준,
    set생활수준,
    생활비방식,
    set생활비방식,
    보수적연금,
    set보수적연금,
    퇴직급여반영,
    set퇴직급여반영,
    퇴직연금설정,
    set퇴직연금설정,
    남편퇴직급여,
    아내퇴직수당,
    국민연금추정액,
    공무원연금추정액,
    공무원연금보수적,
    연금override,
    set연금override,
    client,
    readOnly,
    plan,
  } = usePlan();

  const { 노후, 선택노후, 적립, 적자, 결론 } = result;
  const 은퇴직전 = 은퇴직전생활비(input);
  // 1인 가구에 부부 참고값을 쓰지 않는다 (E3 완료 조건).
  const 가구기준 = input.가구인원 >= 2 ? ("부부" as const) : ("1인" as const);
  const 솔로 = input.가구인원 < 2;
  const 교원배우자 = input.아내소득모드 === "교원상세";
  const 국민미확인 = client.household.members.some(m =>
    m.pensions.some(p => p.kind === "국민연금" && p.확인방법 === "미확인" && p.월수령액 === null),
  );
  // 전세보증금·월세가 직접 입력인지 추정인지 — 배지와 설명에 쓴다 (지시서 8절).
  const 임대출처 = 임대조건출처(client.household);

  return (
    <>
      <div className={s.compareTitle}>
        <div>
          <span className={s.eyebrow}>FIND YOUR BALANCE</span>
          <h2>같은 출발점, 다른 주거 계획.</h2>
          <p>월 부담과 10년 현금흐름을 나란히 놓고 설계안을 고릅니다.</p>
        </div>
        <span className={s.badge}>설계안 · {selected}</span>
      </div>

      {/* 4개 안 카드 */}
      <div className={s.plans}>
        {Object.values(housing).map((h) => {
          const 선택됨 = h.key === selected;
          const sc = h.key === "매수" ? null : cashflow.시나리오[h.key as Exclude<ScenarioKey, "매수">];
          // 판정은 공통 계산 결과에서 읽는다 — 화면이 다시 판정하지 않는다.
          const v = plan.feasibility.시나리오[h.key];
          return (
            <section key={h.key} className={`${s.panel} ${선택됨 ? s.selected : ""}`}>
              <span className={s.planTag}>{h.key === "반전세" ? `보증금 ${formatKRW(input.반전세보증금)} + 월세` : scenarioTags[h.key]}</span>
              <Icon kind={3} size={32} />
              <h2>{h.key}</h2>
              <p className={s.muted}>
                {솔로 ? "첫해" : "결혼 첫해"} 월 주거비·상환
                {h.key !== "매수" && (
                  <>
                    {" "}
                    <StatusBadge status={임대출처.전세 === "직접입력" && (h.key === "전세" || 임대출처.월세 === "직접입력") ? "직접 입력" : "가정"} />
                  </>
                )}
              </p>
              <div className={s.planPrice} style={{ color: scenarioColors[h.key] }}>
                {(h.월주거비합계 / 10_000).toFixed(1)}
                <small>만 원</small>
              </div>

              {/*
                지시서 9절이 요구한 항목을 한 카드에 모두 적는다 — 초기 필요자금·확보
                가능자금·부족액, 추정 대출액, 월 부담, 생활·양육비 반영 후 잔액, 목표
                적립 반영 후 잔액, 노후 부족액, 주요 미래 적자 시점, 종합 판정과 이유.
              */}
              {(
                [
                  ["초기 필요자금", formatKRW(v.A.필요액)],
                  ["확보 가능자금", `${formatKRW(v.A.확보가능)} (자기자금 ${formatKRW(v.A.자기자금)})`],
                  ["초기자금 부족액", v.A.부족액 > 0 ? formatKRW(v.A.부족액) : "없음"],
                  ["추정 대출액", v.B.추정대출합계 > 0 ? `${formatKRW(v.B.추정대출합계)} (추정)` : "없음"],
                  ["세후 소득 대비 주거비", formatPct(h.세후월소득대비)],
                  ["생활·양육비 반영 후 잔액(첫해)", sc ? formatMan(sc.첫해월여유) : "—"],
                  ["10년 중 최저 월 잔액", v.C ? `${formatMan(v.C.최저월여유)} (${v.C.최저연도}년)` : "—"],
                  ["목표 적립 반영 후 월 잔액", v.C ? formatMan(Math.max(0, v.C.지속가능월액)) : "—"],
                  [
                    "노후 부족 월 적립액",
                    v.C
                      ? v.C.노후.부족월적립 === null
                        ? "확인 필요"
                        : v.C.노후.조건부
                          ? v.C.노후.부족월적립 > 0
                            ? `${formatMan(v.C.노후.부족월적립)} · 조건부`
                            : "조건부 · 확인 필요"
                          : v.C.노후.부족월적립 > 0
                            ? formatMan(v.C.노후.부족월적립)
                            : "부족 없음"
                      : "—",
                  ],
                  ["주요 적자 시점", v.C ? (v.C.적자연도.length > 0 ? `${v.C.적자연도.join("·")}년` : "없음") : "—"],
                  // 8절: 전세대출의 월 이자와 만기 원금을 구분해 보여 준다
                  ["대출 월 이자·원리금", h.주대출월부담 + h.신용대출월원리금 > 0 ? formatMan(h.주대출월부담 + h.신용대출월원리금) : "없음"],
                  [
                    "만기에 돌려줘야 하는 대출 원금",
                    h.key === "매수" ? "원리금에 포함" : h.주대출실행액 > 0 ? formatKRW(h.주대출실행액) : "없음",
                  ],
                  // 매수는 돌려받는 보증금이 없다 — 매수대금이지 보증금이 아니다
                  ["계약 만기에 돌려받는 보증금", h.key === "매수" ? "해당 없음 (매수)" : formatKRW(h.필요액)],
                  // 판정 이유와 같은 값을 쓴다 — 두 숫자가 달라 보이지 않게
                  [
                    "10년 중 최저 누적 여유",
                    v.C ? `${formatKRW(v.C.최저누적)} (${v.C.최저누적연도}년)` : "—",
                  ],
                  ["10년 끝 누적 여유", sc ? formatKRW(sc.최종누적여유) : "—"],
                ] as [string, string][]
              ).map(([k, val]) => (
                <div className={s.detail} key={k}>
                  <span>{k}</span>
                  <b>{val}</b>
                </div>
              ))}

              <p className={s.planNote}>
                {h.key === "매수" ? `미해결 부족분 ${formatKRW(h.미해결부족분)}` : scenarioNotes[h.key]}
              </p>

              {/* 종합 판정 — 네 가지 상태 중 하나와 그 이유 */}
              <p style={{ marginBottom: 8 }}>
                <span
                  className={s.badge}
                  style={{
                    background: 판정색[v.C?.비상자금필요 ? "확인" : 판정수준[v.종합]].배경,
                    color: 판정색[v.C?.비상자금필요 ? "확인" : 판정수준[v.종합]].글자,
                    fontWeight: 700,
                  }}
                >
                  {주거안배지(h.key, selected)} · {판정라벨[v.종합]}
                </span>
              </p>
              {v.C?.비상자금필요 && (
                <p className={s.note}>
                  {v.C.적자연도.join("·")}년 월 현금흐름이 적자이고, 보유 비상자금으로 그 적자를 메웁니다. 비상자금 확보로 보지 않습니다.
                </p>
              )}
              <p className={s.note} style={{ marginBottom: 12 }}>
                {v.이유.map((줄, i) => (
                  <span key={i} style={{ display: "block", marginBottom: 4 }}>
                    {줄}
                  </span>
                ))}
                {v.시뮬레이션전용 && (
                  <span style={{ display: "block", marginTop: 4 }}>
                    <b>비교용 시뮬레이션</b>입니다 — 입주한 것으로 보고 만든 현금흐름이 아닙니다.
                  </span>
                )}
              </p>

              {/*
                불가능한 안은 **실행안으로 확정하지 못하게** 막는다 (9절).
                비교용으로 수치를 보는 것은 위 표에서 그대로 허용한다.
              */}
              {h.key === "매수" ? (
                <button type="button" disabled className={s.button} title="매수안은 이 화면에서 설계안으로 확정하지 않습니다">
                  비교 전용 — 확정 불가
                </button>
              ) : !v.실행가능 ? (
                <button type="button" disabled className={s.button} title={v.이유[0] ?? 판정라벨[v.종합]}>
                  {판정라벨[v.종합]} — 확정 불가
                </button>
              ) : (
                <button
                  type="button"
                  className={선택됨 ? s.primary : s.button}
                  onClick={() => select(h.key as Exclude<ScenarioKey, "매수">)}
                >
                  {선택됨 ? "선택한 설계안" : "이 안으로 설계"} <Icon kind={8} size={15} />
                </button>
              )}
            </section>
          );
        })}
      </div>

      {/* 8절 — 추정 임대료를 공식 시세처럼 쓰지 않는다 */}
      <section className={s.panel}>
        <Heading tag="RENT BASIS" title="전세보증금·월세는 어디서 온 값인가" />
        <p className={s.muted}>
          전세보증금은{" "}
          {임대출처.전세 === "직접입력" ? (
            <>
              <b>확인한 임대 조건을 직접 입력</b>한 금액입니다.
            </>
          ) : (
            <>
              희망 주택 가격 {formatKRW(input.희망매매가)} × 평균 전세가율 {formatPct(input.전세가율)} 로 만든{" "}
              <b>가정 기반 추정치</b>입니다 <StatusBadge status="가정" />. 그 아파트의 실제 전세 실거래가가 아니고, 계약
              가능한 매물도 아닙니다.
            </>
          )}{" "}
          월세는{" "}
          {임대출처.월세 === "직접입력" ? (
            <b>직접 입력한 금액</b>
          ) : (
            <>
              (전세가 − 보증금) × 전월세전환율 {formatPct(input.전월세전환율)} 로 환산한 <b>추정치</b>입니다{" "}
              <StatusBadge status="가정" />
            </>
          )}
          . 고객 정보 수정 화면에서 확인한 보증금·월세를 직접 넣으면 그 값을 먼저 씁니다.
        </p>
        <p className={s.note} style={{ marginTop: 12 }}>
          전세대출은 만기까지 이자만 내고 <b>원금은 만기에 한 번에 상환</b>합니다. 만기 연장이나 보증금 회수가 반드시 된다고
          가정하지 않습니다 — 갱신 시점의 보증금 인상분은 현금흐름에 따로 넣었습니다.
        </p>
      </section>

      {/*
        고른 안이 더 이상 실행 불가면 **자동으로 다른 안을 고르지 않고** 재검토를 요청한다 (9절).
      */}
      {plan.feasibility.재검토필요 && (
        <section className={s.panel} style={{ borderLeft: "3px solid #b3402f" }}>
          <Heading tag="REVIEW" title="현재 선택안 재검토 필요" />
          <p className={s.muted}>
            {selected}안은 「{판정라벨[plan.feasibility.선택판정.종합]}」입니다. 자동으로 다른 안을 확정하지 않습니다 — 아래
            이유를 확인하고 직접 고르거나 주거 조건·목표를 조정해 주세요.
          </p>
          <ul style={{ margin: "12px 0 0", paddingLeft: 18 }}>
            {plan.feasibility.선택판정.이유.map((줄, i) => (
              <li key={i} className={s.muted} style={{ marginBottom: 6 }}>
                {줄}
              </li>
            ))}
          </ul>
          <p className={s.note} style={{ marginTop: 12 }}>
            {plan.feasibility.실행가능안.length > 0
              ? `실행안으로 확정할 수 있는 안: ${plan.feasibility.실행가능안.join(" · ")}`
              : "지금 조건에서는 확정할 수 있는 안이 없습니다. 보증금·월세를 낮추거나 목표 시점을 조정해야 합니다."}
          </p>
        </section>
      )}

      {/* 10년 현금흐름 차트 */}
      <section className={s.panel}>
        <Heading tag="10-YEAR CASHFLOW" title="10년 현금흐름">
          <span className={s.muted}>
            {input.시작연도}~{input.시작연도 + 9}
          </span>
        </Heading>
        <CashflowChart cf={cashflow} />
        <p className={s.note}>
          0선 아래로 내려가는 해는 그해 저축을 깨야 한다는 뜻입니다. 선택한 {selected}안은 <b>{cashflow.시나리오[selected].최저연도}년</b>이 최저점입니다. {input.자녀수 > 0 ? "출산·육아휴직과 주거비를 함께 확인해 주세요." : "주거비와 생활비를 함께 확인해 주세요."}
        </p>
      </section>

      {/* 연도별 상세 표 */}
      <section className={s.panel}>
        <details className={u.details}>
          <summary>연도별 상세 표 보기 — {selected} 기준</summary>
          <div className={u.scrollTable}>
            <table>
              <thead>
                <tr>
                  <th>항목</th>
                  {cashflow.공통.map((c) => (
                    <th key={c.연도}>{c.연도}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["가구 유입", (i: number) => cashflow.공통[i]!.가구유입],
                    ["생활비", (i: number) => cashflow.공통[i]!.생활비],
                    ["자녀 양육비", (i: number) => cashflow.공통[i]!.양육비],
                    ["자녀 지원금", (i: number) => cashflow.공통[i]!.자녀지원금],
                    ["육아휴직수당", (i: number) => cashflow.공통[i]!.육아휴직수당],
                    ["주거비·상환", (i: number) => cashflow.시나리오[selected].연도별[i]!.주거비합계],
                    ["연 여유금액", (i: number) => cashflow.시나리오[selected].연도별[i]!.연여유],
                    ["누적 여유금액", (i: number) => cashflow.시나리오[selected].연도별[i]!.누적여유],
                    ["부채 잔액", (i: number) => cashflow.시나리오[selected].연도별[i]!.부채잔액],
                  ] as [string, (i: number) => number][]
                ).map(([라벨, get]) => (
                  <tr key={라벨}>
                    <td>{라벨}</td>
                    {cashflow.공통.map((c, i) => {
                      const v = get(i);
                      return (
                        <td key={c.연도} className={v < 0 ? u.neg : undefined}>
                          {formatKRW(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      {/* A7·D4: 「개선안 — 신생아 특례 버팀목 대환」 탭·슬라이더를 없앴다.
          기본 계산에서도 특례 혜택을 더하지 않는다. 자격 판단 모듈
          (lib/calc/improve.ts) 은 코드에 남아 있지만 어디서도 부르지 않는다. */}

      {/* 노후 패널 */}
      <section className={s.panel}>
        <Heading tag="RETIREMENT" title="노후 — 연금 3층 설계 점검">
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div className={u.chartToggle}>
              <button type="button" className={생활비방식 === "직전70" ? u.on : ""} onClick={() => set생활비방식("직전70")}>
                은퇴 직전 70%
              </button>
              <button type="button" className={생활비방식 === "패널" ? u.on : ""} onClick={() => set생활비방식("패널")}>
                패널 기준
              </button>
            </div>
            {생활비방식 === "패널" && (
              <div className={u.chartToggle}>
                {(["적정", "최소"] as const).map((v) => (
                  <button key={v} type="button" className={생활수준 === v ? u.on : ""} onClick={() => set생활수준(v)}>
                    {v}
                  </button>
                ))}
              </div>
            )}
            <label className={u.toggleRow}>
              <input type="checkbox" checked={보수적연금} onChange={(e) => set보수적연금(e.target.checked)} />
              보수적 연금
            </label>
            <label className={u.toggleRow}>
              <input
                type="checkbox"
                checked={퇴직급여반영}
                onChange={(e) => set퇴직급여반영(e.target.checked)}
              />
              퇴직급여 반영
            </label>
            <label className={u.toggleRow}>
              <input type="checkbox" checked={노후충격} onChange={(e) => set노후충격(e.target.checked)} />
              −20% 충격
            </label>
          </div>
        </Heading>

        {/* 결론 배너 */}
        <div
          className={u.banner}
          style={
            결론.추가적립필요
              ? undefined
              : { background: "linear-gradient(135deg,#f2f8f4,#f8fbf9)", borderColor: "#dceadf" }
          }
        >
          <span style={결론.추가적립필요 ? undefined : { background: "#2d7854" }}>
            {결론.추가적립필요 ? "!" : "✓"}
          </span>
          <div>
            <h3 style={결론.추가적립필요 ? undefined : { color: "#2d7854" }}>{결론.한줄요약}</h3>
            <p style={결론.추가적립필요 ? undefined : { color: "#4b6b58" }}>{결론.권고}</p>
          </div>
        </div>

        {/* E3: 「노후 생활비 참고값」 — 1인/부부가 가구 인원으로 갈리고,
            자료연도(2024)와 주관적 필요액이라는 점을 함께 적는다. */}
        <p className={s.note} style={{ marginBottom: 18 }}>
          필요 생활비 기준 —{" "}
          {생활비방식 === "직전70" ? (
            <>
              은퇴 직전({은퇴직전.연도}년) 생활비 월 {formatMan(은퇴직전.금액실질 / 12)}(2026년 실질)의{" "}
              {formatPct(은퇴후생활비비율, 0)} = <b>월 {formatMan((은퇴직전.금액실질 * 은퇴후생활비비율) / 12)}</b>{" "}
              <small className={u.muted}>
                (명목 월 {formatMan((은퇴직전.금액 * 은퇴후생활비비율) / 12)}, {은퇴직전.연도}년)
              </small>
              . 이 방식은 주거비가 들어 있지 않아 주거비를 따로 더합니다.
            </>
          ) : (
            <>
              노후 생활비 참고값 — {가구기준} {생활수준}{" "}
              <b>월 {formatMan(노후참고생활비(가구기준, 생활수준))}</b>{" "}
              <small className={u.muted}>(자료연도 {노후생활비참고값.자료연도}년 가격)</small>. 참고값에 포함된 주거분{" "}
              {formatPct(패널주거포함.비율, 1)}를 뺀 뒤 선택한 주거안의 실제 주거비를 더합니다.
            </>
          )}
          <InfoTip
            label={`${노후생활비참고값.설명} ${노후생활비참고값.주거비주의} ${패널주거포함.처리} 주거 포함분은 이 서비스의 생활비 비목 표에서 계산했습니다 — ${패널주거포함.분자.toLocaleString()}원 ÷ ${패널주거포함.분모.toLocaleString()}원 = ${(패널주거포함.비율 * 100).toFixed(1)}%.`}
            sources={[노후기준.출처id]}
          />
        </p>

        <div className={s.three} style={{ marginBottom: 18 }}>
          {(["최소", "적정"] as const).map((수준) => (
            <div key={수준}>
              <span className={s.eyebrow}>
                {가구기준} {수준}
              </span>
              <h3>{formatMan(노후참고생활비(가구기준, 수준))}</h3>
              <p>
                {노후생활비참고값.자료연도}년 가격 · 주관적 필요 생활비
                {!readOnly && (
                  <>
                    <br />
                    <button
                      type="button"
                      className={s.badge}
                      onClick={() => {
                        set생활비방식("패널");
                        set생활수준(수준);
                      }}
                    >
                      이 값으로 계산
                    </button>
                  </>
                )}
              </p>
            </div>
          ))}
          <div>
            <span className={s.eyebrow}>이 가구의 실제 소비 기준</span>
            <h3>{formatMan((은퇴직전.금액실질 * 은퇴후생활비비율) / 12)}</h3>
            <p>
              은퇴 직전 생활비의 {formatPct(은퇴후생활비비율, 0)} · 2026년 실질
              {!readOnly && (
                <>
                  <br />
                  <button type="button" className={s.badge} onClick={() => set생활비방식("직전70")}>
                    이 값으로 계산
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        {/* 공적연금 추정 */}
        <div className={s.grid} style={{ gap: "0 32px" }}>
          {(
            [
              [솔로 ? "국민연금 (본인)" : "국민연금 (남편)", 국민연금추정액, 연금override.국민, (v: number | null) => set연금override({ 국민: v })],
              ...(교원배우자
                ? [[
                    "공무원연금 (아내)",
                    보수적연금 ? 공무원연금보수적 : 공무원연금추정액,
                    연금override.공무원,
                    (v: number | null) => set연금override({ 공무원: v }),
                  ] as const]
                : []),
            ] as const
          ).map(([라벨, est, ov, set]) => (
            <div key={라벨}>
              <Heading tag="PUBLIC PENSION" title={라벨}>
                <StatusBadge status="확인필요" />
              </Heading>
              <div className={s.detail}>
                <span>
                  추정 월액 ({est.개시연도}년 개시)
                  <InfoTip
                    label={est.산식}
                    formula={est.산식}
                    sources={라벨.startsWith("국민") ? ["S30", "S31"] : ["S32", "S33"]}
                  />
                </span>
                <b>
                  {formatMan(est.월액실질)}
                  <small style={{ fontWeight: 500, color: "#6d7582" }}> (명목 {formatMan(est.월액명목)})</small>
                </b>
              </div>
              {국민미확인 && String(라벨).startsWith("국민") && (
                <p className={s.note}>예상 수령액은 입력 전입니다. 위 월액은 산식 가정이라 확정 수령액이 아닙니다. 노후 판정은 조건부입니다.</p>
              )}

              {라벨.startsWith("공무원") && (
                <div className={u.scrollTable} style={{ marginTop: 6 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>보수인상률 가정</th>
                        <th>평균기준소득월액</th>
                        <th>연금 월액 (실질)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr style={{ fontWeight: 보수적연금 ? 400 : 700 }}>
                        <td>엑셀 v4 — {formatPct(input.보수인상률2028이후, 2)}</td>
                        <td>{공무원연금추정액.항목[0]?.값}</td>
                        <td>{formatMan(공무원연금추정액.월액실질)}</td>
                      </tr>
                      <tr style={{ fontWeight: 보수적연금 ? 700 : 400 }}>
                        <td>보수적 — 물가와 동일 {formatPct(input.물가상승률, 2)}</td>
                        <td>{공무원연금보수적.항목[0]?.값}</td>
                        <td>{formatMan(공무원연금보수적.월액실질)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              <details className={u.details}>
                <summary>산식에 넣은 값 보기</summary>
                <div className={u.scrollTable}>
                  <table>
                    <thead>
                      <tr>
                        <th>항목</th>
                        <th>값</th>
                        <th>확인</th>
                      </tr>
                    </thead>
                    <tbody>
                      {est.항목.map((r) => (
                        <tr key={r.라벨}>
                          <td>{r.라벨}</td>
                          <td>{r.값}</td>
                          <td>
                            <StatusBadge
                              status={r.등급 === "1차확인" ? "확정" : r.등급 === "추정" ? "가정" : "확인필요"}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>

              <label className={u.review} style={{ marginTop: 8 }}>
                공단 예상연금 조회값으로 교체 (월, 명목)
                <input
                  type="number"
                  value={ov ?? Math.round(est.월액명목)}
                  step={10000}
                  min={0}
                  onChange={(e) => set(e.target.value === "" ? null : Number(e.target.value))}
                  aria-label={`${라벨} 월 수령액`}
                />
                원
              </label>
              {ov !== null && (
                <button type="button" className={s.button} onClick={() => set(null)}>
                  추정치로 되돌리기
                </button>
              )}
            </div>
          ))}
        </div>

        <p className={s.note} style={{ marginTop: 6 }}>
          공무원연금의 평균기준소득월액에는 <b>1.6배 상한</b>(2026년 실질{" "}
          {formatMan(공무원기준소득상한실질(input))})을 적용했습니다 <StatusBadge status="가정" />. 두 값은{" "}
          <b>산식으로 추정한 값</b>입니다. 실제 금액은 공단 예상연금 조회값으로 교체해야 합니다 — 그래서
          「확인필요」로 표시했습니다. 수령액에서 연금소득세와 지역가입자 건강보험료를 근사해 뺍니다
          <InfoTip
            label="연금소득공제(한도 900만 원)와 본인 기본공제 150만 원만 반영한 근사입니다. 건강보험료는 공적연금의 50%를 부과 소득으로 보고 계산했습니다."
            formula="실수령 = 총연금 − 연금소득세 − 건강보험료"
          />
          <StatusBadge status="가정" />
        </p>


        {/* 퇴직급여 — 연금 3층 중 2층 */}
        <Heading tag="SEVERANCE" title="퇴직급여 (2층) — 일시금">
          <span className={s.muted}>{퇴직급여반영 ? "결과에 반영 중" : "반영하지 않음"}</span>
        </Heading>

        <div className={s.grid} style={{ gap: "0 32px" }}>
          <div>
            <Heading tag="DB / DC" title={솔로 ? "본인 퇴직연금" : "남편 퇴직연금"}>
              <StatusBadge status="확인필요" />
            </Heading>
            <div className={u.chartToggle} style={{ marginBottom: 10 }}>
              {(["DC", "DB"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={(퇴직연금설정.유형 ?? 퇴직연금기본.유형) === v ? u.on : ""}
                  onClick={() => set퇴직연금설정({ 유형: v })}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className={s.detail}>
              <span>
                추정 일시금 ({남편퇴직급여.연도}년 수령)
                <InfoTip label={남편퇴직급여.산식} formula={남편퇴직급여.산식} />
              </span>
              <b>
                {formatEok(남편퇴직급여.금액실질)}
                <small style={{ fontWeight: 500, color: "#6d7582" }}>
                  {" "}
                  (명목 {formatEok(남편퇴직급여.금액명목)})
                </small>
              </b>
            </div>
            <div className={s.detail}>
              <span>
                세전 → 퇴직소득세 차감 <StatusBadge status="가정" />
              </span>
              <b className={u.muted}>
                {formatEok(남편퇴직급여.세전명목)} − {formatKRW(남편퇴직급여.퇴직소득세)}
              </b>
            </div>

            {(퇴직연금설정.유형 ?? 퇴직연금기본.유형) === "DC" && (
              <>
                <div className={u.slider}>
                  <div>
                    <span>적립률 — 연 임금총액 대비</span>
                    <b>{formatPct(퇴직연금설정.적립률 ?? 퇴직연금기본.적립률, 2)}</b>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.15}
                    step={0.0025}
                    value={퇴직연금설정.적립률 ?? 퇴직연금기본.적립률}
                    onChange={(e) => set퇴직연금설정({ 적립률: Number(e.target.value) })}
                    aria-label="퇴직연금 적립률"
                  />
                </div>
                <div className={u.slider}>
                  <div>
                    <span>적립금 운용 수익률 가정</span>
                    <b>{formatPct(퇴직연금설정.수익률 ?? 퇴직연금기본.수익률, 2)}</b>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.08}
                    step={0.005}
                    value={퇴직연금설정.수익률 ?? 퇴직연금기본.수익률}
                    onChange={(e) => set퇴직연금설정({ 수익률: Number(e.target.value) })}
                    aria-label="퇴직연금 운용 수익률"
                  />
                </div>
              </>
            )}

            <details className={u.details}>
              <summary>산식에 넣은 값 보기</summary>
              <div className={u.scrollTable}>
                <table>
                  <thead>
                    <tr>
                      <th>항목</th>
                      <th>값</th>
                      <th>확인</th>
                    </tr>
                  </thead>
                  <tbody>
                    {남편퇴직급여.항목.map((r) => (
                      <tr key={r.라벨}>
                        <td>{r.라벨}</td>
                        <td>{r.값}</td>
                        <td>
                          <StatusBadge
                            status={r.등급 === "1차확인" ? "확정" : r.등급 === "추정" ? "가정" : "확인필요"}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <p className={s.note}>
              <b>확인필요 (C03)</b> — {솔로 ? "본인" : "남편"} 퇴직연금 유형(DB/DC)과 현재 적립금을 확인하지 못했습니다.{" "}
              {솔로 ? "기본값은 DC 로 두었습니다." : 퇴직연금기본.비고}
            </p>
          </div>

          {교원배우자 && (
          <div>
            <Heading tag="LUMP SUM" title="아내 공무원 퇴직수당">
              <StatusBadge status="확인필요" />
            </Heading>
            <div className={s.detail}>
              <span>
                추정 일시금 ({아내퇴직수당.연도}년 정년 수령)
                <InfoTip label={아내퇴직수당.산식} formula={아내퇴직수당.산식} sources={["S32"]} />
              </span>
              <b>
                {formatEok(아내퇴직수당.금액실질)}
                <small style={{ fontWeight: 500, color: "#6d7582" }}>
                  {" "}
                  (명목 {formatEok(아내퇴직수당.금액명목)})
                </small>
              </b>
            </div>
            <div className={s.detail}>
              <span>
                세전 → 퇴직소득세 차감 <StatusBadge status="가정" />
              </span>
              <b className={u.muted}>
                {formatEok(아내퇴직수당.세전명목)} − {formatKRW(아내퇴직수당.퇴직소득세)}
              </b>
            </div>
            <details className={u.details}>
              <summary>산식에 넣은 값 보기</summary>
              <div className={u.scrollTable}>
                <table>
                  <thead>
                    <tr>
                      <th>항목</th>
                      <th>값</th>
                      <th>확인</th>
                    </tr>
                  </thead>
                  <tbody>
                    {아내퇴직수당.항목.map((r) => (
                      <tr key={r.라벨}>
                        <td>{r.라벨}</td>
                        <td>{r.값}</td>
                        <td>
                          <StatusBadge
                            status={r.등급 === "1차확인" ? "확정" : r.등급 === "추정" ? "가정" : "확인필요"}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <p className={s.note}>
              <b>확인필요</b> — 지급비율 구간(20년 이상 39%)은 2차 자료 값입니다. 공무원연금법 조문 원문과 공단
              모의계산으로 재확인해야 합니다. 기준소득월액에는{" "}
              <b>상한(공무원 전체 평균 × {공무원기준소득월액.상한배수.value}배)</b>을 적용했고, 상한값은 확인한{" "}
              {공무원기준소득월액.확인연도}년 값({formatMan(공무원기준소득월액.상한_2024.value)})을 물가로 연장한{" "}
              <b>근사</b>입니다 <StatusBadge status="가정" />. 남편 은퇴({선택노후.연도별[0]?.연도}년)보다 늦게 들어오므로 은퇴 시점
              자산이 아니라 {아내퇴직수당.연도}년 유입으로 넣었습니다.
            </p>
          </div>
          )}
        </div>

        {/* 은퇴 후 시뮬레이션 */}
        <Heading tag="DRAWDOWN" title={솔로 ? `은퇴 후 자산 추이 — ${input.남편은퇴나이}세 → ${input.시뮬레이션종료나이}세` : "은퇴 후 자산 추이 — 남편 60세 → 90세"}>
          <span className={s.muted}>
            금액은 2026년 실질 가치, 수익률은 명목
            <InfoTip label={수익률라벨} formula="실질 수익률 = (1 + 명목) ÷ (1 + 물가) − 1" />
          </span>
        </Heading>

        <div className={u.slider}>
          <div>
            <span>
              가정 <b>명목</b> 수익률 — 2단계에서도 바꿀 수 있습니다
              <InfoTip label={수익률라벨} formula="실질 수익률 = (1 + 명목) ÷ (1 + 물가) − 1" />
            </span>
            <b>
              {formatPct(투자수익률, 2)}
              <small style={{ fontWeight: 500, color: "#6d7582" }}>
                {" "}
                (실질 {formatPct(실질수익률(투자수익률, input.물가상승률), 2)})
              </small>
            </b>
          </div>
          <input
            type="range"
            min={0}
            max={0.1}
            step={0.005}
            value={투자수익률}
            onChange={(e) => set투자수익률(Number(e.target.value))}
            aria-label="가정 명목 수익률"
          />
        </div>

        <RetirementChart 결과={노후} 물가상승률={input.물가상승률} 기준이름={솔로 ? "본인" : "남편"} />

        <div className={u.scrollTable}>
          <table>
            <thead>
              <tr>
                <th>
                  명목 수익률
                  <InfoTip label={수익률라벨} formula="실질 수익률 = (1 + 명목) ÷ (1 + 물가) − 1" />
                </th>
                <th>은퇴 시점 자산</th>
                <th>자산 소진 나이</th>
                <th>90세 잔액 (실질)</th>
                <th>90세 잔액 (명목)</th>
              </tr>
            </thead>
            <tbody>
              {노후.map((r) => (
                <tr key={r.수익률}>
                  <td>
                    {formatPct(r.수익률, 0)}
                    <small className={u.muted}>
                      {" "}
                      (실질 {formatPct(실질수익률(r.수익률, input.물가상승률), 1)})
                    </small>
                  </td>
                  <td>{formatKRW(r.은퇴시점자산실질)}</td>
                  <td className={r.소진나이 !== null ? u.neg : u.pos}>
                    {r.소진나이 !== null ? `${r.소진나이}세` : "소진되지 않음"}
                  </td>
                  <td className={r.최종잔액실질 < 0 ? u.neg : u.pos}>{formatKRW(r.최종잔액실질)}</td>
                  <td className={u.muted}>{formatKRW(r.최종잔액)}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700, background: "#f7f9fd" }}>
                <td>
                  {formatPct(투자수익률, 2)} — 선택
                  <small className={u.muted}>
                    {" "}
                    (실질 {formatPct(실질수익률(투자수익률, input.물가상승률), 1)})
                  </small>
                </td>
                <td>{formatKRW(선택노후.은퇴시점자산실질)}</td>
                <td className={선택노후.소진나이 !== null ? u.neg : u.pos}>
                  {선택노후.소진나이 !== null ? `${선택노후.소진나이}세` : "소진되지 않음"}
                </td>
                <td className={선택노후.최종잔액실질 < 0 ? u.neg : u.pos}>{formatKRW(선택노후.최종잔액실질)}</td>
                <td>{formatKRW(선택노후.최종잔액)}</td>
              </tr>
            </tbody>
          </table>
        </div>


        <p className={s.note} style={{ marginTop: 10 }}>
          은퇴 시점 자산 {formatEok(선택노후.은퇴시점자산실질)}은{" "}
              {퇴직급여반영 ? (
            <>
              저축 {formatEok(실질화(적립.저축자산, 선택노후.연도별[0]?.연도 ?? 2054, input.물가상승률))} + {솔로 ? "본인" : "남편"}
              퇴직연금 {formatEok(남편퇴직급여.금액실질)}입니다.
              {교원배우자 && (
                <>
                  {" "}아내 퇴직수당 {formatEok(아내퇴직수당.금액실질)}은 {아내퇴직수당.연도}년에 따로 들어옵니다
                </>
              )}
            </>
          ) : (
            <>저축만 쌓은 금액입니다 — 「퇴직급여 반영」을 켜면 2층이 더해집니다</>
          )}
          . 모두 2026년 실질 가치입니다.
        </p>

        {/* 연금저축·IRP (3층) */}
        <Heading tag="PENSION SAVINGS" title="연금저축·IRP (3층) — 얼마를, 누구 명의로">
          <span className={s.muted}>세액공제 한도는 1인당</span>
        </Heading>

        {결론.적립계획.필요연액실질 <= 0 ? (
          <p className={s.note} style={{ borderTop: 0, paddingTop: 0 }}>
            이 설정에서는 <b>추가 적립이 없어도 90세까지 자산이 남습니다</b> — 연금저축·IRP 는 의무가 아니라
            세액공제 수단입니다. {솔로
              ? <>1인 한도는 연금저축 {formatKRW(연금세액공제한도.연금저축_1인)}, IRP 포함 {formatKRW(연금세액공제한도.합산_1인)}입니다.</>
              : <>부부가 각자 한도를 쓰면 연 <b>1,800만 원</b>(1인당 연금저축 600만 · IRP 포함 합산 900만)까지 공제받습니다.</>}
            <InfoTip
              label={연금세액공제한도.설명}
              formula="1인당 연금저축 600만 · IRP 포함 합산 900만 → 부부 1,800만"
            />{" "}
            {적자.length > 0 && (
              <>
                납입을 시작한다면 적자 연도(<b className={u.neg}>{적자.join("·")}년</b>)를 피해{" "}
                <b>{결론.적립계획.시작연도}년부터</b> 넣으세요.
              </>
            )}
          </p>
        ) : (
          <>
        <div className={u.scrollTable}>
          <table>
            <thead>
              <tr>
                <th>명의</th>
                <th>연금저축 (한도 600만)</th>
                <th>IRP 추가 (합산 900만)</th>
                <th>연 납입 합계</th>
              </tr>
            </thead>
            <tbody>
              {(솔로
                ? [["본인", 결론.적립계획.남편] as const]
                : [["남편", 결론.적립계획.남편] as const, ["아내", 결론.적립계획.아내] as const]
              ).map(([이름, b]) => (
                <tr key={이름}>
                  <td>{이름}</td>
                  <td>{formatKRW(b.연금저축)}</td>
                  <td>{formatKRW(b.IRP)}</td>
                  <td>
                    <b>{formatKRW(b.합계)}</b>
                  </td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700, background: "#f7f9fd" }}>
                <td>{솔로 ? "합계" : "부부 합계"}</td>
                <td>{formatKRW(결론.적립계획.남편.연금저축 + (솔로 ? 0 : 결론.적립계획.아내.연금저축))}</td>
                <td>{formatKRW(결론.적립계획.남편.IRP + (솔로 ? 0 : 결론.적립계획.아내.IRP))}</td>
                <td>{formatKRW(결론.적립계획.남편.합계 + (솔로 ? 0 : 결론.적립계획.아내.합계))}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className={s.note}>
          필요 적립액은 <b>연 {formatKRW(결론.적립계획.필요연액실질)}</b>(2026년 실질)이고, {솔로 ? "1인 한도 안에서 채웁니다." : "부부가 반씩 나눠 각자의 한도 안에서 채웁니다."}
          <InfoTip
            label={연금세액공제한도.설명}
            formula="1인당 연금저축 600만 · IRP 포함 합산 900만 → 부부 1,800만"
          />
          {!결론.적립계획.한도내 && (
            <>
              {" "}
              <b className={u.neg}>
                {솔로 ? "1인" : "부부 합산"} 한도({솔로 ? "900만 원" : "1,800만 원"})를 {formatKRW(결론.적립계획.한도초과액)} 넘습니다
              </b>{" "}
              — 초과분은 일반 투자계좌로 나눠야 합니다.
            </>
          )}{" "}
          {적자.length > 0 ? (
            <>
              {selected} 기준 적자 연도는 <b className={u.neg}>{적자.join("·")}년</b>이라, 납입은{" "}
              <b>{결론.적립계획.시작연도}년부터</b> 시작합니다 — 은퇴까지 {결론.적립계획.남은적립연수}년.
            </>
          ) : (
            <>적자 연도가 없어 {결론.적립계획.시작연도}년부터 바로 시작할 수 있습니다.</>
          )}
        </p>
          </>
        )}

        <details className={u.details}>
          <summary>
            연도별 상세 보기 (명목 수익률 {formatPct(투자수익률, 2)}) — 금액은 명목
          </summary>
          <div className={u.scrollTable}>
            <table>
              <thead>
                <tr>
                  <th>연도</th>
                  <th>{솔로 ? "나이" : "나이(남/여)"}</th>
                  <th>생활비</th>
                  <th>주거비</th>
                  <th>국민연금</th>
                  {교원배우자 && <th>공무원연금</th>}
                  <th>세금·건보</th>
                  {!솔로 && <th>아내 근로</th>}
                  {교원배우자 && <th>퇴직수당</th>}
                  <th>인출액</th>
                  <th>기말 잔액 (실질)</th>
                </tr>
              </thead>
              <tbody>
                {선택노후.연도별.map((r) => (
                  <tr key={r.연도}>
                    <td>{r.연도}</td>
                    <td>{솔로 ? r.남편나이 : `${r.남편나이} / ${r.아내나이}`}</td>
                    <td>{formatKRW(r.필요생활비)}</td>
                    <td>{formatKRW(r.주거비)}</td>
                    <td>{formatKRW(r.국민연금)}</td>
                    {교원배우자 && <td>{formatKRW(r.공무원연금)}</td>}
                    <td className={u.neg}>{formatKRW(r.연금공제)}</td>
                    {!솔로 && <td>{formatKRW(r.아내근로소득)}</td>}
                    {교원배우자 && <td className={r.퇴직유입 > 0 ? u.pos : undefined}>{formatKRW(r.퇴직유입)}</td>}
                    <td className={r.인출액 > 0 ? u.neg : u.pos}>{formatKRW(r.인출액)}</td>
                    <td className={r.기말잔액실질 < 0 ? u.neg : u.pos}>{formatKRW(r.기말잔액실질)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <p className={s.note} style={{ marginTop: 14 }}>
          은퇴 후에도 <b>{selected} 주거비가 계속 나갑니다</b> — 2년마다 보증금·월세 {formatPct(input.갱신인상률, 0)}{" "}
          인상, 전세대출은 이자만. 은퇴 첫해({선택노후.연도별[0]?.연도}년) 주거비{" "}
          {formatKRW(선택노후.연도별[0]?.주거비 ?? 0)}(명목)입니다. {솔로
            ? `은퇴는 ${input.남편은퇴나이}세(입력값)입니다. 국민연금 예상 수령액이 비어 있으면 판정은 조건부입니다.`
            : `은퇴는 남편 ${노후기준.남편은퇴나이}세(가정)·아내 ${노후기준.아내은퇴나이}세(교원 정년), 연금 개시는 둘 다 ${노후기준.연금개시나이}세입니다.`}
        </p>

        <details className={u.details}>
          <summary>계산식 보기 — 이 부분은 엑셀 v4 에 없습니다</summary>
          <ul className={u.footnotes}>
            {노후계산식설명.map((l, i) => (
              <li key={i}>
                <b>{i + 1}</b>
                <span>{l}</span>
              </li>
            ))}
          </ul>
          <p className={s.note} style={{ marginTop: 10 }}>
            <b>단순화한 가정</b>
          </p>
          <ul className={u.footnotes}>
            {노후단순화가정.filter(l => !솔로 || !/아내|부부|자녀/.test(l)).map((l, i) => (
              <li key={i}>
                <b>·</b>
                <span>{l}</span>
              </li>
            ))}
          </ul>
        </details>

        <p className={s.note}>
          <b>연금 3층 가운데 1층(공적연금)과 2층(퇴직급여)을 넣은 결과입니다.</b> 3층(연금저축·IRP)은 위에서
          필요액을 역산하는 쪽으로만 썼고, 주택연금은 넣지 않았습니다 — 실제 노후 자금은 이보다 많을 수 있습니다.
          수익률 0·3·5·7%는 비교용 가정이며 수익을 보장하지 않습니다.
        </p>
      </section>

      {/* 적용 규제 */}
      <section className={s.panel}>
        <Heading tag="REGULATION" title="적용한 규제">
          <span className={s.badge}>2026-10 확인</span>
        </Heading>
        <div className={u.regChips}>
          {적용규제칩.map((c) => (
            <span key={c}>{c}</span>
          ))}
          <span>토지거래허가구역 (매수 시)</span>
        </div>
        <LandPermitNotice 지역={주택지역(client.goals)} 유형="매매" 제목="토지거래허가구역 — 매수안에만 적용" />
        <p className={s.note}>
          전세·반전세·월세는 소유권 이전이 없어 토지거래허가 대상이 아닙니다. 위 안내는 매수안에만 적용됩니다.
        </p>
        <details className={u.details}>
          <summary>조달 수단별 적용 판단 보기 ({regulations.length}건)</summary>
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th>조달 수단 / 규제</th>
                  <th>핵심 내용</th>
                  <th>{솔로 ? "이 가구 적용" : "이 부부 적용"}</th>
                  <th>근거</th>
                </tr>
              </thead>
              <tbody>
                {regulations.map((r) => {
                  const v5 = v5반영예정.find((v) => r.수단.includes("HUG") && v.항목.includes("HUG"));
                  return (
                  <tr key={r.수단}>
                    <td>
                      {r.수단}
                      {r.출처 && r.출처.length > 0 && <InfoTip label={r.근거} sources={r.출처} />}
                    </td>
                    <td>
                      {r.핵심내용}
                      {v5 && (
                        <>
                          {" "}
                          <V5Badge title={`1차 출처 확인값: ${v5.실제}`} />
                        </>
                      )}
                    </td>
                    <td className={r.적용판단.startsWith("불가") ? u.neg : undefined}>{r.적용판단}</td>
                    <td>{r.근거}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>

        <div style={{ marginTop: 16 }}>
          {v5반영예정.map((v) => (
            <p className={s.note} key={v.항목} style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
              <V5Badge />
              <span>
                <b>{v.항목}</b> — 코드는 v4 값({v.v4값})을 유지합니다. 1차 출처 확인값은 {v.실제}입니다.
              </span>
            </p>
          ))}
        </div>
      </section>

      {/* 장기 관점 */}
      <section className={s.panel}>
        <Heading tag="LONG-TERM VIEW" title="10년 계획에서 함께 볼 항목" />
        <div className={s.three}>
          {(
            [
              ["01", "가족의 변화", input.자녀수 > 0 ? `${input.첫째출생연도}년·${input.둘째출생연도}년 출산과 육아휴직 가정` : input.가구인원 < 2 ? "등록된 가구 구성 변화는 없습니다" : "선택한 자녀 계획이 없습니다"],
              ["02", "주거비의 변화", `임대차 갱신 시 보증금·월세 ${formatPct(input.갱신인상률, 0)} 증액`],
              ["03", "남는 자금의 변화", "연도별 소득·지출과 누적 여유자금"],
            ] as [string, string, string][]
          ).map(([n, t, d]) => (
            <div key={n}>
              <span className={s.eyebrow}>{n}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
        <p className={s.note}>
          매수안은 10년 내내 부족 자금이 해소되지 않습니다. {input.시작연도 + 9}년 기준 부족액{" "}
          {formatEok(cashflow.매수점검.at(-1)?.부족자금 ?? 0)}.
        </p>
        {/* 토허제는 안내만 한다 — 위 금액·판정은 바뀌지 않는다 */}
        <LandPermitNotice 지역={주택지역(client.goals)} 유형="매매" />
      </section>

      <Disclaimer />
    </>
  );
}
