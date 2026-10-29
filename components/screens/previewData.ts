/**
 * Phase 1 단계의 임시 시드 데이터.
 * Phase 2에서 `lib/data/` + `lib/calc/` 의 계산 결과로 교체된다.
 */

export const tabs = ["재무진단", "재무정보", "AI 상담", "주거안 비교", "실행·점검", "내 리포트"];

export const assets: string[][] = [
  ["남편 예금", "6,000만원", "사용 가능"],
  ["남편 투자자산", "4,000만원", "평가액"],
  ["아내 예금", "1,500만원", "사용 가능"],
  ["교직원공제회", "2,500만원", "유지 예정"],
  ["주택청약종합저축", "200만원", "유지 예정"],
];

export type Plan = {
  name: string;
  tag: string;
  price: string;
  deposit: string;
  loan: string;
  spare: string;
  note: string;
  color: string;
  width: string;
};

export const plans: Plan[] = [
  {
    name: "전세",
    tag: "보증금 중심",
    price: "367.2",
    deposit: "7억 1,288만원",
    loan: "5억 9,542만원",
    spare: "2.2만원",
    note: "신용대출 상환 부담을 함께 확인",
    color: "#8197bb",
    width: "92%",
  },
  {
    name: "반전세",
    tag: "비교 중인 예시안",
    price: "227.9",
    deposit: "3억원",
    loan: "1억 8,254만원",
    spare: "141.5만원",
    note: "보증금 갱신 시점의 지출 확인",
    color: "#3269ed",
    width: "57%",
  },
  {
    name: "월세",
    tag: "대출 없는 구조",
    price: "233.2",
    deposit: "1억 1,746만원",
    loan: "0원",
    spare: "136.2만원",
    note: "매월 임차료와 장기 저축 비교",
    color: "#63a8a3",
    width: "58%",
  },
  {
    name: "매수",
    tag: "장기 목표",
    price: "241.5",
    deposit: "14억원 · 매매가",
    loan: "약 4억 6,785만원",
    spare: "추가 자금 확인",
    note: "자료상 미해결 부족분 약 8.6억원",
    color: "#c6a179",
    width: "60%",
  },
];

export const screenSubtitles = [
  "두 사람의 오늘을 살펴보고, 함께할 내일을 준비해요.",
  "흩어져 있는 두 사람의 정보를 한곳에 모아보세요.",
  "중요한 선택의 순간, 두 분의 이야기를 먼저 듣겠습니다.",
  "우리의 생활과 목표에 맞는 주거 방식을 살펴보세요.",
  "작은 실천을 쌓아, 계획한 내일에 가까워지세요.",
  "두 사람의 목표와 계획을 한 장의 이야기로 정리합니다.",
];
