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

// ---------------------------------------------------------------------------
// 조사
// ---------------------------------------------------------------------------

/**
 * 마지막 글자에 받침이 있는지.
 *
 * 한글 음절(가 ~ 힣)은 `(초성, 중성, 종성)` 을 한 코드포인트에 담는다.
 * `(코드 − 0xAC00) % 28` 이 종성 번호이고 0 이면 받침이 없다.
 * 숫자로 끝나면 읽는 소리를 기준으로 본다 (0·1·3·6·7·8 은 받침 있음).
 * 판단할 수 없으면 받침이 있다고 본다 — 「과·이·으로」가 덜 어색하다.
 */
export function 받침있나(말: string): boolean {
  const 글자 = 말.trim().replace(/[)\]}’”"'.]+$/, '').slice(-1);
  if (글자 === '') return true;
  const 코드 = 글자.charCodeAt(0);
  if (코드 >= 0xac00 && 코드 <= 0xd7a3) return (코드 - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(글자)) return ['0', '1', '3', '6', '7', '8'].includes(글자);
  return true;
}

/**
 * 받침에 맞는 조사를 붙인다.
 *
 * ```ts
 * 조사('양육비', '이', '가')  // '양육비가'
 * 조사('신용대출', '이', '가') // '신용대출이'
 * ```
 */
export function 조사(말: string, 받침있을때: string, 받침없을때: string): string {
  return `${말}${받침있나(말) ? 받침있을때 : 받침없을때}`;
}

/** 여러 말을 「과/와」로 잇는다. 마지막 말의 받침을 보고 고른다. */
export function 와과이어붙이기(말들: string[]): string {
  return 말들.reduce((앞, 뒤) => `${조사(앞, '과', '와')} ${뒤}`);
}

// ---------------------------------------------------------------------------
// 강조 표기
// ---------------------------------------------------------------------------

export type 글조각 = { 글: string; 강조: boolean };

/**
 * `**강조**` 표기를 조각으로 나눈다.
 *
 * 왜 필요한가: 답변 문구(규칙 기반·FAQ·AI)에 `**매달 79.8만 원**` 같은 마크다운
 * 강조가 섞인다. 화면이 그대로 출력하면 **별표가 그대로 보인다** — 실제로 상담
 * 화면과 AI 답변에서 그렇게 보였다. Gemini 응답에도 마크다운이 섞여 온다.
 *
 * 렌더러는 `강조 === true` 인 조각을 `<strong>` 으로 감싼다. 짝이 맞지 않는 `**`
 * 는 **그냥 지운다** — 사용자에게 별표를 보여 주지 않는다.
 */
export function 강조조각(글: string): 글조각[] {
  const 원문 = 글 ?? '';
  const out: 글조각[] = [];
  let 남은 = 원문;
  while (남은.length > 0) {
    const 시작 = 남은.indexOf('**');
    if (시작 < 0) {
      out.push({ 글: 남은, 강조: false });
      break;
    }
    if (시작 > 0) out.push({ 글: 남은.slice(0, 시작), 강조: false });
    const 끝 = 남은.indexOf('**', 시작 + 2);
    if (끝 < 0) {
      // 짝이 없는 `**` — 표기만 버리고 글은 남긴다.
      const 꼬리 = 남은.slice(시작 + 2);
      if (꼬리) out.push({ 글: 꼬리, 강조: false });
      break;
    }
    const 안 = 남은.slice(시작 + 2, 끝);
    if (안) out.push({ 글: 안, 강조: true });
    남은 = 남은.slice(끝 + 2);
  }
  return out.filter(조각 => 조각.글 !== '');
}

/** 강조 표기를 떼고 사용자가 보는 글만 남긴다. 테스트·검증에 쓴다. */
export function 강조뗀글(글: string): string {
  return 강조조각(글)
    .map(조각 => 조각.글)
    .join('');
}
