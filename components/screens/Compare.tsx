"use client";

import { 적용규제칩, regulations, v5반영예정 } from "../../lib/data/regulations";
import { 신생아특례, 신생아특례대환 } from "../../lib/calc/improve";
import {
  노후계산식설명,
  노후기준,
  노후단순화가정,
  은퇴비교,
  은퇴시뮬레이션,
  적자연도,
} from "../../lib/calc/retirement";
import type { ScenarioKey } from "../../lib/calc/housing";
import { formatEok, formatKRW, formatMan, formatPct } from "../../lib/format";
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
    국민연금추정액,
    공무원연금추정액,
    연금override,
    set연금override,
  } = usePlan();

  const 개선 = 신생아특례대환(input, 대환금리);
  const 연금 = { 국민연금월액: 연금override.국민, 공무원연금월액: 연금override.공무원 };
  const 노후옵션 = { 생활수준, 충격적용: 노후충격, 연금 };
  const 노후 = 은퇴비교(input, selected, 노후옵션);
  const 선택노후 = 은퇴시뮬레이션(input, selected, 투자수익률, 노후옵션);
  const 적자 = 적자연도(input, selected);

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
              <span className={s.planTag}>{scenarioTags[h.key]}</span>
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
          0선 아래로 내려가는 해는 그해 저축을 깨야 한다는 뜻입니다. 세 안 모두{" "}
          <b>{cashflow.시나리오.반전세.최저연도}년</b>이 최저점입니다 — 아내 육아휴직과 두 자녀 양육비가 겹칩니다.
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
          {개선.사유} 첫째 출산({개선.대환연도}) 이후 대환할 수 있습니다.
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
        <Heading tag="RETIREMENT" title="노후 — 공적연금과 자산 소진 점검">
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div className={u.chartToggle}>
              {(["적정", "최소"] as const).map((v) => (
                <button key={v} type="button" className={생활수준 === v ? u.on : ""} onClick={() => set생활수준(v)}>
                  {v} 생활비
                </button>
              ))}
            </div>
            <label className={u.toggleRow}>
              <input type="checkbox" checked={노후충격} onChange={(e) => set노후충격(e.target.checked)} />
              은퇴 직전 −20% 충격
            </label>
          </div>
        </Heading>

        {/* 공적연금 추정 */}
        <div className={s.grid} style={{ gap: "0 32px" }}>
          {(
            [
              ["국민연금 (남편)", 국민연금추정액, 연금override.국민, (v: number | null) => set연금override({ 국민: v })],
              ["공무원연금 (아내)", 공무원연금추정액, 연금override.공무원, (v: number | null) => set연금override({ 공무원: v })],
            ] as const
          ).map(([라벨, est, ov, set]) => (
            <div key={라벨}>
              <Heading tag="PUBLIC PENSION" title={라벨}>
                <StatusBadge status="확인필요" />
              </Heading>
              <div className={s.detail}>
                <span>
                  추정 월액 ({est.개시연도}년 개시, 명목)
                  <InfoTip label={est.산식} formula={est.산식} sources={라벨.startsWith("국민") ? ["S30", "S31"] : ["S32", "S33"]} />
                </span>
                <b>{formatMan(est.월액명목)}</b>
              </div>
              <div className={s.detail}>
                <span>2026년 실질 가치</span>
                <b>{formatMan(est.월액실질)}</b>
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
                      {est.항목.map((r) => (
                        <tr key={r.라벨}>
                          <td>{r.라벨}</td>
                          <td>{r.값}</td>
                          <td>
                            <StatusBadge status={r.등급 === "1차확인" ? "확정" : r.등급 === "추정" ? "가정" : "확인필요"} />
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
          두 값은 <b>산식으로 추정한 값</b>입니다. 실제 금액은 국민연금공단·공무원연금공단의 예상연금 조회값으로
          교체해야 합니다 — 그래서 「확인필요」로 표시했습니다.
        </p>

        {/* 은퇴 후 시뮬레이션 */}
        <Heading tag="DRAWDOWN" title={`은퇴 후 자산 추이 — 남편 60세 → 90세 (${생활수준} 생활비)`} />

        <div className={u.slider}>
          <div>
            <span>가정 수익률 — 2단계에서도 바꿀 수 있습니다</span>
            <b>{formatPct(투자수익률, 2)}</b>
          </div>
          <input
            type="range"
            min={0}
            max={0.1}
            step={0.005}
            value={투자수익률}
            onChange={(e) => set투자수익률(Number(e.target.value))}
            aria-label="가정 수익률"
          />
        </div>

        <RetirementChart 결과={노후} />

        <div className={u.scrollTable}>
          <table>
            <thead>
              <tr>
                <th>수익률</th>
                <th>은퇴 시점 자산{노후충격 ? " (−20% 충격 후)" : ""}</th>
                <th>자산 소진 나이</th>
                <th>90세 잔액</th>
              </tr>
            </thead>
            <tbody>
              {노후.map((r) => (
                <tr key={r.수익률}>
                  <td>{formatPct(r.수익률, 0)}</td>
                  <td>{formatKRW(r.은퇴시점자산)}</td>
                  <td className={r.소진나이 !== null ? u.neg : u.pos}>
                    {r.소진나이 !== null ? `${r.소진나이}세` : "소진되지 않음"}
                  </td>
                  <td className={r.최종잔액 < 0 ? u.neg : u.pos}>{formatKRW(r.최종잔액)}</td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700, background: "#f7f9fd" }}>
                <td>{formatPct(투자수익률, 2)} — 선택</td>
                <td>{formatKRW(선택노후.은퇴시점자산)}</td>
                <td className={선택노후.소진나이 !== null ? u.neg : u.pos}>
                  {선택노후.소진나이 !== null ? `${선택노후.소진나이}세` : "소진되지 않음"}
                </td>
                <td className={선택노후.최종잔액 < 0 ? u.neg : u.pos}>{formatKRW(선택노후.최종잔액)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <details className={u.details}>
          <summary>연도별 상세 보기 (수익률 {formatPct(투자수익률, 2)})</summary>
          <div className={u.scrollTable}>
            <table>
              <thead>
                <tr>
                  <th>연도</th>
                  <th>나이(남/여)</th>
                  <th>필요 생활비</th>
                  <th>국민연금</th>
                  <th>공무원연금</th>
                  <th>아내 근로소득</th>
                  <th>인출액</th>
                  <th>기말 잔액</th>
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
                    <td>{formatKRW(r.국민연금)}</td>
                    <td>{formatKRW(r.공무원연금)}</td>
                    <td>{formatKRW(r.아내근로소득)}</td>
                    <td className={r.인출액 > 0 ? u.neg : u.pos}>{formatKRW(r.인출액)}</td>
                    <td className={r.기말잔액 < 0 ? u.neg : u.pos}>{formatKRW(r.기말잔액)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <p className={s.note} style={{ marginTop: 14 }}>
          필요 생활비는 부부 {생활수준} 월 {formatMan(생활수준 === "적정" ? 노후기준.적정월생활비 : 노후기준.최소월생활비)}{" "}
          (2026년 현재가치)에 물가 {formatPct(input.물가상승률, 0)}를 얹어 명목화했습니다. 은퇴는 남편{" "}
          {노후기준.남편은퇴나이}세(가정)·아내 {노후기준.아내은퇴나이}세(교원 정년), 연금 개시는 둘 다{" "}
          {노후기준.연금개시나이}세입니다.
          <InfoTip label={노후기준.출처} sources={[노후기준.출처id]} />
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
          <b>연금저축·IRP 납입 시점</b> — {selected} 기준 적자 연도는{" "}
          {적자.length ? <b className={u.neg}>{적자.join("·")}년</b> : "없습니다"}
          {적자.length ? "입니다. 이 해를 피해 납입을 시작하세요." : "."} 수익률 0·3·5·7%는 비교용 가정이며 수익을
          보장하지 않습니다.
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
        </div>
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
      </section>

      <Disclaimer />
    </>
  );
}
