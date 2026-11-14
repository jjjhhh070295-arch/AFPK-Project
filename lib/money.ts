/**
 * 만원 단위 입력·표시 계약 (로드맵 E4·E7 · 10쪽 표).
 *
 * 왜 필요한가: 화면은 만원으로 쓰고 저장은 정수 원으로 한다. 지금까지 각 입력칸이
 * 제 나름대로 원 단위 숫자를 받았고, 양육비 입력칸은 `step=10000` 이라 **80.7만원
 * (807,000원)이 저장되지 않았다**(로드맵 2쪽에서 재현한 결함).
 *
 * 계약
 * | 입력/표시 | 내부 저장 |
 * |---|---|
 * | 연봉 5,000 (만원·연) | 50,000,000원 |
 * | 양육비 80.7 (만원·월) | 807,000원 — 소수 허용, 1만원 배수 제약 없음 |
 * | 미입력 / 0 / 잘못된 문자열 | `null` / `0` / 오류 — **세 경우를 구분한다** |
 *
 * - 반올림은 **표시 단계에서만** 한다. 저장값은 정수 원이다.
 * - 음수·문자·무한대는 막는다. 숫자 변환 실패를 0 으로 만들지 않는다.
 */

/** 만원 → 원. 소수 네 자리(=1원)까지 정확히 환산한다. */
export function 만원을원으로(만원: number): number {
  // 0.1 * 10000 = 1000.0000000000001 같은 부동소수 오차를 없애려고 반올림한다.
  return Math.round(만원 * 10_000);
}

/** 원 → 만원. 표시용이므로 반올림하지 않는다. */
export function 원을만원으로(원: number): number {
  return 원 / 10_000;
}

export type 금액파싱 =
  | { 상태: '미입력'; 값: null }
  | { 상태: '정상'; 값: number }
  | { 상태: '오류'; 값: null; 사유: string };

export type 금액파싱옵션 = {
  /** 음수를 허용할지 (기본 false) */
  음수허용?: boolean;
  /** 허용 상한 (원). 기본 1,000조 */
  최대?: number;
};

const 기본최대 = 1_000_000_000_000_000;

/**
 * 만원 단위 입력 문자열을 원으로 바꾼다.
 *
 * - `''`·공백 → 미입력(null). **0 이 아니다.**
 * - `'0'` → 0 (무소득·무자산)
 * - `'80.7'` → 807,000
 * - `'1,000'` → 10,000,000 (쉼표 허용)
 * - `'abc'`·`'Infinity'`·`'-5'`(기본) → 오류
 */
export function 만원파싱(raw: string, opts: 금액파싱옵션 = {}): 금액파싱 {
  // 공백은 앞뒤만 떼고 **안쪽 공백은 남긴다** — '1 2' 를 12 로 읽으면 안 된다.
  const 글 = (raw ?? '').trim().replace(/,/g, '');
  if (글 === '') return { 상태: '미입력', 값: null };
  // 숫자 모양만 받는다 — 'Infinity', '1e9', '1 2' 를 거른다.
  if (!/^-?\d*\.?\d*$/.test(글) || 글 === '-' || 글 === '.' || 글 === '-.') {
    return { 상태: '오류', 값: null, 사유: '숫자만 입력해 주세요.' };
  }
  const 만원 = Number(글);
  if (!Number.isFinite(만원)) return { 상태: '오류', 값: null, 사유: '숫자만 입력해 주세요.' };
  if (만원 < 0 && !opts.음수허용) return { 상태: '오류', 값: null, 사유: '0 이상으로 입력해 주세요.' };
  const 원 = 만원을원으로(만원);
  const 최대 = opts.최대 ?? 기본최대;
  if (Math.abs(원) > 최대) return { 상태: '오류', 값: null, 사유: `${원을만원으로(최대).toLocaleString('ko-KR')}만원 이하로 입력해 주세요.` };
  return { 상태: '정상', 값: 원 };
}

/** 저장된 원 금액을 입력칸 문자열로. null 은 빈칸이다. */
export function 만원표시(원: number | null): string {
  if (원 === null || 원 === undefined || !Number.isFinite(원)) return '';
  const 만원 = 원을만원으로(원);
  // 1만원 미만의 끝자리가 있으면 소수로 보여 준다 (80.7). 없으면 정수로.
  return Number.isInteger(만원) ? String(만원) : String(Number(만원.toFixed(4)));
}

export type 금액단위 = '월' | '연' | '';

/** 「80.7만원 (월)」 처럼 단위를 붙여 읽는 문자열. 반올림은 여기서만 한다. */
export function 만원라벨(원: number | null, 단위: 금액단위 = '', 소수 = 1): string {
  if (원 === null || 원 === undefined) return '미입력';
  const 만원 = 원을만원으로(원);
  const 수 = Number.isInteger(만원) ? 만원.toLocaleString('ko-KR') : 만원.toFixed(소수);
  return 단위 === '' ? `${수}만원` : `${수}만원 (${단위})`;
}

/** 월액 ↔ 연액. 표시 단계에서만 쓴다. */
export function 월을연으로(월: number): number {
  return 월 * 12;
}

export function 연을월으로(연: number): number {
  return 연 / 12;
}

/** 정수 개수 입력 (자녀 수·나이·연도) — 빈칸과 0 을 구분한다. */
export function 정수파싱(raw: string, opts: { 최소?: number; 최대?: number } = {}): 금액파싱 {
  const 글 = (raw ?? '').trim().replace(/,/g, '');
  if (글 === '') return { 상태: '미입력', 값: null };
  if (!/^-?\d+$/.test(글)) return { 상태: '오류', 값: null, 사유: '정수로 입력해 주세요.' };
  const v = Number(글);
  if (!Number.isFinite(v)) return { 상태: '오류', 값: null, 사유: '정수로 입력해 주세요.' };
  if (opts.최소 !== undefined && v < opts.최소) return { 상태: '오류', 값: null, 사유: `${opts.최소} 이상으로 입력해 주세요.` };
  if (opts.최대 !== undefined && v > opts.최대) return { 상태: '오류', 값: null, 사유: `${opts.최대} 이하로 입력해 주세요.` };
  return { 상태: '정상', 값: v };
}

/** 비율 입력 (0.03 = 3%) */
export function 비율파싱(raw: string): 금액파싱 {
  const 글 = (raw ?? '').trim();
  if (글 === '') return { 상태: '미입력', 값: null };
  if (!/^-?\d*\.?\d*$/.test(글) || 글 === '-' || 글 === '.') return { 상태: '오류', 값: null, 사유: '숫자만 입력해 주세요.' };
  const v = Number(글);
  if (!Number.isFinite(v)) return { 상태: '오류', 값: null, 사유: '숫자만 입력해 주세요.' };
  if (v < 0 || v > 1) return { 상태: '오류', 값: null, 사유: '0 ~ 1 사이로 입력해 주세요 (0.03 = 3%).' };
  return { 상태: '정상', 값: v };
}
