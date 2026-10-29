import s from "../preview/preview.module.css";
import Icon from "../ui/Icon";
import Heading from "../ui/Heading";
import { plans } from "./previewData";

const metrics: [string, string, string, string][] = [
  ["현재 금융자산", "1억 4,200", "만원", "예금·투자·청약·공제회 합계"],
  ["주거 투입 가능 자기자금", "1억 1,746", "만원", "결혼 시점 · 첨부 자료 예시"],
  ["결혼 후 월 생활비", "359", "만원", "2027년 · 주거비·자녀비 제외"],
  ["희망 주택 가격", "14", "억원", "희망 지역·면적 추가 확인"],
];

const timeline: [string, string, string][] = [
  ["2027.04", "결혼 & 신혼집", "결혼 비용 5,000만원"],
  ["2028", "첫째 출산", "육아휴직 12개월 가정"],
  ["2030", "둘째 출산", "소득·양육비 변화 점검"],
  ["2036", "10년 후 우리", "주거·자산 계획 재점검"],
];

const checks = [
  "희망 주거 지역과 면적",
  "남편 퇴직연금 DB·DC 유형",
  "보험 계약과 차량 할부",
  "출산 시점과 육아휴직 계획",
];

export default function Dashboard({ go }: { go: (n: number) => void }) {
  return (
    <>
      <section className={s.hero}>
        <div>
          <span className={s.heroTag}>OUR NEXT CHAPTER</span>
          <h2>
            둘의 시작을,
            <br />
            하나의 계획으로.
          </h2>
          <p>
            결혼부터 첫 집, 그리고 자녀 계획까지.
            <br />
            우리의 내일에 맞는 재무계획을 그려보세요.
          </p>
          <button onClick={() => go(3)}>
            주거안 비교하기 <Icon kind={8} size={17} />
          </button>
        </div>
        <div className={s.art} aria-hidden="true">
          <div className={s.orbit} />
          <div className={s.houseCard}>
            <span>우리의 첫 집</span>
            <Icon kind={3} size={77} />
            <small>HOME, TOGETHER</small>
          </div>
          <div className={s.floatOne}>
            <i />
            결혼까지 <b>6개월</b>
          </div>
          <div className={s.floatTwo}>
            <Icon kind={7} />두 사람의 미래 계획
          </div>
        </div>
      </section>

      <section className={s.metrics}>
        {metrics.map(([label, value, unit, note], i) => (
          <article className={s.metric} key={label}>
            <div>
              {label}
              <span>0{i + 1}</span>
            </div>
            <strong>
              {value}
              <small>{unit}</small>
            </strong>
            <p>{note}</p>
          </article>
        ))}
      </section>

      <div className={s.grid}>
        <section className={s.panel}>
          <Heading tag="LIFE TIMELINE" title="앞으로의 중요한 순간들">
            <span className={s.muted}>페르소나 계획</span>
          </Heading>
          <div className={s.timeline}>
            {timeline.map(([date, title, desc], i) => (
              <div key={date}>
                <span className={s.timeIcon}>
                  <Icon kind={i === 0 ? 3 : i === 3 ? 6 : 7} />
                </span>
                <time>{date}</time>
                <b>{title}</b>
                <small>{desc}</small>
              </div>
            ))}
          </div>
          <p className={s.note}>출산 시점과 육아휴직 기간은 상담에서 확인할 가정입니다.</p>
        </section>

        <section className={`${s.panel} ${s.aiCard}`}>
          <span className={s.aiLabel}>
            <Icon kind={6} /> LIFEPLAN AI
          </span>
          <h2>
            좋은 계획은
            <br />
            좋은 질문에서 시작해요.
          </h2>
          <p>
            첫 집을 선택할 때 두 분이
            <br />
            가장 중요하게 생각하는 것은 무엇인가요?
          </p>
          <div className={s.chips}>
            <span>월 부담</span>
            <span>주거 안정</span>
            <span>미래 자산</span>
          </div>
          <button className={s.link} onClick={() => go(2)}>
            상담 화면 보기 <Icon kind={8} size={16} />
          </button>
        </section>
      </div>

      <div className={s.grid}>
        <section className={s.panel}>
          <Heading tag="HOUSING PLAN" title="첫 집, 네 가지 선택지">
            <button onClick={() => go(3)} className={s.link}>
              전체 비교 <Icon kind={8} size={16} />
            </button>
          </Heading>
          <div className={s.chartCaption}>
            <span>결혼 첫해 월 주거비·상환액</span>
            <span>단위: 만원 / 월</span>
          </div>
          <div className={s.bars}>
            {plans.map((p) => (
              <div key={p.name}>
                <b>{p.name}</b>
                <div>
                  <span style={{ width: p.width, background: p.color }} />
                </div>
                <strong>{p.price}</strong>
              </div>
            ))}
          </div>
          <p className={s.note}>
            첨부 현금흐름표의 정적 예시값입니다. 매수안은 부족 자금이 해소되지 않은 상태입니다.
          </p>
        </section>

        <section className={s.panel}>
          <Heading tag="NEXT CHECK" title="상담 전 확인할 것">
            <span className={s.badge}>4</span>
          </Heading>
          <div className={s.checks}>
            {checks.map((v) => (
              <div key={v}>
                <i />
                <span>{v}</span>
                <small>확인 필요</small>
              </div>
            ))}
          </div>
          <button className={s.link} onClick={() => go(1)}>
            재무정보 확인하기 <Icon kind={8} size={16} />
          </button>
        </section>
      </div>
    </>
  );
}
