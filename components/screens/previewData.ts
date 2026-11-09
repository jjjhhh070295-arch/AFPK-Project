/**
 * 화면 구성 메타데이터.
 * 메뉴 순서는 재무설계 6단계 순서와 같다 (SPEC 1장).
 */

export type ScreenKey =
  | 'chat' | 'info' | 'dashboard' | 'compare' | 'execution' | 'allocation' | 'report';

export type ScreenMeta = {
  /** `?step=` 변환과 React key 에 쓰는 안정된 식별자. 순서가 바뀌어도 그대로다. */
  키: ScreenKey;
  단계: number;
  이름: string;
  /** 사이드바 아이콘 kind */
  icon: number;
  제목: string;
  부제: string;
  eyebrow: string;
  단계설명: string;
};

export const steps: ScreenMeta[] = [
  {
    키: 'chat',
    단계: 1,
    이름: "AI 상담",
    icon: 2,
    제목: "고객과의 관계 정립",
    부제: "중요한 선택의 순간, 두 분의 이야기를 먼저 듣겠습니다.",
    eyebrow: "STEP 1 · RELATIONSHIP",
    단계설명: "상담 범위와 개인정보 원칙을 먼저 맞추고, 고객 개요를 정리합니다.",
  },
  {
    키: 'info',
    단계: 2,
    이름: "재무정보",
    icon: 1,
    제목: "목표 설정과 자료 수집",
    부제: "흩어져 있는 두 사람의 정보를 한곳에 모아보세요.",
    eyebrow: "STEP 2 · DATA",
    단계설명: "소득·자산·생활비·자녀 입력값과 재무목표 4개, 확인이 필요한 12항목입니다.",
  },
  {
    키: 'dashboard',
    단계: 3,
    이름: "재무진단",
    icon: 0,
    제목: "재무상태 분석과 평가",
    부제: "두 사람의 오늘을 살펴보고, 함께할 내일을 준비해요.",
    eyebrow: "STEP 3 · DIAGNOSIS",
    단계설명: "결혼 시점 자기자금을 산출하고 목표의 현실성을 점검합니다.",
  },
  {
    키: 'compare',
    단계: 4,
    이름: "주거안 비교",
    icon: 3,
    제목: "설계안 수립과 제시",
    부제: "우리의 생활과 목표에 맞는 주거 방식을 살펴보세요.",
    eyebrow: "STEP 4 · PLAN",
    단계설명: "주거안 4개와 10년 현금흐름, 개선안·노후 시나리오를 비교합니다.",
  },
  {
    키: 'execution',
    단계: 5,
    이름: "실행·점검",
    icon: 4,
    제목: "설계안 실행",
    부제: "작은 실천을 쌓아, 계획한 내일에 가까워지세요.",
    eyebrow: "STEP 5 · ACTION",
    단계설명: "선택한 설계안을 언제 무엇부터 할지 타임라인으로 옮깁니다.",
  },
  {
    키: 'allocation',
    단계: 5,
    이름: "자산배분",
    icon: 0,
    제목: "목표별 자산배분",
    부제: "월 여유자금을 목표에 나누고, 투자 비중을 정합니다.",
    eyebrow: "STEP 5 · ALLOCATION",
    단계설명: "비상자금·연금·내 집 마련에 월 금액을 나누고, 남은 일반 투자금의 안전/투자 비중과 포트폴리오를 정합니다.",
  },
  {
    키: 'report',
    단계: 6,
    이름: "내 리포트",
    icon: 5,
    제목: "설계안 점검",
    부제: "두 사람의 목표와 계획을 한 장의 이야기로 정리합니다.",
    eyebrow: "STEP 6 · REVIEW",
    단계설명: "점검 주기와 변경 트리거를 정하고 전체 내용을 리포트로 정리합니다.",
  },
];

export const tabs = steps.map((s) => s.이름);

/** 시나리오 막대·라인 색 — 화면 전체에서 같은 색을 쓴다. */
export const scenarioColors: Record<string, string> = {
  전세: "#647591",
  반전세: "#3269ed",
  월세: "#4a7d79",
  매수: "#8a7054",
};

export const scenarioTags: Record<string, string> = {
  전세: "보증금 중심 · SGI + 신용대출",
  반전세: "보증금 3억 + 월세 · HUG",
  월세: "대출 없는 구조",
  매수: "장기 목표 · 주담대",
};

export const scenarioNotes: Record<string, string> = {
  전세: "신용대출 상환 부담을 함께 확인",
  반전세: "보증금 갱신 시점의 지출 확인",
  월세: "매월 임차료와 장기 저축 비교",
  매수: "자기자금 부족분이 해소되지 않는 구조",
};
