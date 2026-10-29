import s from "../preview/preview.module.css";
import Icon from "../ui/Icon";
import Button from "../ui/Button";
import Heading from "../ui/Heading";

const context: [string, string][] = [
  ["상담 목표", "신혼집과 출산 계획"],
  ["결혼까지", "6개월"],
  ["예정 결혼 비용", "5,000만원"],
  ["비상자금 유보", "1,000만원"],
  ["양가 증여", "3,000만원"],
];

export default function Chat() {
  return (
    <div className={s.chatGrid}>
      <section className={`${s.panel} ${s.chat}`}>
        <Heading tag="AI CONSULTATION" title="함께 그리는 재무계획">
          <span className={s.badge}>예시 대화</span>
        </Heading>
        <div className={s.chatDate}>상담 시작 · 결혼과 주거 계획</div>
        <div className={s.userMessage}>
          6개월 뒤 결혼을 앞두고 있어요. 집도 마련하고 아이도 둘 낳고 싶은데, 어떤 순서로 준비하면 좋을까요?
        </div>
        <div className={s.aiMessage}>
          <span className={s.aiLabel}>
            <Icon kind={6} /> 라이프플랜 AI
          </span>
          <p>
            두 분의 결혼과 새 출발을 함께 준비해볼게요. 먼저 결혼 비용과 비상자금을 구분하고, 주거 방식별 월 부담을
            비교하는 흐름으로 상담을 진행합니다.
          </p>
          <p>
            원하시는 집을 고를 때 <b>꼭 유지하고 싶은 조건</b>이 있나요?
          </p>
          <div className={s.chips}>
            <span>출퇴근 거리</span>
            <span>희망 지역</span>
            <span>집의 크기</span>
          </div>
        </div>
        <div className={s.composer}>
          <textarea
            readOnly
            aria-label="상담 메시지 미리보기"
            placeholder="궁금한 점이나 두 분의 계획을 이야기해주세요."
          />
          <div>
            <span>예시 화면 · 메시지는 전송되지 않습니다</span>
            <Button primary>↑</Button>
          </div>
        </div>
      </section>

      <aside className={s.panel}>
        <Heading tag="YOUR CONTEXT" title="현재 상담 정보" />
        <div className={s.profileIcon}>
          <Icon kind={7} size={29} />
        </div>
        <h3>결혼을 준비하는 맞벌이 커플</h3>
        <p className={s.muted}>32세 직장인 · 31세 교사</p>
        {context.map(([k, v]) => (
          <div className={s.detail} key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </div>
        ))}
        <div className={s.soft}>
          다음 질문
          <br />
          <b>출산 후 육아휴직은 어떻게 계획하고 계신가요?</b>
        </div>
      </aside>
    </div>
  );
}
