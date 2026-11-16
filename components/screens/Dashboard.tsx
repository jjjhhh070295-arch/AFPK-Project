"use client";
import { 동일조건평균연봉 } from "../../lib/data/tables";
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
  const { input, equity, housing, cashflow, 배분, plan, selected, client } = usePlan();
  const 솔로 = input.가구인원 < 2;
  const 세전 = input.남편소득모드 === "직접입력" ? input.남편직접세전연액 : input.남편세전연봉;
  const 결혼자금 = input.결혼비용 > 0 || input.축의금 > 0 || input.양가증여 > 0;
  const 자기자금 = equity.항목.filter(r => 결혼자금 || r.금액 !== 0).map(r =>
    솔로 ? { ...r, 항목: r.항목.replaceAll("남편", "본인") } : r,
  );

  const 최대금액 = Math.max(...자기자금.map((r) => Math.abs(r.금액)), 1);
  const 주거비최대 = Math.max(...Object.values(housing).map((h) => h.월주거비합계));
  const 평균연봉 = 동일조건평균연봉["100-299인"];
  const 현실성점검 = [
    { 항목: `희망 주택 ${formatKRW(input.희망매매가)}`, 판단: housing.매수.미해결부족분 > 0 ? "자금 보완 필요" : "조달 조건 점검", 근거: `현재 조달 기준 미해결 부족분 ${formatKRW(housing.매수.미해결부족분)}` },
    { 항목: `${솔로 ? "본인" : "남편"} 연봉 ${formatKRW(세전)}`, 판단: "입력값 확인", 근거: input.남편소득모드 === "직접입력" ? "고객이 입력한 가정값 · 직업별 수당표를 적용하지 않음" : "급여명세서와 대조 · 비교 통계는 30~34세 기준으로 연령이 다르면 직접 비교에 유의" },
    ...(input.결혼비용 > 0 ? [{ 항목: `결혼 비용 ${formatKRW(input.결혼비용)}`, 판단: "예산 확인", 근거: "예식·혼수·여행 등 실제 견적과 대조" }] : []),
    ...(input.양가증여 > 0 || input.축의금 > 0 ? [{ 항목: `증여 ${formatKRW(input.양가증여)} · 축의금 ${formatKRW(input.축의금)}`, 판단: "수령 조건 확인", 근거: "수령자별 과거 증여 내역과 혼인신고 시점 확인 필요" }] : []),
  ];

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
      설명: 결혼자금 ? "결혼 비용과 비상자금을 뺀 금액" : "비상자금 유보를 뺀 금액",
      tip: (
        <InfoTip
          label="아래 워터폴의 합계입니다."
          formula={결혼자금
            ? "예금 + 투자 + 결혼 전 저축 − 결혼비용 + 축의금 − 비상자금 + 양가증여"
            : "예금 + 투자자산 − 비상자금 유보"}
          cell={결혼자금 ? "주거·조달!B13" : undefined}
        />
      ),
    },
    {
      라벨: client.household.marriage ? "결혼 후 월 생활비" : "월 생활비",
      값: formatMan(input.월생활비, 0).replace("만 원", ""),
      단위: "만 원",
      설명: `${input.시작연도}년 · 주거비·부채 상환 제외`,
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
            {housing.매수.미해결부족분 > 0 ? `${formatEok(input.희망매매가)} 매수는 자기자금 약 ${formatEok(housing.매수.미해결부족분)}이 부족합니다` : "현재 입력값에서는 매수 조달 부족분이 없습니다"}
          </h3>
          <p>
            취득세를 포함한 총필요액 {formatKRW(housing.매수.필요액)} 가운데{" "}
            {솔로 ? "규정 기반 조달 시나리오로 가정한 주담대 한도는" : "규정상 받을 수 있는 주담대는"}{" "}
            {formatKRW(housing.매수.주대출실행액)}
            {솔로 ? "입니다. 대출 승인 가능 여부가 아닙니다. " : "이고, "}
            자기자금 {formatKRW(equity.합계)}을 넣어도{" "}
            {formatKRW(housing.매수.미해결부족분)}이 부족합니다. <b>주거안별 부담과 10년 현금흐름을 함께 비교해 주세요.</b>{" "}
            현재 주거안({selected}) 유지와 전체 재무목표는 따로 봅니다. {배분.달성설명}
            {plan.feasibility.선택판정.C?.적자연도.length ? ` 적자 연도 ${plan.feasibility.선택판정.C.적자연도.join("·")}.` : ""}
            {plan.feasibility.선택판정.C?.비상자금필요 ? " 보유 비상자금을 미래 적자에 씁니다." : ""}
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
        <Heading tag="EQUITY WATERFALL" title={솔로 ? "주거 투입 가능 자기자금" : "결혼 시점 자기자금은 어떻게 만들어지나"}>
          <span className={s.muted}>주거·조달 시트 B4:B13</span>
        </Heading>
        <div className={u.waterfall}>
          {자기자금.map((r) => {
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
                      width: `${(Math.abs(r.금액) / (최대금액 || 1)) * 100}%`,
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
          <Heading tag="INCOME POSITION" title={솔로 ? "연봉은 비교 집단 어디쯤일까" : "남편 연봉은 또래 어디쯤일까"} />
          <div className={s.chartCaption}>
            <span>대졸 · 남 · 30~34세 기준</span>
            <span>KOSIS 2025</span>
          </div>
          <div className={s.bars}>
            {(
              [
                ["이 고객", 세전, "#3269ed"],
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
            {input.남편소득모드 === "직접입력" ? (
              <>입력한 세전 {formatKRW(세전)}은 고객 가정값입니다. 연령대 임금 곡선과 같은 비교로 쓰지 않습니다.</>
            ) : (
              <>
                30~34세 100~299인 평균 {formatKRW(평균연봉)}의 <b>{formatPct(input.남편세전연봉 / 평균연봉)}</b>{" "}
                수준입니다. 회사 규모가 다르면 임금 곡선을 바꿔야 해 확인이 필요합니다.
              </>
            )}
          </p>
        </section>

        {/* 주거안 월 부담 */}
        <section className={s.panel}>
          <Heading tag="HOUSING BURDEN" title={client.household.marriage ? "주거안별 결혼 첫해 월 부담" : "주거안별 첫해 월 부담"}>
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
                      width: `${(h.월주거비합계 / (주거비최대 || 1)) * 100}%`,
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
          각 주거안의 최저점은 입력한 소득·출산 시점·주거 조건에 따라 달라집니다. 위 결과를 확인하고 적자 연도의 예비자금을 준비해 주세요.
        </p>
      </section>

      <Disclaimer />
    </>
  );
}
