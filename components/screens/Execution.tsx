import s from "../preview/preview.module.css";
import Button from "../ui/Button";
import Heading from "../ui/Heading";

const tasks: [string, string, string][] = [
  ["결혼 전", "결혼 비용과 비상자금 분리", "결혼 비용 5,000만원 · 비상자금 1,000만원"],
  ["주거 결정 전", "희망 지역·면적과 주거안 비교", "전세 · 반전세 · 월세 · 매수"],
  ["출산 계획 전", "육아휴직 기간과 소득 변화 확인", "첫째 2028년 · 둘째 2030년 가정"],
  ["정기 점검", "계획과 실제 현금흐름 비교", "소득 · 생활비 · 주거비 · 저축액"],
];

const reviewFields = ["월 실수령 소득", "실제 생활비", "실제 저축액"];

export default function Execution() {
  return (
    <>
      <section className={s.panel}>
        <Heading tag="YOUR ACTION PLAN" title="계획을 일상으로 옮기는 작은 단계">
          <span className={s.badge}>실행 전</span>
        </Heading>
        <div className={s.tasks}>
          {tasks.map(([when, title, desc], i) => (
            <div key={title}>
              <span>0{i + 1}</span>
              <div>
                <small className={s.eyebrow}>{when}</small>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
              <Button>완료 표시</Button>
            </div>
          ))}
        </div>
      </section>

      <div className={s.grid}>
        <section className={s.panel}>
          <Heading tag="MONTHLY REVIEW" title="이번 달 점검" />
          {reviewFields.map((t) => (
            <label key={t} className={s.review}>
              {t}
              <input readOnly placeholder="금액 입력 예정" />
              만원
            </label>
          ))}
          <Button primary>점검 내용 저장</Button>
        </section>

        <section className={s.panel}>
          <Heading tag="NEXT APPOINTMENT" title="다음 상담 일정" />
          <div className={s.appointment}>
            <span>아직 정해진 일정이 없어요</span>
            <h3>
              계획이 달라질 때,
              <br />
              함께 다시 살펴보세요.
            </h3>
            <p>
              이사, 소득 변화, 출산 등 중요한 변화에 맞춰
              <br />
              재무계획을 점검하는 공간입니다.
            </p>
            <Button>상담 일정 정하기</Button>
          </div>
        </section>
      </div>
    </>
  );
}
