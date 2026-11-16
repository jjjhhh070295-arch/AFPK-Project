"use client";
import { useId } from "react";

import { assumptionOf, type PersonaInput } from "../../lib/data/persona";
import { formatKRW, formatPct } from "../../lib/format";
import { usePlan } from "../PlanContext";
import s from "../preview/preview.module.css";
import u from "../ui/ui.module.css";
import Heading from "../ui/Heading";
import InfoTip from "../ui/InfoTip";
import { StatusBadge } from "../ui/Badges";
import MoneyInput from "../ui/MoneyInput";
import GiftWarning, { GiftBadge } from "../ui/GiftWarning";

type 필드 = {
  key: keyof PersonaInput;
  label: string;
  min: number;
  max: number;
  step: number;
  /** 화면 표기 */
  fmt: (v: number) => string;
  도움말: string;
  /** 슬라이더 범위를 넘는 금액도 그대로 쓰도록 숫자 입력을 함께 둔다 */
  숫자입력?: boolean;
};

// A5: 「남편 세전 연봉」 슬라이더는 `IncomeAdjust` 로 옮겼다 —
// 솔로는 본인, 부부는 합산을 기본으로 두고 각자 상세 조정을 따로 제공한다.
const 필드들: 필드[] = [
  {
    key: "결혼비용",
    label: "결혼 비용",
    min: 0,
    max: 150_000_000,
    step: 5_000_000,
    fmt: (v) => formatKRW(v),
    도움말: "예식·예물·혼수·여행 합계. 줄이면 그만큼 주거 자기자금이 늘어납니다.",
  },
  {
    key: "양가증여",
    label: "양가 증여",
    min: 0,
    // 비과세 한도(3억) 위로도 움직일 수 있게 둔다 — 넘기면 증여세 경고가 뜬다
    max: 500_000_000,
    step: 10_000_000,
    fmt: (v) => formatKRW(v),
    도움말: "부부 합산 비과세 한도는 3억 원입니다(직계존속 기본공제 5,000만 + 혼인공제 1억, 1인당 1.5억). 넘기면 초과분에 증여세가 붙습니다.",
  },
  {
    key: "첫째출생연도",
    label: "첫째 출생 연도",
    min: 2027,
    max: 2036,
    step: 1,
    fmt: (v) => `${v}년`,
    도움말: "출산 연도에 아내 육아휴직 7개월, 다음 해 5개월이 반영됩니다.",
  },
  {
    key: "둘째출생연도",
    label: "둘째 출생 연도",
    min: 2027,
    max: 2036,
    step: 1,
    fmt: (v) => `${v}년`,
    도움말: "두 자녀의 휴직·양육비가 겹치는 해가 현금흐름의 최저점이 됩니다.",
  },
  {
    key: "희망매매가",
    label: "희망 주택 가격",
    min: 500_000_000,
    max: 2_000_000_000,
    step: 50_000_000,
    fmt: (v) => formatKRW(v),
    도움말: "전세가는 이 금액에 전세가율을 곱해 구합니다. 매수안의 한도에도 영향을 줍니다.",
    // 실거래가로 적용한 금액은 슬라이더 범위를 넘을 수 있다. 자르지 않고 숫자로 입력한다.
    숫자입력: true,
  },
];

function Slider({ f }: { f: 필드 }) {
  const { input, setInput, client } = usePlan();
  const id = useId();
  const v = input[f.key] as number;
  const 기본 = client.initialInput[f.key] as number;
  const 변경됨 = v !== 기본;
  const a = assumptionOf(f.key);

  return (
    <div className={u.slider}>
      <div>
        <label htmlFor={id}>
          {f.label}
          <InfoTip label={f.도움말} cell={a?.cell} />
          {a && <StatusBadge status={a.status} />}
          {f.key === "양가증여" && <GiftBadge />}
        </label>
        <b className={변경됨 ? u.neg : undefined}>{f.fmt(v)}</b>
      </div>
      <input
        id={id}
        type="range"
        min={f.key === "첫째출생연도" ? input.시작연도 : f.key === "둘째출생연도" ? input.첫째출생연도 : Math.min(f.min, v)}
        max={f.key === "첫째출생연도" ? input.둘째출생연도 : Math.max(f.max, v)}
        step={f.step}
        value={v}
        onChange={(e) => setInput({ [f.key]: Number(e.target.value) } as Partial<PersonaInput>)}
      />
      {f.숫자입력 && (
        <MoneyInput
          label="직접 입력"
          value={v}
          onChange={(금액: number | null) => {
            if (금액 !== null && 금액 > 0) setInput({ [f.key]: 금액 } as Partial<PersonaInput>);
          }}
          hint="슬라이더 범위를 넘는 금액도 그대로 씁니다."
        />
      )}
      {변경됨 && (
        <small style={{ fontSize: 11, color: "#90641b", fontWeight: 600 }}>
          등록 시 입력값 {f.fmt(기본)} 에서 변경됨
        </small>
      )}
    </div>
  );
}

/** 투자수익률·대환 금리처럼 비율로 다루는 입력 */
function RateSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  도움말,
  기본값,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  도움말: string;
  기본값: number;
}) {
  const id = useId();
  const 변경됨 = Math.abs(value - 기본값) > 1e-9;
  return (
    <div className={u.slider}>
      <div>
        <label htmlFor={id}>
          {label}
          <InfoTip label={도움말} />
          <StatusBadge status="가정" />
        </label>
        <b className={변경됨 ? u.neg : undefined}>{formatPct(value, 2)}</b>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {변경됨 && (
        <small style={{ fontSize: 11, color: "#90641b", fontWeight: 600 }}>
          기본값 {formatPct(기본값, 2)} 에서 변경됨
        </small>
      )}
    </div>
  );
}

/**
 * 2단계 화면 상단의 가정값 조정 패널.
 * 여기서 바꾼 값은 Context 를 통해 3~6단계 전체에 즉시 반영된다.
 */
export default function AssumptionPanel() {
  const { changed, reset, 투자수익률, set투자수익률, client } = usePlan();
  const 변경수 = changed.length;
  const 보이는 = 필드들.filter(f => {
    if (f.key === "결혼비용" || f.key === "양가증여") return client.household.marriage !== null;
    if (f.key === "첫째출생연도" || f.key === "둘째출생연도") return client.household.children.length > 0 || client.input.자녀수 > 0;
    return true;
  });
  const 절반 = Math.ceil(보이는.length / 2);

  return (
    <section className={s.panel}>
      <Heading tag="WHAT IF" title="가정값을 바꿔보기">
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {변경수 > 0 && <span className={s.badge}>{변경수}개 변경됨</span>}
          <button type="button" className={s.button} onClick={reset} >
            등록 시 입력값으로 되돌리기
          </button>
        </div>
      </Heading>

      <p className={s.note} style={{ marginBottom: 18 }}>
        값을 바꾸면 3~6단계의 모든 화면이 즉시 다시 계산됩니다. 등록 시 입력값과 다른 값은 주황색으로 표시합니다.
      </p>

      <div className={s.grid} style={{ gap: "0 36px" }}>
        <div>
          {보이는.slice(0, 절반).map((f) => (
            <Slider key={f.key} f={f} />
          ))}
          <RateSlider
            label="투자 수익률 — 명목 (노후 시나리오)"
            value={투자수익률}
            min={0}
            max={0.1}
            step={0.005}
            onChange={set투자수익률}
            기본값={0.03}
            도움말="노후 적립액을 굴릴 때 쓰는 가정 수익률입니다. 명목 기준이라 물가 2% 를 빼면 실질 수익률이 됩니다 (예: 명목 3% → 실질 약 1%). 수익을 보장하지 않습니다."
          />
        </div>
        <div>
          {보이는.slice(절반).map((f) => (
            <Slider key={f.key} f={f} />
          ))}
          {/* A7·D4: 신생아 특례 대환 금리 슬라이더를 없앴다. */}
        </div>
      </div>

      <GiftWarning />
    </section>
  );
}
