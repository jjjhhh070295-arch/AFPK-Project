"use client";
import { useState } from "react";
import Link from "next/link";

import { assumptionOf, type PersonaInput } from "../../lib/data/persona";
import { 고객확인항목 } from "../../lib/data/checklist";
import { goalDetailText, goalLabel, goalTargetLabel, priorityLabel, selectedGoals, 반영전 } from "../../lib/goals";
import {
  가계동향전체가구월평균소비지출,
  생활비소계,
  생활비항목,
  생활비합계,
  월양육비,
} from "../../lib/data/tables";
import { 연도별소득 } from "../../lib/calc/income";
import { formatKRW, formatMan, formatPct } from "../../lib/format";
import { usePlan } from "../PlanContext";
import AssumptionPanel from "./AssumptionPanel";
import IncomeAdjust from "./IncomeAdjust";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";
import { StatusBadge, V5Badge } from "../ui/Badges";
import { GiftBadge } from "../ui/GiftWarning";

const 탭 = ["소득", "자산·부채", "생활비", "자녀·육아휴직"] as const;
type 탭종류 = (typeof 탭)[number];

/** 입력값 한 줄 — 상태 배지와 엑셀 셀 주소 툴팁을 함께 보여준다. */
function Row({
  k,
  label,
  value,
  badge,
}: {
  k: keyof PersonaInput;
  label: string;
  value: string;
  badge?: React.ReactNode;
}) {
  const a = assumptionOf(k);
  const { client } = usePlan();
  return (
    <div className={s.detail}>
      <span>
        {label}
        {a && <InfoTip label={a.source ?? label} cell={a.cell} />}
      </span>
      <b style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {value}
        {a && <StatusBadge status={client.isExample ? a.status : "확인필요"} />}
        {badge}
      </b>
    </div>
  );
}

export default function Information() {
  const { input, equity, client, updateClient, readOnly } = usePlan();
  const [탭상태, set탭] = useState<탭종류>("소득");
  const 완료 = client.informationChecks;
  const 선택목표 = selectedGoals(client.goals);

  const 소득2026 = 연도별소득(input, 2026);
  const 소득시작 = 연도별소득(input, input.시작연도);

  return (
    <>
      <div className={s.actions}><span>{client.name}의 입력한 재무정보입니다.</span>{readOnly ? <span className={s.muted}>읽기 전용 데모 — 아래 가정값은 바꿔 볼 수 있지만 저장되지 않습니다.</span> : <Link className={s.primary} href={`/clients/${client.id}/edit`}>전체 재무정보 수정</Link>}</div>
      <IncomeAdjust />
      <AssumptionPanel />

      <div className={s.steps}>
        {탭.map((v, i) => (
          <button key={v} type="button" onClick={() => set탭(v)} className={v === 탭상태 ? s.active : ""}>
            <b>0{i + 1}</b>
            {v}
          </button>
        ))}
      </div>

      {탭상태 === "소득" && (
        <div className={s.grid}>
          <section className={s.panel}>
            <Heading tag="HUSBAND" title="남편 — 사기업 사무직">
              <span className={s.badge}>{input.남편나이}세 · 직장인</span>
            </Heading>
            <Row k="남편세전연봉" label="세전 연봉 (2026)" value={formatKRW(input.남편세전연봉)} />
            <div className={s.detail}>
              <span>
                세후 연소득 (2026)
                <InfoTip
                  label="4대보험·근로소득공제·기본공제만 반영했습니다. 카드·월세·자녀 세액공제는 넣지 않아 실제 세후는 조금 더 많을 수 있습니다."
                  formula="세전 − 국민연금 − 건강보험 − 장기요양 − 고용보험 − (소득세+지방세)"
                  cell="소득!B30"
                />
              </span>
              <b>{formatKRW(소득2026.남편.세후)}</b>
            </div>
            <div className={s.detail}>
              <span>세후 월평균</span>
              <b>{formatMan(소득2026.남편.세후 / 12)}</b>
            </div>
            <Row k="남편회사규모" label="회사 규모" value={input.남편회사규모} />
            <div className={s.detail}>
              <span>
                향후 추정 방식
                <InfoTip
                  label="KOSIS 고용형태별 근로실태조사의 나이별 임금 곡선을 씁니다."
                  formula="현재 연봉 × 나이 계수 비율 × (1 + 명목상승률)^경과연수"
                  cell="연도별소득!B11"
                  sources={["S26"]}
                />
              </span>
              <b>나이 곡선 × 상승률 {formatPct(0.01813, 3)}</b>
            </div>
            <div className={s.detail}>
              <span>{input.시작연도} 세전 (추정)</span>
              <b>{formatKRW(소득시작.남편.세전)}</b>
            </div>
          </section>

          <section className={s.panel}>
            <Heading tag="WIFE" title="아내 — 교사">
              <span className={s.badge}>
                {input.아내나이}세 · {input.아내호봉2026}호봉
              </span>
            </Heading>
            <Row k="아내월봉급" label="월 봉급 (14호봉)" value={formatKRW(input.아내월봉급)} />
            <div className={s.detail}>
              <span>
                세전 총급여 (2026)
                <InfoTip
                  label="봉급에 교직·담임·급식·정근·명절·성과급을 더한 값입니다."
                  formula="봉급×12 + (교직+담임+급식)×12 + 봉급×정근률×2 + 가산금×12 + 봉급×0.6×2 + 성과상여금"
                  cell="연도별소득!B19"
                  sources={["S01", "S02"]}
                />
              </span>
              <b>{formatKRW(소득2026.아내세전정상)}</b>
            </div>
            <div className={s.detail}>
              <span>세후 연소득 (2026)</span>
              <b>{formatKRW(소득2026.아내.세후)}</b>
            </div>
            <div className={s.detail}>
              <span>세후 월평균</span>
              <b>{formatMan(소득2026.아내.세후 / 12)}</b>
            </div>
            <Row k="공무원연금요율" label="공무원연금 기여율" value={formatPct(input.공무원연금요율, 0)} />
            <Row k="보수인상률2027" label="2027 보수 인상률" value={formatPct(input.보수인상률2027, 1)} />
            <Row
              k="보수인상률2028이후"
              label="2028년 이후 인상률"
              value={formatPct(input.보수인상률2028이후, 2)}
            />
          </section>
        </div>
      )}

      {탭상태 === "자산·부채" && (
        <>
          <div className={s.grid}>
            <section className={s.panel}>
              <Heading tag="ASSETS" title="현재 보유 자산">
                <span className={s.badge}>{formatKRW(equity.현재금융자산)}</span>
              </Heading>
              <Row k="남편예금" label="남편 예금" value={formatKRW(input.남편예금)} />
              <Row k="남편투자자산" label="남편 투자자산 (평가액)" value={formatKRW(input.남편투자자산)} />
              <Row k="아내예금" label="아내 예금" value={formatKRW(input.아내예금)} />
              <Row k="아내공제회" label="아내 교직원공제회" value={formatKRW(input.아내공제회)} />
              <Row k="남편청약저축" label="남편 주택청약종합저축" value={formatKRW(input.남편청약저축)} />
              <div className={s.total}>
                <span>금융자산 합계</span>
                <b>{formatKRW(equity.현재금융자산)}</b>
              </div>
              <p className={s.note}>청약저축과 교직원공제회는 유지가 유리해 주거 투입액에서 제외합니다.</p>
            </section>

            <section className={s.panel}>
              <Heading tag="LIABILITIES" title="부채" />
              <div className={s.detail}>
                <span>
                  현재 부채
                  <InfoTip label="차량 할부 여부가 미확인이라 0으로 가정했습니다. 고객 확인 항목입니다." />
                </span>
                <b style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  0 원
                  <StatusBadge status="확인필요" />
                </b>
              </div>
              <Heading tag="WEDDING" title="결혼 자금" />
              <Row k="결혼비용" label="결혼 비용" value={formatKRW(input.결혼비용)} />
              <Row k="축의금" label="축의금 순수령" value={formatKRW(input.축의금)} />
              <Row k="양가증여" label="양가 증여 (혼인공제)" value={formatKRW(input.양가증여)} badge={<GiftBadge />} />
              <Row k="비상자금" label="비상자금 유보" value={formatKRW(input.비상자금)} />
              <div className={s.total}>
                <span>주거 투입 가능 자기자금</span>
                <b>{formatKRW(equity.합계)}</b>
              </div>
            </section>
          </div>

          <section className={s.panel}>
            <Heading tag="HOUSING MARKET" title="주거 시장 전제" />
            <div className={s.grid} style={{ gap: 0 }}>
              <div>
                <Row k="희망매매가" label="희망 아파트 매매가" value={formatKRW(input.희망매매가)} />
                <Row k="전세가율" label="서울 아파트 전세가율" value={formatPct(input.전세가율, 2)} />
                <Row k="전월세전환율" label="전월세전환율" value={formatPct(input.전월세전환율, 1)} />
              </div>
              <div>
                <Row k="전세대출금리" label="전세대출 금리" value={formatPct(input.전세대출금리, 2)} />
                <Row k="주담대금리" label="주담대 금리" value={formatPct(input.주담대금리, 2)} />
                <Row k="신용대출금리" label="신용대출 금리" value={formatPct(input.신용대출금리, 2)} />
              </div>
            </div>
          </section>
        </>
      )}

      {탭상태 === "생활비" && (
        <>
          <section className={s.panel}>
            <Heading tag="MONTHLY EXPENSES" title="결혼 후 월 생활비 — 12대 비목">
              <span className={s.badge}>{formatMan(생활비합계)}</span>
            </Heading>
            <div className={s.table}>
              <table>
                <thead>
                  <tr>
                    <th>비목</th>
                    <th>세부 항목</th>
                    <th>월 금액</th>
                    <th>성격</th>
                  </tr>
                </thead>
                <tbody>
                  {생활비항목.map((r) => (
                    <tr key={`${r.비목}-${r.세부}`}>
                      <td>{r.비목}</td>
                      <td>
                        {r.세부}
                        {r.메모 && <InfoTip label={r.메모} />}
                      </td>
                      <td>{formatKRW(r.월금액)}</td>
                      <td>{r.성격}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className={s.grid}>
            <section className={s.panel}>
              <Heading tag="BY TYPE" title="성격별 소계" />
              {(["고정", "변동", "비정기"] as const).map((t) => (
                <div className={s.detail} key={t}>
                  <span>{t === "비정기" ? "비정기 지출 월환산" : `${t} 지출`}</span>
                  <b>{formatKRW(생활비소계(t))}</b>
                </div>
              ))}
              <div className={s.total}>
                <span>월 합계</span>
                <b>{formatKRW(생활비합계)}</b>
              </div>
              <p className={s.note}>
                {input.시작연도}년 기준 · 주거비·자녀 양육비 별도 · 물가 {formatPct(input.물가상승률, 0)} 반영
              </p>
            </section>

            <section className={s.panel}>
              <Heading tag="BENCHMARK" title="가계동향 비교" />
              <div className={s.detail}>
                <span>
                  전체 가구 월평균 소비지출
                  <InfoTip
                    label="가계동향 2026년 2분기. 평균 가구원 약 2.2명이고 주거비를 포함한 값입니다."
                    sources={["S25"]}
                  />
                </span>
                <b>{formatKRW(가계동향전체가구월평균소비지출)}</b>
              </div>
              <div className={s.detail}>
                <span>이 가구 (주거비 제외)</span>
                <b>{formatKRW(생활비합계)}</b>
              </div>
              <div className={s.detail}>
                <span>차이</span>
                <b className={u.neg}>
                  +{formatKRW(생활비합계 - 가계동향전체가구월평균소비지출)} (
                  {formatPct(생활비합계 / 가계동향전체가구월평균소비지출 - 1)})
                </b>
              </div>
              <p className={s.note}>
                맞벌이 고소득 가구라 평균보다 높게 잡았습니다. 고객 가계부로 교체해야 할 추정치입니다.
              </p>
            </section>
          </div>
        </>
      )}

      {탭상태 === "자녀·육아휴직" && (
        <div className={s.grid}>
          <section className={s.panel}>
            <Heading tag="CHILDCARE COST" title="자녀 1인당 월 양육비">
              <span className={s.badge}>2023년 기준</span>
            </Heading>
            <div className={s.table}>
              <table>
                <thead>
                  <tr>
                    <th>만 나이</th>
                    <th>월 양육비</th>
                    <th>근거</th>
                  </tr>
                </thead>
                <tbody>
                  {월양육비.map((r) => (
                    <tr key={r.만나이}>
                      <td>{r.만나이}세</td>
                      <td>{formatKRW(r.금액)}</td>
                      <td>{r.근거}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={s.note}>
              연도별로 물가 {formatPct(input.물가상승률, 0)}를 얹습니다. 7세 이후는 6세 값을 그대로 씁니다.
            </p>
          </section>

          <section className={s.panel}>
            <Heading tag="PARENTAL LEAVE" title="출산·육아휴직 가정" />
            <Row k="첫째출생연도" label="첫째 출생 연도" value={`${input.첫째출생연도}년`} />
            <Row k="둘째출생연도" label="둘째 출생 연도" value={`${input.둘째출생연도}년`} />
            <Row k="출생월" label="출생 월" value={`${input.출생월}월`} />
            <p className={s.note} style={{ margin: "12px 0" }}>
              아내가 자녀마다 출산휴가 3개월 후 육아휴직 12개월을 씁니다. 출생 연도에 7개월, 다음 해에 5개월로
              나눠 반영합니다.
            </p>
            <Row k="육아휴직상한1_3" label="휴직수당 1~3개월" value={formatKRW(input.육아휴직상한1_3)} />
            <Row k="육아휴직상한4_6" label="휴직수당 4~6개월" value={formatKRW(input.육아휴직상한4_6)} />
            <Row k="육아휴직상한7이후" label="휴직수당 7개월~" value={formatKRW(input.육아휴직상한7이후)} />
            <Heading tag="BENEFITS" title="지원금" />
            <Row k="부모급여0세" label="부모급여 0세" value={formatKRW(input.부모급여0세)} />
            <Row k="부모급여1세" label="부모급여 1세" value={formatKRW(input.부모급여1세)} />
            <div className={s.detail}>
              <span>
                아동수당
                <InfoTip label="엑셀 v4 는 만 8세 미만 기준입니다. 2026년 4월부터 만 9세 미만으로 확대됐습니다." />
              </span>
              <b style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {formatKRW(input.아동수당)} <V5Badge title="만 9세 미만으로 확대" />
              </b>
            </div>
            <Row k="첫만남첫째" label="첫만남이용권 첫째" value={formatKRW(input.첫만남첫째)} />
            <Row k="첫만남둘째" label="첫만남이용권 둘째" value={formatKRW(input.첫만남둘째)} />
          </section>
        </div>
      )}

      <section className={s.panel}>
        <Heading tag="GOALS" title="고객이 선택한 재무목표">
          <span className={s.badge}>{선택목표.length}건</span>
        </Heading>
        {선택목표.length === 0 ? (
          <p className={s.note}>
            선택한 재무목표가 없습니다. 「고객 정보 수정」에서 목표를 체크하면 이 화면과 리포트에 함께 표시됩니다.
          </p>
        ) : (
          <div className={s.three}>
            {선택목표.map((goal, i) => (
              <div key={goal.id}>
                <span className={s.eyebrow}>{String(i + 1).padStart(2, "0")}</span>
                {/* A6: 확정/설계 중/미확정 장식 라벨을 없앴다. 계산 반영 여부와
                    미입력 안내는 아래에 그대로 남긴다. */}
                <h3 style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>{goalLabel(goal)}</h3>
                <p>
                  {goalTargetLabel(goal)} · 우선순위 {priorityLabel[goal.priority]}
                  <br />
                  {goalDetailText(goal)}
                  {반영전(goal) && (
                    <>
                      <br />
                      <b>목표 등록됨 · 현금흐름 반영 전</b>
                    </>
                  )}
                  <br />
                  <small style={{ color: "#97a3b4" }}>
                    금액 출처: {goal.source.label}
                    {goal.source.referenceDate ? ` (${goal.source.referenceDate} 기준)` : ""}
                  </small>
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={s.panel}>
        <Heading tag="TO CONFIRM" title="고객에게 확인해야 할 것">
          <span className={s.badge}>
            {Object.values(완료).filter(Boolean).length} / {고객확인항목.length}
          </span>
        </Heading>
        <div className={s.checks}>
          {고객확인항목.map((c) => (
            <label key={c.id} className={u.toggleRow} style={{ padding: "11px 0", borderBottom: "1px solid #f0f3f8" }}>
              <input
                type="checkbox"
                checked={!!완료[c.id]}
                onChange={(e) => updateClient(v => ({ ...v, informationChecks: { ...v.informationChecks, [c.id]: e.target.checked } }))}
              />
              <span style={{ flex: 1, textDecoration: 완료[c.id] ? "line-through" : undefined }}>
                {c.항목}
                <InfoTip label={c.이유} />
              </span>
              <small style={{ color: "#6e7580", fontSize: 10.5 }}>{c.id}</small>
            </label>
          ))}
        </div>
      </section>
    </>
  );
}
