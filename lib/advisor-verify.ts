/**
 * AI 답변의 숫자 검증.
 *
 * 지시서 요구: 「답변에 나온 **모든 금액·비율·연도**가 컨텍스트 값과 일치하는지
 * 서버에서 대조한다. 하나라도 없으면 답변을 폐기하고 규칙 기반 답변으로 대체한다.」
 *
 * ---------------------------------------------------------------------------
 * 어떻게 대조하나
 * ---------------------------------------------------------------------------
 * 컨텍스트의 숫자들을 **우리가 쓰는 모든 표기**로 미리 펼쳐 허용 집합을 만든다
 * (`formatKRW`·`formatMan`·`formatEok`·`formatPct`·원문 숫자·쉼표 표기).
 * 그리고 답변에서 금액·비율·연도로 보이는 토큰을 뽑아 **하나라도 집합에 없으면
 * 폐기**한다.
 *
 * 작은 정수(문단 번호, 「2년 실거주」의 2, 목록의 1·2·3)는 금액·비율·연도가 아니므로
 * 검사 대상에서 뺀다 — 그러지 않으면 멀쩡한 답변이 전부 폐기된다. 대신 **금액
 * 단위(원·만·억)가 붙은 수, 퍼센트, 4자리 연도**는 빠짐없이 검사한다.
 *
 * 허용 오차를 두지 않는다. 반올림 표기가 달라 생기는 불일치는 허용 집합을 넓히는
 * 쪽으로 해결하고, 값 자체가 다르면 폐기한다.
 */

import { formatEok, formatKRW, formatMan, formatPct } from './format';

/** 검증에 쓸 수 있도록 펼친 허용 문자열 집합 */
export type 허용집합 = {
  /** 금액·비율 표기 문자열 (공백 제거·정규화됨) */
  표기: Set<string>;
  /** 허용 연도 */
  연도: Set<number>;
  /** 시스템 지시·상담 원칙에서 늘 허용하는 수 (예: 실거주 2년) */
  상수: Set<string>;
};

const 정규화 = (v: string) => v.replace(/\s/g, '');

/** 금액 하나를 우리가 쓰는 모든 표기로 펼친다. */
function 금액표기들(값: number): string[] {
  const 정수 = Math.round(값);
  const out = [
    String(정수),
    정수.toLocaleString('ko-KR'),
    formatKRW(값),
    formatMan(값),
    formatMan(값, 0),
    formatEok(값),
  ];
  // 음수 금액은 부호를 떼고도 맞춰 본다 (답변이 「62.5만 원 부족」처럼 쓸 수 있다)
  if (정수 < 0) out.push(...금액표기들(-값));
  return out.map(정규화);
}

/** 비율 하나를 모든 표기로 펼친다. */
function 비율표기들(값: number): string[] {
  const out: string[] = [];
  for (const 자리 of [0, 1, 2]) out.push(formatPct(값, 자리));
  out.push(`${(값 * 100).toFixed(1)}%`, `${Math.round(값 * 100)}%`);
  return out.map(정규화);
}

/**
 * 컨텍스트(JSON 으로 모델에 넘긴 값)를 훑어 허용 집합을 만든다.
 *
 * 숫자를 만나면 금액·비율·연도 가능성을 모두 펼친다 — 어느 쪽인지 키 이름으로
 * 추측하지 않는다. 추측이 틀리면 멀쩡한 답변을 폐기하게 된다.
 */
export function 허용집합만들기(컨텍스트: unknown): 허용집합 {
  const 표기 = new Set<string>();
  const 연도 = new Set<number>();

  const 걷기 = (값: unknown): void => {
    if (값 === null || 값 === undefined) return;
    if (typeof 값 === 'number') {
      if (!Number.isFinite(값)) return;
      for (const t of 금액표기들(값)) 표기.add(t);
      // 0~1 사이면 비율일 수 있다
      if (Math.abs(값) <= 1) for (const t of 비율표기들(값)) 표기.add(t);
      // 1900~2200 이면 연도일 수 있다
      if (Number.isInteger(값) && 값 >= 1900 && 값 <= 2200) 연도.add(값);
      return;
    }
    if (typeof 값 === 'string') {
      표기.add(정규화(값));
      // 문자열 안의 연도도 허용한다 ('2031년', '2025-10-20')
      for (const m of 값.matchAll(/\b(19|20|21)\d{2}\b/g)) 연도.add(Number(m[0]));
      return;
    }
    if (Array.isArray(값)) { 값.forEach(걷기); return; }
    if (typeof 값 === 'object') { Object.values(값 as Record<string, unknown>).forEach(걷기); return; }
  };
  걷기(컨텍스트);

  return { 표기, 연도, 상수: new Set(기본상수.map(정규화)) };
}

/**
 * 시스템 지시·제도 설명에서 늘 나올 수 있는 수.
 * 컨텍스트에 없어도 허용한다 — 이것까지 막으면 제도 설명을 못 한다.
 */
export const 기본상수 = [
  '2년', // 토허제 실거주 의무
  '3억원', '3억', // 혼인 증여공제 부부 한도
  '1억원', '1억', // 직계존속 1인당 추가 공제
  '5,000만원', '5000만원', // 기본 공제
  '100%', '0%',
];

export type 검증결과 =
  | { ok: true; 검사한수: string[] }
  | { ok: false; 사유: string; 어긋난값: string[]; 검사한수: string[] };

/**
 * 답변에서 금액·비율·연도를 뽑는다.
 *
 * 뽑는 것
 *   - 금액: 숫자 + (억|만)? + 원  →  「1억 1,746만 원」, 「5,000만 원」, 「800원」
 *   - 비율: 숫자 + %
 *   - 연도: 4자리 + 년
 * 뽑지 않는 것
 *   - 단위 없는 작은 정수(문단 번호·목록 번호·「2년」의 2는 연도가 아님)
 *   - 개월 수(「7개월」)는 금액·비율·연도가 아니라 검사 대상이 아니다
 */
export function 숫자뽑기(답변: string): { 금액비율: string[]; 연도: number[] } {
  const 금액비율: string[] = [];
  const 연도: number[] = [];

  // 금액 — 억/만 조합을 한 덩어리로 잡는다
  for (const m of 답변.matchAll(/−?-?[\d,]+(?:\.\d+)?\s*억(?:\s*[\d,]+(?:\.\d+)?\s*만)?\s*원|−?-?[\d,]+(?:\.\d+)?\s*만\s*원|−?-?[\d,]+\s*원/g)) {
    금액비율.push(정규화(m[0]));
  }
  // 비율
  for (const m of 답변.matchAll(/−?-?[\d,]+(?:\.\d+)?\s*%/g)) {
    금액비율.push(정규화(m[0]));
  }
  // 연도
  for (const m of 답변.matchAll(/\b((?:19|20|21)\d{2})\s*년/g)) {
    연도.push(Number(m[1]));
  }
  return { 금액비율, 연도 };
}

/**
 * 답변의 모든 금액·비율·연도가 컨텍스트에 있는지 대조한다.
 *
 * @returns `ok: false` 면 호출한 쪽이 **답변을 폐기**하고 규칙 기반 답변으로 대체한다.
 */
export function 답변검증(답변: string, 허용: 허용집합): 검증결과 {
  const { 금액비율, 연도 } = 숫자뽑기(답변);
  const 검사한수 = [...금액비율, ...연도.map(y => `${y}년`)];
  const 어긋난값: string[] = [];

  for (const 토큰 of 금액비율) {
    if (허용.표기.has(토큰) || 허용.상수.has(토큰)) continue;
    // 「1억 1,746만 원」이 컨텍스트 표기와 공백만 다를 수 있다 — 이미 정규화했다.
    // 그래도 못 찾으면 어긋난 값이다.
    어긋난값.push(토큰);
  }
  for (const y of 연도) {
    if (!허용.연도.has(y)) 어긋난값.push(`${y}년`);
  }

  if (어긋난값.length > 0) {
    return {
      ok: false,
      사유: `답변에 계산 결과에 없는 수치가 ${어긋난값.length}개 있습니다: ${[...new Set(어긋난값)].slice(0, 5).join(', ')}`,
      어긋난값: [...new Set(어긋난값)],
      검사한수,
    };
  }
  return { ok: true, 검사한수 };
}

/** 검증 실패 시 화면에 띄우는 안내. */
export const 검증실패안내 =
  'AI 답변을 검증하지 못했습니다. 계산 결과에 없는 수치가 섞여 있어 답변을 보여드리지 않습니다. 아래는 같은 주제의 규칙 기반 답변입니다.';
