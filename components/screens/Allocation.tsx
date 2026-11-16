"use client";

import { useId, useState } from "react";

import { 자산군들, 집중한도, type 자산군 } from "../../lib/allocation/portfolio";
import { 배분항목키들 } from "../../lib/allocation/allocation";
import { 노후연결만들기 } from "../../lib/allocation/link";
import { 만원파싱, 만원표시 } from "../../lib/money";
import RichText from "../ui/RichText";
import { formatKRW, formatMan } from "../../lib/format";
import { 판정라벨, 판정수준 } from "../../lib/household/feasibility";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import a from "./allocation.module.css";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";

const 만원 = 10_000;

/** 가정값 배지 — 1차 출처로 확정하지 않은 값에 붙인다. */
function AssumeBadge() {
  return <span className={a.assumeBadge}>가정</span>;
}

// ---------------------------------------------------------------------------
// 탭 1 — 목표별 배분
// ---------------------------------------------------------------------------

function GoalTab() {
  const { 배분, allocation, 배분금액변경, 배분잠금토글, set배분, readOnly, input } = usePlan();
  const [경고, set경고] = useState<string[]>([]);
  const 가능 = 배분.예산.배분가능액;

  const 바꾸기 = (키: (typeof 배분항목키들)[number], 값: number) => set경고(배분금액변경(키, 값));

  return (
    <>
      <div className={a.budget}>
        <div>
          <span>세후 월소득</span>
          <b>{formatMan(배분.예산.세후월소득)}</b>
        </div>
        <div>
          <span>월 주거비</span>
          <b>{formatMan(배분.예산.월주거비)}</b>
        </div>
        <div>
          <span>그 밖의 월 지출</span>
          <b>{formatMan(배분.예산.월기타지출)}</b>
        </div>
        <div>
          <span>월 배분 가능액</span>
          <b>{formatMan(가능)}</b>
        </div>
        <div>
          <span>비상자금 보호 후 새 적립 한도</span>
          <b>{formatMan(배분.적립한도)}</b>
        </div>
      </div>

      <div className={a.review}>
        <b>
          {배분.달성 === "모두달성"
            ? "모든 목표 달성 가능"
            : 배분.달성 === "일부달성"
              ? "일부 목표만 달성 가능"
              : 배분.달성 === "시점필요"
                ? "내 집 마련은 목표일 입력이 필요합니다"
                : "현재 조건에서 목표 달성 불가능"}
        </b>
        <p>{배분.달성설명}</p>
      </div>

      {배분.적자경고 && (
        <div className={a.review}>
          <b>이 배분을 유지할 수 없는 연도</b>
          <ul>
            <li>{배분.적자경고.문구}</li>
            {배분.적자경고.부족연도.map((y) => (
              <li key={y.연도}>
                {y.연도}년 — 월 여유 {formatKRW(y.월여유)} · {formatKRW(y.모자람)} 모자람
              </li>
            ))}
          </ul>
        </div>
      )}

      {배분.항목.map((item) => (
        <div key={item.키} className={a.row}>
          <div className={a.rowHead}>
            <div>
              <strong>{item.이름}</strong>
              <small>{item.설명}</small>
            </div>
            <div className={a.amount}>
              {/* E4: 금액은 만원으로 받고 정수 원으로 저장한다. 1만원 배수 제약을 두지 않는다. */}
              <input
                type="text"
                inputMode="decimal"
                value={만원표시(item.금액)}
                aria-label={`${item.이름} 월 금액(만원)`}
                disabled={item.잠금}
                onChange={(e) => {
                  const r = 만원파싱(e.target.value);
                  if (r.상태 === '정상') 바꾸기(item.키, r.값);
                  else if (r.상태 === '미입력') 바꾸기(item.키, 0);
                }}
              />
              <span>만원/월</span>
              <label className={a.lock}>
                <input
                  type="checkbox"
                  checked={item.잠금}
                  onChange={() => 배분잠금토글(item.키)}
                />
                잠금
              </label>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(가능, item.금액)}
            step={만원}
            value={item.금액}
            aria-label={`${item.이름} 슬라이더`}
            disabled={item.잠금}
            onChange={(e) => 바꾸기(item.키, Number(e.target.value))}
            style={{ width: "100%", accentColor: "#285bd3" }}
          />
          {item.안내 && (
            <p className={`${a.recommend} ${a.changed}`}>
              <RichText>{item.안내}</RichText>
            </p>
          )}
          <p className={a.recommend}>
            {배분.달성 === "모두달성" ? "배정" : "조건 안 배정"} {formatKRW(item.추천)}
            {item.월필요 > 0 && <span> · 월 필요 적립액 {formatKRW(item.월필요)}</span>}
            {item.금액 !== item.추천 && (
              <span className={a.changed}> · 내 조정안 {formatKRW(item.금액)}</span>
            )}
            {item.월부족 > 0 && <span className={a.changed}> · 월 적립 부족액 {formatKRW(item.월부족)}</span>}
            {item.시점총부족 !== null && item.시점총부족 > 0 && (
              <span className={a.changed}> · 목표시점 총 부족액 {formatKRW(item.시점총부족)} (수익률 0%)</span>
            )}
          </p>
          {item.미달성 && item.이유 && (
            <p className={`${a.recommend} ${a.changed}`}>{item.이유}</p>
          )}
          {item.대안.length > 0 && (
            <ul className={a.warn}>
              {item.대안.map((줄) => (
                <li key={줄}>{줄}</li>
              ))}
            </ul>
          )}
        </div>
      ))}

      <div className={`${a.remain} ${배분.잔여 < 0 ? a.over : ""}`}>
        <span>
          {배분.잔여 >= 0 ? "배분하지 않은 금액" : "배분 가능액 초과"}
        </span>
        <b>{formatKRW(Math.abs(배분.잔여))}</b>
      </div>

      {경고.length > 0 && (
        <div className={a.review}>
          <b>조정할 수 없는 부분</b>
          <ul>
            {경고.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <h3>
        일반 투자금의 안전 / 투자 비중
        <InfoTip label="안전자산 비중 = 나이%, 투자자산 비중 = (100 − 나이)% 입니다. 연금·목적자금을 뺀 일반 투자금에만 적용합니다. 시작값이며 바꿀 수 있어요." />
      </h3>
      <div className={a.constraints}>
        <label>
          나이 기준
          <select
            value={allocation.나이기준}
            onChange={(e) =>
              set배분({ 나이기준: e.target.value as typeof allocation.나이기준 })
            }
          >
            <option value="남편">{input.가구인원 < 2 ? "본인 나이" : "남편 나이"}</option>
            {input.가구인원 >= 2 && <option value="아내">아내 나이</option>}
            <option value="직접">직접 입력</option>
          </select>
        </label>
        {allocation.나이기준 === "직접" && (
          <label>
            나이
            <input
              type="number"
              min={0}
              max={120}
              value={allocation.직접나이 ?? ""}
              onChange={(e) =>
                set배분({ 직접나이: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </label>
        )}
      </div>

      {배분.안전.불가사유 ? (
        <p className={a.recommend}>{배분.안전.불가사유}</p>
      ) : (
        <div className={u.slider}>
          <div>
            <label>
              안전자산 비중 (추천 {Math.round(배분.안전.안전비중 * 100)}% ={" "}
              {배분.안전.나이}세)
            </label>
            <b>
              {Math.round((배분.금액.일반투자 > 0 ? 배분.안전금액 / 배분.금액.일반투자 : 0) * 100)}%
            </b>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            aria-label="안전자산 비중"
            value={Math.round(
              (배분.금액.일반투자 > 0 ? 배분.안전금액 / 배분.금액.일반투자 : 0) * 100,
            )}
            onChange={(e) => set배분({ 안전비중: Number(e.target.value) / 100 })}
          />
          <div>
            <span>
              안전자산 {formatKRW(배분.안전금액)} / 투자자산 {formatKRW(배분.투자금액)}
            </span>
          </div>
        </div>
      )}

      <ul className={a.warn}>
        {배분.안전.주의.map((w) => (
          <li key={w}>
            <RichText>{w}</RichText>
          </li>
        ))}
      </ul>

      {readOnly && (
        <p className={a.recommend}>
          예시 고객 데모입니다. 조정값은 이 화면에서만 유지되고 저장되지 않습니다.
        </p>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 탭 2 — 투자 포트폴리오
// ---------------------------------------------------------------------------

function PortfolioTab() {
  const { 배분, allocation, set배분, 포트폴리오변경, 주택운용변경 } = usePlan();
  const [경고, set경고] = useState<string[]>([]);
  const id = useId();
  const 제약 = allocation.제약;

  const 제외토글 = (x: 자산군) =>
    set배분({
      제약: {
        ...제약,
        제외: 제약.제외.includes(x) ? 제약.제외.filter((v) => v !== x) : [...제약.제외, x],
      },
    });

  return (
    <>
      <div className={a.options}>
        {배분.추천안들.map((안) => (
          <button
            key={안.성향}
            type="button"
            className={a.option}
            aria-pressed={안.성향 === 배분.선택추천.성향}
            onClick={() => set배분({ 성향: 안.성향, 포트폴리오: null })}
          >
            <strong>{안.성향} 추천안</strong>
            <small>
              기대수익률 {안.지표.기대수익률}% <AssumeBadge /> · 변동성 {안.지표.변동성}%
              <br />
              1년 손실 가능 약 {Math.abs(안.지표.손실가능)}%
            </small>
          </button>
        ))}
      </div>

      <div className={a.constraints}>
        <label htmlFor={`${id}-month`}>
          사용 시점까지 (개월)
          <input
            id={`${id}-month`}
            type="number"
            min={0}
            value={제약.투자기간개월 || ""}
            onChange={(e) =>
              set배분({ 제약: { ...제약, 투자기간개월: Number(e.target.value) || 0 } })
            }
          />
        </label>
        <label htmlFor={`${id}-loss`}>
          감내 가능한 손실 (%)
          <input
            id={`${id}-loss`}
            type="number"
            min={0}
            value={제약.감내손실 ?? ""}
            onChange={(e) =>
              set배분({
                제약: { ...제약, 감내손실: e.target.value === "" ? null : Number(e.target.value) },
              })
            }
          />
        </label>
        <label htmlFor={`${id}-want`}>
          희망 수익률 (%)
          <input
            id={`${id}-want`}
            type="number"
            value={제약.희망수익률 ?? ""}
            onChange={(e) =>
              set배분({
                제약: { ...제약, 희망수익률: e.target.value === "" ? null : Number(e.target.value) },
              })
            }
          />
        </label>
        <label htmlFor={`${id}-pref`}>
          국내·해외 선호
          <select
            id={`${id}-pref`}
            value={제약.해외선호 ?? ""}
            onChange={(e) =>
              set배분({
                제약: {
                  ...제약,
                  해외선호: e.target.value === "" ? null : (e.target.value as "kr" | "global"),
                },
              })
            }
          >
            <option value="">선호 없음</option>
            <option value="kr">국내 중심</option>
            <option value="global">해외 확대</option>
          </select>
        </label>
      </div>

      <div className={a.excludes}>
        {자산군들.map((x) => (
          <label key={x} className={a.lock}>
            <input
              type="checkbox"
              checked={제약.제외.includes(x)}
              onChange={() => 제외토글(x)}
            />
            {x} 제외
          </label>
        ))}
      </div>

      {배분.선택추천.불가사유 ? (
        <p className={a.recommend}>{배분.선택추천.불가사유}</p>
      ) : (
        <>
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th>자산군</th>
                  <th>비중</th>
                  <th>금액</th>
                  <th>상품 유형 (예시)</th>
                  <th>역할 · 위험</th>
                </tr>
              </thead>
              <tbody>
                {자산군들
                  .filter((x) => !제약.제외.includes(x))
                  .map((x) => {
                    const 배정 = 배분.선택추천.배정.find((b) => b.자산군 === x);
                    return (
                      <tr key={x}>
                        <td>
                          {x}
                          {!배정?.원금보장 && <AssumeBadge />}
                        </td>
                        <td>
                          <div className={a.amount}>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={1}
                              aria-label={`${x} 비중(%)`}
                              value={배분.포트폴리오.비중[x]}
                              onChange={(e) =>
                                set경고(포트폴리오변경(x, Number(e.target.value)))
                              }
                            />
                            <span>%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            aria-label={`${x} 비중 슬라이더`}
                            value={배분.포트폴리오.비중[x]}
                            onChange={(e) => set경고(포트폴리오변경(x, Number(e.target.value)))}
                            style={{ width: "100%", accentColor: "#285bd3" }}
                          />
                        </td>
                        <td>{formatKRW(배분.포트폴리오.금액[x])}</td>
                        <td>{(배정?.상품유형 ?? []).join(" · ") || "—"}</td>
                        <td>
                          {배정?.역할 ?? "—"}
                          <br />
                          <small>{배정?.위험 ?? ""}</small>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
              <tfoot>
                <tr>
                  <th>합계</th>
                  <th>
                    {자산군들.reduce((t, x) => t + 배분.포트폴리오.비중[x], 0)}%
                  </th>
                  <th>
                    {formatKRW(자산군들.reduce((t, x) => t + 배분.포트폴리오.금액[x], 0))}
                  </th>
                  <th colSpan={2}>
                    투자자산 한도 {formatKRW(배분.투자금액)} 안에서만 배분합니다
                  </th>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className={a.budget}>
            <div>
              <span>기대수익률 (명목)</span>
              <b>
                {배분.포트폴리오.지표.기대수익률}% <AssumeBadge />
              </b>
            </div>
            <div>
              <span>변동성</span>
              <b>{배분.포트폴리오.지표.변동성}%</b>
            </div>
            <div>
              <span>1년 손실 가능 범위</span>
              <b>약 {Math.abs(배분.포트폴리오.지표.손실가능)}%</b>
            </div>
            <div>
              <span>원금보장 자산</span>
              <b>{배분.포트폴리오.지표.원금보장비중}%</b>
            </div>
          </div>

          {배분.포트폴리오.희망.안내 && (
            <p className={a.recommend}>{배분.포트폴리오.희망.안내}</p>
          )}

          {경고.length > 0 && (
            <div className={a.review}>
              <b>조정할 수 없는 부분</b>
              <ul>
                {경고.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <ul className={a.warn}>
            {배분.포트폴리오.지표.주의.map((w) => (
              <li key={w}>{w}</li>
            ))}
            <li>
              집중 제한(서비스 가정): 한 자산군 최대 {집중한도.자산군최대}% · 해외주식 최대{" "}
              {집중한도.해외최대}% · 금·실물 최대 {집중한도.실물최대}% · 예금성 최소{" "}
              {집중한도.예금성최소}%. 조정할 수 있는 가정입니다.
            </li>
            <li>데이터 기준일 {배분.선택추천.기준일} · 신뢰도 {배분.선택추천.신뢰도}</li>
          </ul>

          <p className={a.scoreNote}>
            자산군과 상품 「유형」까지만 제시합니다. 개별 종목·특정 상품·티커는 추천하지
            않습니다. 종목 점수 계산(교육용 참고 지표 · 투자권유 아님)은 화면에 쓰지 않습니다.
          </p>
        </>
      )}

      <h3 style={{ marginTop: 28 }}>내 집 마련 자금 운용</h3>
      <p className={a.recommend}>
        일반 투자금과 따로 둡니다. 구입까지 {배분.주택운용.남은개월 === null ? "시점이 없으면" : `${배분.주택운용.남은개월}개월 남으면`}{" "}
        위험자산 비중을 낮춥니다. 목표 달성은 수익률 0% 원금
        {배분.주택운용.원금준비금 === null ? "으로만 보며, 시점이 없으면 금액을 만들지 않습니다." : ` ${formatKRW(배분.주택운용.원금준비금)}만 봅니다.`}
      </p>
      {자산군들.map((x) => (
        <div key={x} className={u.slider}>
          <div>
            <label>{x}</label>
            <b>{배분.주택운용.비중[x]}%</b>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            aria-label={`내 집 마련 ${x} 비중`}
            value={배분.주택운용.비중[x]}
            onChange={(e) => 주택운용변경(x, Number(e.target.value))}
          />
        </div>
      ))}
      <ul className={a.warn}>
        {배분.주택운용.시나리오.map((sc) => (
          <li key={sc.이름}>
            {sc.이름 === "원금" ? "원금(0%)" : sc.이름 === "기준" ? "기준 가정" : "하락 가정"} · 연 {sc.수익률}%
            {sc.가정 ? " · 가정 · 확정 수익 아님" : " · 달성 판단 기준"} — {sc.설명}
          </li>
        ))}
        {배분.주택운용.주의.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------------
// 노후 연결 — 수익률 가정 하나만 건드린다
// ---------------------------------------------------------------------------

function RetirementLink() {
  const { 배분, 투자수익률, set투자수익률 } = usePlan();
  const 연결 = 노후연결만들기(배분, 투자수익률);

  return (
    <div className={a.row}>
      <div className={a.rowHead}>
        <div>
          <strong>노후 시뮬레이션 연결</strong>
          <small>
            자산배분은 월 잉여금을 나누는 일입니다. 노후 자산에 새 돈을 더하지 않습니다 —
            연금 적립액은 이미 월 잉여금 안에 들어가 있습니다. 배분이 바꾸는 것은 그 돈에
            붙는 <b>수익률 가정</b>입니다.
          </small>
        </div>
      </div>
      {연결.해당 ? (
        <>
          <p className={a.recommend}>
            일반 투자금 기준 기대수익률 <b>{연결.기대수익률}%</b> <AssumeBadge /> · 지금 노후 계산에
            쓰는 가정 <b>{연결.현재가정}%</b>
            {연결.차이 !== 0 && ` · 차이 ${연결.차이 > 0 ? "+" : ""}${연결.차이}%p`}
          </p>
          <div className={a.actions}>
            <button
              type="button"
              disabled={연결.차이 === 0}
              onClick={() => set투자수익률(연결.기대수익률 / 100)}
            >
              노후 가정 수익률을 {연결.기대수익률}% 로 맞추기
            </button>
          </div>
        </>
      ) : (
        <p className={a.recommend}>{연결.주의[0]}</p>
      )}
      <ul className={a.warn}>
        {연결.주의.slice(연결.해당 ? 0 : 1).map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 화면
// ---------------------------------------------------------------------------

/** 5단계 — 목표별 자산배분과 투자 포트폴리오 */
export default function Allocation() {
  const { 배분, 배분적용, 배분복원, readOnly, plan, selected } = usePlan();
  const [탭, set탭] = useState<"목표" | "포트폴리오">("목표");
  const 적용가능 = 배분.잔여 >= 0 && 배분.포트폴리오.검사.유효;

  return (
    <section className={s.panel}>
      <Heading tag="STEP 5 · ALLOCATION" title="목표별 자산배분">
        <p className={s.muted}>
          월 여유자금을 목표에 나누고, 남은 일반 투자금의 안전/투자 비중과 포트폴리오를
          정합니다. <b>「배분안 적용」을 누르기 전에는</b> 노후 시뮬레이션·현금흐름·리포트의
          기존 결과가 바뀌지 않습니다.
        </p>
      </Heading>

      {/*
        배분은 **고른 주거안의 판정** 위에서 짠다. 실행 불가로 판정된 안에 배분을
        확정하면 실행할 수 없는 계획이 된다 — 같은 판정을 여기서도 읽어 알린다 (9절).
      */}
      <p
        className={s.note}
        style={{ marginBottom: 14, borderTop: "none", paddingTop: 0 }}
      >
        현재 주거안 <b>{selected}</b> 유지 —{" "}
        <b style={{ color: plan.feasibility.선택판정.C?.비상자금필요 ? "#90641b" : 판정수준[plan.feasibility.선택판정.종합] === "가능" ? "#1d6b3a" : 판정수준[plan.feasibility.선택판정.종합] === "확인" ? "#90641b" : "#a32b2b" }}>
          {판정라벨[plan.feasibility.선택판정.종합]}
        </b>
        {plan.feasibility.선택판정.C?.비상자금필요 && (
          <> 보유 비상자금을 미래 적자에 씁니다. 이 상태를 비상자금 확보로 보지 않습니다.</>
        )}
        {" "}
        전체 재무목표 —{" "}
        <b style={{ color: 배분.달성 === "모두달성" ? "#1d6b3a" : "#a32b2b" }}>
          {배분.달성 === "모두달성"
            ? "모두 달성 가능"
            : 배분.달성 === "일부달성"
              ? "일부만 달성 가능"
              : 배분.달성 === "시점필요"
                ? "내 집 마련 목표일 필요"
                : "현재 조건에서 달성 불가능"}
        </b>
        . {배분.달성설명}
        {plan.feasibility.재검토필요 && (
          <>
            {" "}
            — 이 안은 실행안으로 확정할 수 없습니다. 주거 비교 화면에서 다른 안을 고르거나 조건을 조정해 주세요. 아래 배분은
            참고용입니다.
          </>
        )}
        {plan.feasibility.선택판정.C && (plan.feasibility.선택판정.C.노후.부족월적립 ?? 0) > 0 && (
          <>
            {" "}
            노후 목표에는 월 {formatMan(plan.feasibility.선택판정.C.노후.필요월적립 ?? 0)} 가 필요하고 지금 낼 수 있는 금액은
            월 {formatMan(plan.feasibility.선택판정.C.노후.가능월적립 ?? 0)} 입니다.
          </>
        )}
      </p>

      <div className={a.tabs}>
        <button type="button" aria-pressed={탭 === "목표"} onClick={() => set탭("목표")}>
          목표별 배분
        </button>
        <button
          type="button"
          aria-pressed={탭 === "포트폴리오"}
          onClick={() => set탭("포트폴리오")}
        >
          투자 포트폴리오
        </button>
      </div>

      {탭 === "목표" ? <GoalTab /> : <PortfolioTab />}

      <RetirementLink />

      {배분.재검토.length > 0 && (
        <div className={a.review}>
          <b>다시 확인할 부분</b>
          <ul>
            {배분.재검토.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={a.actions}>
        <button type="button" onClick={배분복원}>
          추천안으로 복원
        </button>
        <button type="button" className={a.apply} disabled={!적용가능} onClick={배분적용}>
          배분안 적용
        </button>
        {배분.적용 && (
          <span className={a.applied}>
            적용됨 · {new Date(배분.적용.적용시각).toLocaleString("ko-KR")}
          </span>
        )}
      </div>
      {!적용가능 && (
        <p className={a.recommend}>
          {배분.잔여 < 0
            ? "배분 합계가 월 배분 가능액을 넘어 적용할 수 없습니다."
            : (배분.포트폴리오.검사.사유 ?? "")}
        </p>
      )}
      {readOnly && (
        <p className={a.recommend}>
          예시 고객 데모라서 적용 결과도 저장되지 않습니다. 새로고침하면 초기값으로
          돌아갑니다.
        </p>
      )}

      <ul className={a.warn}>
        {배분.주의.map((w) => (
          <li key={w}>
            <RichText>{w}</RichText>
          </li>
        ))}
      </ul>
    </section>
  );
}
