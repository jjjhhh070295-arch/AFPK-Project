import s from "../preview/preview.module.css";
import Icon from "../ui/Icon";
import Button from "../ui/Button";
import Heading from "../ui/Heading";
import { plans } from "./previewData";

const longTerm: [string, string, string][] = [
  ["01", "가족의 변화", "2028년·2030년 출산과 육아휴직 가정"],
  ["02", "주거비의 변화", "임대차 갱신 시 보증금·월세 증액"],
  ["03", "남는 자금의 변화", "연도별 소득·지출과 누적 여유자금"],
];

export default function Compare() {
  return (
    <>
      <div className={s.compareTitle}>
        <div>
          <span className={s.eyebrow}>FIND YOUR BALANCE</span>
          <h2>같은 출발점, 다른 주거 계획.</h2>
          <p>월 부담과 미래 계획을 나란히 놓고 살펴보세요.</p>
        </div>
        <Button>비교 조건 변경 ⌄</Button>
      </div>

      <div className={s.plans}>
        {plans.map((p, i) => (
          <section key={p.name} className={`${s.panel} ${i === 1 ? s.selected : ""}`}>
            <span className={s.planTag}>{p.tag}</span>
            <Icon kind={3} size={32} />
            <h2>{p.name}</h2>
            <p className={s.muted}>결혼 첫해 월 주거비·상환</p>
            <div className={s.planPrice}>
              {p.price}
              <small>만원</small>
            </div>
            {(
              [
                ["보증금 / 가격", p.deposit],
                ["대출 예시액", p.loan],
                ["월 여유금액", p.spare],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div className={s.detail} key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
            <p className={s.planNote}>{p.note}</p>
            <Button primary={i === 1}>
              이 계획 살펴보기 <Icon kind={8} size={15} />
            </Button>
          </section>
        ))}
      </div>

      <section className={s.panel}>
        <Heading tag="LONG-TERM VIEW" title="10년의 계획에서 함께 볼 항목" />
        <div className={s.three}>
          {longTerm.map(([n, t, d]) => (
            <div key={n}>
              <span className={s.eyebrow}>{n}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
        <p className={s.note}>
          첨부 현금흐름표를 반올림한 예시값입니다. 금융기관 대출 승인·추천 결과가 아니며 이 화면에서는 계산하지
          않습니다.
        </p>
      </section>
    </>
  );
}
