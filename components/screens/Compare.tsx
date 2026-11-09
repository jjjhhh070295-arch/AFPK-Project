"use client";

import { 적용규제칩, regulations, v5반영예정 } from "../../lib/data/regulations";
import LandPermitNotice from "../ui/LandPermitNotice";
import { 주택지역 } from "../../lib/goals";
import { 신생아특례 } from "../../lib/calc/improve";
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
} from "../../lib/calc/retirement";
import type { ScenarioKey } from "../../lib/calc/housing";
import { formatEok, formatKRW, formatMan, formatPct } from "../../lib/format";
import { 공무원기준소득월액 } from "../../lib/data/pension";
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

/** 4단계 — 설계안 수립과 제시 */
export default function Compare() {
  const {
    input,
    result,
    housing,
    cashflow,
    selected,
    select,
    대환적용,
    set대환적용,
    대환금리,
    set대환금리,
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
  } = usePlan();

  const { 개선, 노후, 선택노후, 적립, 적자, 결론 } = result;
  const 은퇴직전 = 은퇴직전생활비(input);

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
          return (
            <section key={h.key} className={`${s.panel} ${선택됨 ? s.selected : ""}`}>
              <span className={s.planTag}>{h.key === "반전세" ? `보증금 ${formatKRW(input.반전세보증금)} + 월세` : scenarioTags[h.key]}</span>
              <Icon kind={3} size={32} />
              <h2>{h.key}</h2>
              <p className={s.muted}>결혼 첫해 월 주거비·상환</p>
              <div className={s.planPrice} style={{ color: scenarioColors[h.key] }}>
                {(h.월주거비합계 / 10_000).toFixed(1)}
                <small>만 원</small>
              </div>

              {(
                [
                  ["보증금 / 가격", formatKRW(h.필요액)],
                  ["주 대출 실행액", formatKRW(h.주대출실행액)],
                  ["신용대출", formatKRW(h.신용대출)],
                  ["세후 소득 대비", formatPct(h.세후월소득대비)],
                  ["첫해 월 여유", sc ? formatMan(sc.첫해월여유) : "—"],
                  ["10년 누적 여유", sc ? formatKRW(sc.최종누적여유) : "—"],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div className={s.detail} key={k}>
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}

              <p className={s.planNote}>
                {h.key === "매수" ? `미해결 부족분 ${formatKRW(h.미해결부족분)}` : scenarioNotes[h.key]}
              </p>
              <p className={s.note} style={{ marginBottom: 12 }}>
                조달 시나리오 판정 — {h.판정}
              </p>

              {h.key === "매수" ? (
                <button type="button" disabled className={s.button} title="자기자금 부족으로 선택할 수 없습니다">
                  선택 불가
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

      {/* 10년 현금흐름 차트 */}
      <section className={s.panel}>
        <Heading tag="10-YEAR CASHFLOW" title="10년 현금흐름">
          <span className={s.muted}>
            {input.시작연도}~{input.시작연도 + 9}
          </span>
        </Heading>
        <CashflowChart cf={cashflow} />
        <p className={s.note}>
          0선 아래로 내려가는 해는 그해 저축을 깨야 한다는 뜻입니다. 선택한 {selected}안은 <b>{cashflow.시나리오[selected].최저연도}년</b>이 최저점입니다. 출산·육아휴직과 주거비를 함께 확인해 주세요.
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

      {/* 개선안 */}
      <section className={s.panel}>
        <Heading tag="IMPROVEMENT" title="개선안 — 신생아 특례 버팀목 대환">
          <label className={u.toggleRow}>
            <input type="checkbox" checked={대환적용} onChange={(e) => set대환적용(e.target.checked)} />
            설계안에 포함
          </label>
        </Heading>

        <p className={s.note} style={{ marginBottom: 14 }}>
          {개선.적용가능 ? (
            <>
              {개선.사유} 첫째 출산({개선.대환연도}) 이후 대환할 수 있습니다.
            </>
          ) : (
            <>
              <StatusBadge status="적용 불가" /> {개선.사유}
            </>
          )}
          <InfoTip
            label="2년 내 출산한 무주택 세대주, 보증금 수도권 5억 이하, 한도 2.4억 원이 요건입니다."
            sources={["S15"]}
          />
        </p>

        <div className={u.slider}>
          <div>
            <span>
              가정 금리 — 특례 구간 {formatPct(신생아특례.금리하한, 1)} ~ {formatPct(신생아특례.금리상한, 1)}
            </span>
            <b>{formatPct(대환금리, 2)}</b>
          </div>
          <input
            type="range"
            min={신생아특례.금리하한}
            max={신생아특례.금리상한}
            step={0.001}
            value={대환금리}
            onChange={(e) => set대환금리(Number(e.target.value))}
            aria-label="신생아 특례 대환 금리"
          />
        </div>

        <div className={s.three}>
          {개선.변화.map((v) => (
            <div key={v.연도}>
              <span className={s.eyebrow}>{v.연도}년 월 여유</span>
              <h3 className={v.이후월여유 < 0 ? u.neg : u.pos}>{formatMan(v.이후월여유)}</h3>
              <p>
                대환 전 {formatMan(v.이전월여유)} → <b className={u.pos}>+{formatMan(v.차이)}</b>
              </p>
            </div>
          ))}
          <div>
            <span className={s.eyebrow}>연 이자 절감</span>
            <h3 className={u.pos}>{formatKRW(개선.연이자절감)}</h3>
            <p>
              대환액 {formatKRW(개선.대환금액)} × 금리차 {formatPct(input.전세대출금리 - 대환금리, 2)}
            </p>
          </div>
        </div>

        <p className={s.note}>
          금리는 소득·자녀 수에 따라 달라지는 <b>가정값</b>입니다. {신생아특례.비고}
        </p>
      </section>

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

        <p className={s.note} style={{ marginBottom: 18 }}>
          필요 생활비 기준 — <b>모두 2026년 실질 가치</b>입니다.{" "}
          {생활비방식 === "직전70" ? (
            <>
              은퇴 직전({은퇴직전.연도}년) 생활비 월 {formatMan(은퇴직전.금액실질 / 12)}의{" "}
              {formatPct(은퇴후생활비비율, 0)} = <b>월 {formatMan((은퇴직전.금액실질 * 은퇴후생활비비율) / 12)}</b>{" "}
              <small className={u.muted}>
                (명목 월 {formatMan((은퇴직전.금액 * 은퇴후생활비비율) / 12)}, {은퇴직전.연도}년)
              </small>
            </>
          ) : (
            <>
              국민노후보장패널 부부 {생활수준} <b>월{" "}
              {formatMan(생활수준 === "적정" ? 노후기준.적정월생활비 : 노후기준.최소월생활비)}</b>
            </>
          )}
          <InfoTip
            label={`두 방식 모두 주거비는 따로 더합니다. 2026년 실질로 보면 「은퇴 직전 70%」(월 ${(
              (은퇴직전.금액실질 * 은퇴후생활비비율) /
              12 /
              10_000
            ).toFixed(1)}만)가 패널 적정(월 ${(노후기준.적정월생활비 / 10_000).toFixed(
              1,
            )}만)보다 낮습니다. 기본값은 이 가구의 실제 소비 수준을 따르는 「은퇴 직전 70%」입니다.`}
            sources={[노후기준.출처id]}
          />
        </p>

        {/* 공적연금 추정 */}
        <div className={s.grid} style={{ gap: "0 32px" }}>
          {(
            [
              ["국민연금 (남편)", 국민연금추정액, 연금override.국민, (v: number | null) => set연금override({ 국민: v })],
              [
                "공무원연금 (아내)",
                보수적연금 ? 공무원연금보수적 : 공무원연금추정액,
                연금override.공무원,
                (v: number | null) => set연금override({ 공무원: v }),
              ],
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
            <Heading tag="DB / DC" title="남편 퇴직연금">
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
              <b>확인필요 (C03)</b> — 남편 퇴직연금 유형(DB/DC)과 현재 적립금을 확인하지 못했습니다.{" "}
              {퇴직연금기본.비고}
            </p>
          </div>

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
        </div>

        {/* 은퇴 후 시뮬레이션 */}
        <Heading tag="DRAWDOWN" title="은퇴 후 자산 추이 — 남편 60세 → 90세">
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

        <RetirementChart 결과={노후} 물가상승률={input.물가상승률} />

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
              저축 {formatEok(실질화(적립.저축자산, 선택노후.연도별[0]?.연도 ?? 2054, input.물가상승률))} + 남편
              퇴직연금 {formatEok(남편퇴직급여.금액실질)}입니다. 아내 퇴직수당{" "}
              {formatEok(아내퇴직수당.금액실질)}은 {아내퇴직수당.연도}년에 따로 들어옵니다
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
            세액공제 수단입니다. 부부가 각자 한도를 쓰면 연 <b>1,800만 원</b>(1인당 연금저축 600만 · IRP 포함
            합산 900만)까지 공제받습니다.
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
              {(
                [
                  ["남편", 결론.적립계획.남편],
                  ["아내", 결론.적립계획.아내],
                ] as const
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
                <td>부부 합계</td>
                <td>{formatKRW(결론.적립계획.남편.연금저축 + 결론.적립계획.아내.연금저축)}</td>
                <td>{formatKRW(결론.적립계획.남편.IRP + 결론.적립계획.아내.IRP)}</td>
                <td>{formatKRW(결론.적립계획.남편.합계 + 결론.적립계획.아내.합계)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className={s.note}>
          필요 적립액은 <b>연 {formatKRW(결론.적립계획.필요연액실질)}</b>(2026년 실질)이고, 부부가 반씩 나눠
          각자의 한도 안에서 채웁니다.
          <InfoTip
            label={연금세액공제한도.설명}
            formula="1인당 연금저축 600만 · IRP 포함 합산 900만 → 부부 1,800만"
          />
          {!결론.적립계획.한도내 && (
            <>
              {" "}
              <b className={u.neg}>
                부부 합산 한도(1,800만 원)를 {formatKRW(결론.적립계획.한도초과액)} 넘습니다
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
                  <th>나이(남/여)</th>
                  <th>생활비</th>
                  <th>주거비</th>
                  <th>국민연금</th>
                  <th>공무원연금</th>
                  <th>세금·건보</th>
                  <th>아내 근로</th>
                  <th>퇴직수당</th>
                  <th>인출액</th>
                  <th>기말 잔액 (실질)</th>
                </tr>
              </thead>
              <tbody>
                {선택노후.연도별.map((r) => (
                  <tr key={r.연도}>
                    <td>{r.연도}</td>
                    <td>
                      {r.남편나이} / {r.아내나이}
                    </td>
                    <td>{formatKRW(r.필요생활비)}</td>
                    <td>{formatKRW(r.주거비)}</td>
                    <td>{formatKRW(r.국민연금)}</td>
                    <td>{formatKRW(r.공무원연금)}</td>
                    <td className={u.neg}>{formatKRW(r.연금공제)}</td>
                    <td>{formatKRW(r.아내근로소득)}</td>
                    <td className={r.퇴직유입 > 0 ? u.pos : undefined}>{formatKRW(r.퇴직유입)}</td>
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
          {formatKRW(선택노후.연도별[0]?.주거비 ?? 0)}(명목)입니다. 은퇴는 남편 {노후기준.남편은퇴나이}세(가정)·아내{" "}
          {노후기준.아내은퇴나이}세(교원 정년), 연금 개시는 둘 다 {노후기준.연금개시나이}세입니다.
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
            {노후단순화가정.map((l, i) => (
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
                  <th>이 부부 적용</th>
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
              ["01", "가족의 변화", `${input.첫째출생연도}년·${input.둘째출생연도}년 출산과 육아휴직 가정`],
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
