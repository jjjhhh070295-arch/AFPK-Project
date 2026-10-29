import s from "../preview/preview.module.css";
import Icon from "../ui/Icon";
import Button from "../ui/Button";

const sections: [string, string, string][] = [
  [
    "01",
    "고객 상황과 목표",
    "6개월 뒤 결혼을 앞둔 맞벌이 커플. 결혼 비용 5,000만원과 희망 주택 가격 14억원을 바탕으로 주거 대안을 비교합니다.",
  ],
  [
    "02",
    "현재 재무 현황",
    "금융자산 1억 4,200만원. 결혼 시점 주거 투입 가능 자기자금은 첨부 자료 기준 약 1억 1,746만원입니다.",
  ],
  [
    "03",
    "선택한 주거 계획",
    "계획 선택 전입니다. 전세·반전세·월세·매수의 비교 내용과 선택 이유가 이곳에 정리됩니다.",
  ],
  ["04", "실행과 점검", "목표별 준비 금액, 실행 순서, 다음 상담 일정 및 점검 결과를 정리하는 영역입니다."],
  [
    "05",
    "계산 가정과 참고자료",
    "첨부 페르소나 현금흐름표 v3를 기준으로 구성한 정적 화면 시안입니다. 출산·휴직 일정과 주거 조건은 추가 확인 대상입니다.",
  ],
];

export default function Report() {
  return (
    <>
      <div className={s.actions}>
        <span>상담 결과가 정리되는 리포트 레이아웃입니다.</span>
        <Button primary>
          리포트 다운로드 <Icon kind={5} size={16} />
        </Button>
      </div>

      <article className={s.report}>
        <header>
          <span className={s.eyebrow}>LIFEPLAN AI · FINANCIAL PLAN</span>
          <span>PERSONA 01</span>
        </header>
        <h2>
          우리의 새로운 시작을 위한
          <br />
          생애주기 재무설계
        </h2>
        <p>결혼 준비기 · 맞벌이 커플 · 2026.10.28 기준 자료</p>
        <div className={s.reportSummary}>
          <Icon kind={7} size={32} />
          <div>
            <b>32세 직장인 & 31세 교사</b>
            <p>결혼 · 첫 집 마련 · 두 자녀 계획</p>
          </div>
        </div>
        {sections.map(([n, t, d]) => (
          <section key={n}>
            <span>{n}</span>
            <div>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          </section>
        ))}
        <footer>
          라이프플랜 AI <span>화면 시안 · 확정 상담 리포트 아님</span>
        </footer>
      </article>
    </>
  );
}
