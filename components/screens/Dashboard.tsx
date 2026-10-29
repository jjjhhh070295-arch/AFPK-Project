"use client";
import { 현실성점검 } from "../../lib/data/checklist";
import { 동일조건평균연봉 } from "../../lib/data/tables";
import { 생활비합계 } from "../../lib/data/tables";
import { formatEok, formatKRW, formatMan, formatPct } from "../../lib/format";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Icon from "../ui/Icon";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";
import Disclaimer from "../ui/Disclaimer";
import { scenarioColors } from "./previewData";

/** 3단계 — 재무상태 분석과 평가 */
export default function Dashboard({ go }: { go: (n: number) => void }) {
  const { input, equity, housing, cashflow } = usePlan();

  const 최대금액 = Math.max(...equity.항목.map((r) => Math.abs(r.금액)));
  const 주거비최대 = Math.max(...Object.values(housing).map((h) => h.월주거비합계));
  const 평균연봉 = 동일조건평균연봉["100-299인"];

  const 지표: { 라벨: string; 값: string; 단위: string; 설명: string; tip?: React.ReactNode }[] = [
    {
      라벨: "현재 금융자산",
      값: formatKRW(equity.현재금융자산, { 단위생략: true }),
      단위: " 원",
      설명: "예금·투자·청약·공제회 합계",
    },
    {
      라벨: "주거 투입 가능 자기자금",
      값: formatKRW(equity.합계, { 단위생략: true }),
      단위: " 원",
      설명: `결혼 비용과 비상자금을 뺀 금액`,
      tip: (
        <InfoTip
          label="아래 워터폴의 합계입니다."
          formula="예금 + 투자 + 결혼 전 저축 − 결혼비용 + 축의금 − 비상자금 + 양가증여"
          cell="주거·조달!B13"
        />
      ),
    },
    {
      라벨: "결혼 후 월 생활비",
      값: formatMan(생활비합계, 0).replace("만 원", ""),
      단위: "만 원",
      설명: `${input.시작연도}년 · 주거비·자녀비 제외`,
    },
    {
      라벨: "희망 주택 가격",
      값: formatEok(input.희망매매가).replace("억 원", ""),
      단위: "억 원",
      설명: "희망 지역·면적 추가 확인",
    },
  ];

  return (
    <>
      {/* 핵심 진단 배너 */}
      <div className={u.banner}>
        <span>!</span>
        <div>
          <h3>
            {formatEok(input.희망매매가)} 매수는 자기자금 약 {formatEok(housing.매수.미해결부족분)}이 부족합니다
          </h3>
          <p>
            취득세를 포함한 총필요액 {formatKRW(housing.매수.필요액)} 가운데 규정상 받을 수 있는 주담대는{" "}
            {formatKRW(housing.매수.주대출실행액)}이고, 자기자금 {formatKRW(equity.합계)}을 넣어도{" "}
            {formatKRW(housing.매수.미해결부족분)}이 비는 구조입니다. 10년 현금흐름으로도 해소되지 않아{" "}
            <b>반전세·월세가 현실적인 안</b>입니다.
          </p>
        </div>
      </div>

      <section className={s.metrics}>
        {지표.map((m, i) => (
          <article className={s.metric} key={m.라벨}>
            <div>
              {m.라벨}
              {m.tip}
              <span>0{i + 1}</span>
            </div>
            <strong>
              {m.값}
              <small>{m.단위}</small>
            </strong>
            <p>{m.설명}</p>
          </article>
        ))}
      </section>

      {/* 자기자금 워터폴 */}
      <section className={s.panel}>
        <Heading tag="EQUITY WATERFALL" title="결혼 시점 자기자금은 어떻게 만들어지나">
          <span className={s.muted}>주거·조달 시트 B4:B13</span>
        </Heading>
        <div className={u.waterfall}>
          {equity.항목.map((r) => {
            const 음수 = r.금액 < 0;
            return (
              <div className={u.wfRow} key={r.항목}>
                <span className={u.wfLabel}>
                  {음수 ? "− " : "+ "}
                  {r.항목}
                  {r.설명 && <InfoTip label={r.설명} />}
                </span>
                <span className={u.wfBar}>
                  <i
                    style={{
                      width: `${(Math.abs(r.금액) / 최대금액) * 100}%`,
                      left: 음수 ? undefined : 0,
                      right: 음수 ? 0 : undefined,
                      background: 음수 ? "#e0b3b3" : "#9fb6e0",
                    }}
                  />
                </span>
                <span className={`${u.wfAmount} ${음수 ? u.neg : u.pos}`}>{formatKRW(r.금액)}</span>
              </div>
            );
          })}
          <div className={u.wfTotal}>
            <b>주거 투입 가능 자기자금</b>
            <span />
            <b>{formatKRW(equity.합계)}</b>
          </div>
        </div>
      </section>

      <div className={s.grid}>
        {/* 소득 위치 */}
        <section className={s.panel}>
          <Heading tag="INCOME POSITION" title="남편 연봉은 또래 어디쯤일까" />
          <div className={s.chartCaption}>
            <span>대졸 · 남 · 30~34세 기준</span>
            <span>KOSIS 2025</span>
          </div>
          <div className={s.bars}>
            {(
              [
                ["이 고객", input.남편세전연봉, "#3269ed"],
                ["30~99인 평균", 동일조건평균연봉["30-99인"], "#b9c7de"],
                ["100~299인 평균", 평균연봉, "#8197bb"],
                ["500인 이상 평균", 동일조건평균연봉["500인이상"], "#c6a179"],
              ] as [string, number, string][]
            ).map(([라벨, 값, 색]) => (
              <div key={라벨}>
                <b>{라벨}</b>
                <div>
                  <span
                    style={{
                      width: `${(값 / 동일조건평균연봉["500인이상"]) * 100}%`,
                      background: 색,
                    }}
                  />
                </div>
                <strong>{formatKRW(값)}</strong>
              </div>
            ))}
          </div>
          <p className={s.note}>
            같은 조건 100~299인 평균 {formatKRW(평균연봉)}의 <b>{formatPct(input.남편세전연봉 / 평균연봉)}</b>{" "}
            수준입니다. 회사 규모가 다르면 임금 곡선을 바꿔야 해 확인이 필요합니다.
          </p>
        </section>

        {/* 주거안 월 부담 */}
        <section className={s.panel}>
          <Heading tag="HOUSING BURDEN" title="주거안별 결혼 첫해 월 부담">
            <button onClick={() => go(3)} className={s.link}>
              전체 비교 <Icon kind={8} size={16} />
            </button>
          </Heading>
          <div className={s.chartCaption}>
            <span>월 주거비·상환액</span>
            <span>단위: 만 원 / 월</span>
          </div>
          <div className={s.bars}>
            {Object.values(housing).map((h) => (
              <div key={h.key}>
                <b>{h.key}</b>
                <div>
                  <span
                    style={{
                      width: `${(h.월주거비합계 / 주거비최대) * 100}%`,
                      background: scenarioColors[h.key],
                    }}
                  />
                </div>
                <strong>{(h.월주거비합계 / 10_000).toFixed(1)}</strong>
              </div>
            ))}
          </div>
          <p className={s.note}>
            세후 월소득 대비 전세 {formatPct(housing.전세.세후월소득대비)} · 반전세{" "}
            {formatPct(housing.반전세.세후월소득대비)} · 월세 {formatPct(housing.월세.세후월소득대비)} · 매수{" "}
            {formatPct(housing.매수.세후월소득대비)}
          </p>
        </section>
      </div>

      {/* 현실성 점검표 */}
      <section className={s.panel}>
        <Heading tag="REALITY CHECK" title="현실성 점검">
          <span className={s.badge}>{현실성점검.length}건</span>
        </Heading>
        <div className={s.table}>
          <table>
            <thead>
              <tr>
                <th>항목</th>
                <th>판단</th>
                <th>근거</th>
              </tr>
            </thead>
            <tbody>
              {현실성점검.map((r) => (
                <tr key={r.항목}>
                  <td>{r.항목}</td>
                  <td className={r.판단 === "비현실적" ? u.neg : undefined}>
                    <b>{r.판단}</b>
                  </td>
                  <td>{r.근거}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 10년 요약 */}
      <section className={s.panel}>
        <Heading tag="10-YEAR SUMMARY" title="주거안별 10년 결과 미리보기">
          <button onClick={() => go(3)} className={s.link}>
            설계안 고르기 <Icon kind={8} size={16} />
          </button>
        </Heading>
        <div className={s.three}>
          {(["전세", "반전세", "월세"] as const).map((k) => {
            const sc = cashflow.시나리오[k];
            return (
              <div key={k}>
                <span className={s.eyebrow} style={{ color: scenarioColors[k] }}>
                  {k}
                </span>
                <h3 className={sc.최저월여유 < 0 ? u.neg : u.pos}>{formatMan(sc.최저월여유)}</h3>
                <p>
                  {sc.최저연도}년 최저 월 여유 · 10년 누적 {formatKRW(sc.최종누적여유)}
                </p>
              </div>
            );
          })}
        </div>
        <p className={s.note}>
          세 안 모두 {cashflow.시나리오.반전세.최저연도}년이 가장 빠듯합니다. 아내 육아휴직과 두 자녀 양육비가
          겹치는 해입니다.
        </p>
      </section>

      <Disclaimer />
    </>
  );
}
