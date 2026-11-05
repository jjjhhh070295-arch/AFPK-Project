/** 금액 표기 유틸. 화면의 모든 금액은 이 함수를 거친다. */

/**
 * 원 단위 금액을 "1억 1,746만 원" 형식으로 바꾼다.
 * 만 원 미만은 버린다(엑셀 대조 허용 오차와 같은 단위).
 */
export function formatKRW(원: number, opts: { 단위생략?: boolean } = {}): string {
  const 접미 = opts.단위생략 ? "" : " 원";
  const 음수 = 원 < 0;
  const v = Math.round(Math.abs(원) / 10_000); // 만 원 단위
  if (v === 0) return `0${접미}`;

  const 억 = Math.floor(v / 10_000);
  const 만 = v % 10_000;
  const parts: string[] = [];
  if (억 > 0) parts.push(`${억.toLocaleString("ko-KR")}억`);
  if (만 > 0) parts.push(`${만.toLocaleString("ko-KR")}만`);
  return `${음수 ? "−" : ""}${parts.join(" ")}${접미}`;
}

/** "367.2만 원" 처럼 만 원 단위 소수 한 자리로 — 월 단위 금액에 쓴다. */
export function formatMan(원: number, 소수 = 1): string {
  const v = 원 / 10_000;
  return `${v.toFixed(소수)}만 원`;
}

/** "14억 원" 처럼 억 단위로 — 큰 금액의 요약 표기에 쓴다. */
export function formatEok(원: number, 소수 = 1): string {
  const v = 원 / 100_000_000;
  const s = Number.isInteger(v) ? String(v) : v.toFixed(소수);
  return `${s}억 원`;
}

/** 비율 → "52.9%" */
export function formatPct(비율: number, 소수 = 1): string {
  return `${(비율 * 100).toFixed(소수)}%`;
}

/**
 * 장기 금액 표기 — 2026년 실질 가치를 앞에, 명목을 괄호에 둔다.
 * 2054~2084년 금액을 명목으로만 보면 물가 때문에 과대해 보인다.
 */
export function formatReal(실질: number, 명목: number): string {
  return `${formatKRW(실질)} (명목 ${formatKRW(명목)})`;
}

/** 금액을 지표 카드용으로 쪼갠다: { value: "1억 1,746", unit: "만 원" } */
export function splitKRW(원: number): { value: string; unit: string } {
  const full = formatKRW(원, { 단위생략: true });
  return { value: full, unit: " 원" };
}
