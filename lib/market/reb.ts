/**
 * 한국부동산원 R-ONE 부동산통계정보 Open API — 아파트 매매가격지수 조회와 시점 보정.
 *
 * 쓰는 곳: 오래된 실거래를 최근 시점으로 환산한다.
 *   보정금액 = 거래금액 × (기준월 지수 ÷ 거래월 지수)
 *
 * 자료·안내
 *   Open API 소개   https://www.reb.or.kr/r-one/portal/openapi/openApiIntroPage.do
 *   개발가이드      https://www.reb.or.kr/r-one/portal/openapi/openApiDevPage.do
 *   통계코드 검색   https://www.reb.or.kr/r-one/portal/openapi/openApiGuideCdPage.do
 *   공공데이터포털  https://www.data.go.kr/data/15134761/openapi.do
 *
 * ---------------------------------------------------------------------------
 * 명세 확인 상태 (2026-11-09, **실제 응답으로 확인**)
 * ---------------------------------------------------------------------------
 * 공식 페이지의 「Open API 목록」·「통계코드 검색」은 스크립트로 표를 채워서 서버
 * 조회로는 빈 표만 돌아온다. 그래서 발급받은 인증키로 **API 를 직접 호출해** 통계표
 * 목록과 분류·항목 코드를 확인했다. 확인 기록은 VERIFICATION 11.5.
 *
 * - 오퍼레이션 두 개를 쓴다.
 *   - `SttsApiTbl.do` — 통계표 목록 (769건). 응답 row 에 `STATBL_ID`·`STATBL_NM`·
 *     `DTACYCLE_CD`·`DATA_START_YY`·`DATA_END_YY`·`RPSTUI_NM`(기준시점) 등이 온다.
 *   - `SttsApiTblData.do` — 통계표 데이터.
 * - **아파트 매매가격지수 = `STATBL_ID=A_2024_00045`** 「(월) 매매가격지수_아파트」,
 *   `DTACYCLE_CD=MM`, 기준시점 2026.06.=100.0. 분류가 **시군구 단위 226종**이고
 *   송파구는 `CLS_ID=530039`(`CLS_FULLNM` = 「서울>강남지역>동남권>송파구」)다.
 * - **항목은 `ITM_ID=100001` 「지수」 하나뿐**이다(변동률이 아니다).
 * - **시점은 `YYYYMM`** 으로 넣어야 한다. 개발가이드 예시처럼 연도만 넣으면
 *   월 주기 통계표에서는 `INFO-200 해당하는 데이터가 없습니다` 가 온다.
 * - 응답 row 는 문서에 적힌 것보다 많다 — `CLS_ID`, `ITM_ID`, `WRTTIME_IDTFR_ID`
 *   (`YYYYMM`), `GRP_ID`/`GRP_NM`, `ITM_FULLNM` 이 함께 온다.
 * - `RESULT` 에는 **`CODE` 가 있다** (`INFO-000` 정상, `INFO-200` 데이터 없음).
 *   개발가이드에는 `CODE` 설명이 없지만 실제 응답에는 들어 있다.
 * - 통계표 메타의 `DATA_END_YY` 는 실제 자료보다 보수적이다 (2024 로 적혀 있지만
 *   2025·2026 자료가 온다). 그래서 메타의 연도로 조회 범위를 자르지 않는다.
 * - 인증키 없이 부르면 샘플 모드로 일부 행만 온다 → 키가 없으면 아예 쓰지 않는다.
 * - CORS·JSONP 미지원 → 서버에서만 부른다.
 *
 * 통계표·항목 코드는 확인했지만 **환경변수로 덮어쓸 수 있게** 남겨 둔다 —
 * 기관이 통계표를 개편하면 배포 없이 고칠 수 있어야 한다.
 *
 * 인증키는 이 파일에서 다루지 않는다 — Route Handler 가 환경변수에서 읽어 넘긴다.
 */

export const REB_BASE = 'https://www.reb.or.kr/r-one/openapi/';
export const REB_TBL_DATA = 'SttsApiTblData.do';
export const REB_TBL_LIST = 'SttsApiTbl.do';
export const REB_GUIDE_URL = 'https://www.reb.or.kr/r-one/portal/openapi/openApiDevPage.do';
export const REB_CODE_URL = 'https://www.reb.or.kr/r-one/portal/openapi/openApiGuideCdPage.do';
export const REB_SOURCE_LABEL = '한국부동산원 부동산통계정보(R-ONE) 아파트 매매가격지수';

/** 2026-11-09 실제 응답으로 확인한 통계표·항목. */
export const REB_검증된 = {
  통계표: 'A_2024_00045',
  통계표명: '(월) 매매가격지수_아파트',
  항목: '100001',
  항목명: '지수',
  기준시점: '2026.06.=100.0',
  확인일: '2026-11-09',
  분류수: 226,
} as const;

/** 문서에서 확인한 요청 파라미터명. */
export const REB_PARAMS = {
  인증키: 'KEY',
  응답형식: 'Type',
  통계표: 'STATBL_ID',
  수록주기: 'DTACYCLE_CD',
  분류: 'CLS_ID',
  항목: 'ITM_ID',
  시작시점: 'START_WRTTIME',
  종료시점: 'END_WRTTIME',
  페이지: 'pIndex',
  페이지크기: 'pSize',
} as const;

/** 응답 필드명. 문서에 있는 것 + 실제 응답에서 확인한 것. */
export const REB_FIELDS = {
  통계표: 'STATBL_ID',
  분류코드: 'CLS_ID',
  분류명: 'CLS_NM',
  분류전체명: 'CLS_FULLNM',
  항목코드: 'ITM_ID',
  항목명: 'ITM_NM',
  값: 'DTA_VAL',
  단위: 'UI_NM',
  시점: 'WRTTIME_IDTFR_ID',
  시점설명: 'WRTTIME_DESC',
} as const;

export const REB_MONTHLY = 'MM';
/** 정상 결과 코드 (실제 응답에서 확인) */
export const REB_OK_CODE = 'INFO-000';
/** 조건에 맞는 자료가 없을 때 (실제 응답에서 확인) */
export const REB_EMPTY_CODE = 'INFO-200';

export type 지수설정 = {
  인증키: string;
  통계표: string;
  항목: string;
};

export type 분류 = { 코드: string; 이름: string; 전체이름: string };

export type 월지수 = {
  /** 'YYYYMM' */
  월: string;
  지수: number;
  분류코드: string;
  분류명: string;
  항목명: string;
  단위: string;
};

// ---------------------------------------------------------------------------
// 설정 읽기
// ---------------------------------------------------------------------------

export const REB_ENV = {
  인증키: 'REB_API_KEY',
  통계표: 'REB_PRICE_INDEX_STATBL_ID',
  항목: 'REB_PRICE_INDEX_ITM_ID',
} as const;

export type 설정상태 =
  | { 사용가능: true; 설정: 지수설정 }
  | { 사용가능: false; 사유: string };

/**
 * 환경변수에서 지수 조회 설정을 읽는다.
 *
 * 통계표·항목 코드는 확인된 기본값이 있으므로 **인증키만 있으면 동작한다.**
 * 환경변수로 덮어쓸 수 있다 (통계표 개편 대비).
 */
export function 지수설정읽기(env: Record<string, string | undefined> = process.env): 설정상태 {
  const 인증키 = (env[REB_ENV.인증키] ?? '').trim();
  if (인증키 === '') {
    return {
      사용가능: false,
      // 발급·등록 방법은 .env.example 과 docs/VERIFICATION.md 10.5 에 있다.
      사유: '시점 보정 설정이 아직 끝나지 않아 실거래 원값으로 보여 드립니다. 설정은 관리자에게 문의해 주세요.',
    };
  }
  return {
    사용가능: true,
    설정: {
      인증키,
      통계표: (env[REB_ENV.통계표] ?? '').trim() || REB_검증된.통계표,
      항목: (env[REB_ENV.항목] ?? '').trim() || REB_검증된.항목,
    },
  };
}

// ---------------------------------------------------------------------------
// URL
// ---------------------------------------------------------------------------

/**
 * 지수 조회 URL. 인증키가 섞이므로 **로그에 남기지 않는다.**
 *
 * @param 시작월 'YYYYMM' — 월 주기 통계표는 연도만 넣으면 자료가 오지 않는다.
 * @param 종료월 'YYYYMM'
 * @param 분류코드 시군구 `CLS_ID`. 비우면 모든 분류가 와서 분류 목록을 알 수 있다.
 */
export function 지수URL(
  설정: 지수설정,
  시작월: string,
  종료월: string,
  분류코드?: string,
  페이지크기 = 1000,
): string {
  const u = new URL(REB_TBL_DATA, REB_BASE);
  u.searchParams.set(REB_PARAMS.인증키, 설정.인증키);
  u.searchParams.set(REB_PARAMS.응답형식, 'json');
  u.searchParams.set(REB_PARAMS.통계표, 설정.통계표);
  u.searchParams.set(REB_PARAMS.수록주기, REB_MONTHLY);
  u.searchParams.set(REB_PARAMS.항목, 설정.항목);
  if (분류코드) u.searchParams.set(REB_PARAMS.분류, 분류코드);
  u.searchParams.set(REB_PARAMS.시작시점, 시작월);
  u.searchParams.set(REB_PARAMS.종료시점, 종료월);
  u.searchParams.set(REB_PARAMS.페이지, '1');
  u.searchParams.set(REB_PARAMS.페이지크기, String(페이지크기));
  return u.toString();
}

// ---------------------------------------------------------------------------
// 응답 파싱
// ---------------------------------------------------------------------------

/** `WRTTIME_IDTFR_ID`('202501') 또는 `WRTTIME_DESC`('2025년 1월')에서 'YYYYMM'. */
export function 시점파싱(값: unknown, 설명?: unknown): string | null {
  for (const v of [값, 설명]) {
    const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
    if (s === '') continue;
    const 붙임 = /^(\d{6})$/.exec(s);
    if (붙임) return 붙임[1]!;
    const 한글 = /(\d{4})\s*년\s*(\d{1,2})\s*월/.exec(s);
    if (한글) return `${한글[1]}${한글[2]!.padStart(2, '0')}`;
    const 구분자 = /^(\d{4})[.\-/](\d{1,2})$/.exec(s);
    if (구분자) return `${구분자[1]}${구분자[2]!.padStart(2, '0')}`;
  }
  return null;
}

function 숫자(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const n = Number(v.replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

/** `SttsApiTblData`·`SttsApiTbl` 응답에서 row 배열을 꺼낸다. */
export function 행들꺼내기(body: unknown): { ok: true; rows: Record<string, unknown>[] } | { ok: false; 사유: string } {
  if (!body || typeof body !== 'object') return { ok: false, 사유: '지수 응답을 읽을 수 없습니다.' };
  const 최상위 = body as Record<string, unknown>;

  // 빈 결과·오류는 RESULT 로 온다. 실제 응답에는 CODE 도 있다.
  const result = 최상위.RESULT as Record<string, unknown> | undefined;
  if (result && typeof result === 'object') {
    const 코드 = typeof result.CODE === 'string' ? result.CODE : '';
    const 메시지 = typeof result.MESSAGE === 'string' ? result.MESSAGE : '';
    if (코드 === REB_EMPTY_CODE) {
      return { ok: false, 사유: '해당 기간·지역의 가격지수가 없어 시점 보정을 생략했습니다.' };
    }
    return { ok: false, 사유: `가격지수를 불러오지 못했습니다${메시지 ? ` (${메시지})` : ''}.` };
  }

  const 묶음 = 최상위[Object.keys(최상위)[0] ?? ''];
  if (!Array.isArray(묶음)) return { ok: false, 사유: '지수 응답 모양이 다릅니다.' };

  // `map` 이어야 한다 — `flatMap` 은 row 배열을 한 겹 펴 버려서 배열을 찾지 못한다.
  const rows = 묶음
    .map(part => (part && typeof part === 'object' ? (part as Record<string, unknown>).row : undefined))
    .find(Array.isArray) as Record<string, unknown>[] | undefined;
  if (!rows) return { ok: false, 사유: '지수 응답에 조회할 수 있는 행이 없습니다.' };
  return { ok: true, rows };
}

export type 지수조회결과 = { ok: true; 지수들: 월지수[] } | { ok: false; 사유: string };

/** 월별 지수로 바꾼다. */
export function 지수응답파싱(body: unknown): 지수조회결과 {
  const 꺼낸것 = 행들꺼내기(body);
  if (!꺼낸것.ok) return 꺼낸것;

  const 지수들: 월지수[] = [];
  for (const row of 꺼낸것.rows) {
    const 월 = 시점파싱(row[REB_FIELDS.시점], row[REB_FIELDS.시점설명]);
    const 값 = 숫자(row[REB_FIELDS.값]);
    if (월 === null || 값 === null || 값 <= 0) continue;
    지수들.push({
      월,
      지수: 값,
      분류코드: String(row[REB_FIELDS.분류코드] ?? ''),
      분류명: String(row[REB_FIELDS.분류전체명] ?? row[REB_FIELDS.분류명] ?? ''),
      항목명: String(row[REB_FIELDS.항목명] ?? ''),
      단위: String(row[REB_FIELDS.단위] ?? ''),
    });
  }
  if (지수들.length === 0) return { ok: false, 사유: '가격지수에 쓸 수 있는 값이 없습니다.' };
  return { ok: true, 지수들 };
}

/** 응답에서 분류(지역) 목록을 모은다. 중복은 하나로 줄인다. */
export function 분류목록파싱(body: unknown): 분류[] {
  const 꺼낸것 = 행들꺼내기(body);
  if (!꺼낸것.ok) return [];
  const 표 = new Map<string, 분류>();
  for (const row of 꺼낸것.rows) {
    const 코드 = String(row[REB_FIELDS.분류코드] ?? '');
    if (코드 === '') continue;
    표.set(코드, {
      코드,
      이름: String(row[REB_FIELDS.분류명] ?? ''),
      전체이름: String(row[REB_FIELDS.분류전체명] ?? ''),
    });
  }
  return [...표.values()];
}

/**
 * 시군구에 해당하는 분류를 찾는다.
 *
 * R-ONE 분류는 `서울>강남지역>동남권>송파구`·`경기>경부1권>안양시>만안구` 처럼
 * 계층 이름이다. 그래서
 *   - 마지막 조각이 시군구 이름과 같고
 *   - 상위 시(«수원시 영통구» 의 «수원시»)가 전체이름에 들어 있고
 *   - 전체이름이 그 시도로 시작하는
 * 분류를 고른다. 「중구」처럼 여러 시도에 같은 이름이 있으므로 시도를 꼭 본다.
 *
 * 못 찾으면 **null** 이다 — 다른 지역 지수로 슬쩍 보정하지 않는다.
 */
export function 분류찾기(분류들: 분류[], 시도약칭: string, 시군구이름: string): 분류 | null {
  const 조각 = 시군구이름.split(/\s+/).filter(Boolean);
  const 끝 = 조각[조각.length - 1];
  if (!끝) return null;
  const 상위들 = 조각.slice(0, -1);

  const 맞는것 = 분류들.filter(c => {
    if (c.이름 !== 끝) return false;
    if (!c.전체이름.startsWith(시도약칭)) return false;
    return 상위들.every(p => c.전체이름.includes(p));
  });
  if (맞는것.length === 1) return 맞는것[0]!;
  if (맞는것.length > 1) {
    // 계층이 얕은 쪽(상위 지역이 적게 붙은 쪽)을 쓴다.
    return [...맞는것].sort((a, b) => a.전체이름.split('>').length - b.전체이름.split('>').length)[0]!;
  }

  // 세종처럼 **시군구 이름이 곧 시도**인 경우만 시도 단위 분류로 떨어진다.
  // ('서울 없는구' 처럼 못 찾은 구를 서울 전체 지수로 바꿔 주면 안 된다.)
  if (!시군구이름.replace(/\s/g, '').startsWith(시도약칭)) return null;
  const 시도만 = 분류들.filter(c => c.전체이름 === 시도약칭 || c.이름 === 시도약칭);
  return 시도만[0] ?? null;
}

// ---------------------------------------------------------------------------
// 시점 보정
// ---------------------------------------------------------------------------

export type 보정항목 = {
  거래일: string;
  거래월: string;
  원금액: number;
  보정금액: number;
  거래월지수: number;
  기준월지수: number;
};

export type 보정결과 =
  | {
      적용: true;
      기준월: string;
      기준월지수: number;
      항목: 보정항목[];
      보정중간값: number;
      /** 해당 월 지수가 없어 보정하지 못한 거래 수 */
      미보정: number;
      출처: string;
      /** 어느 지역 지수로 환산했는지 */
      분류명: string;
      통계표명: string;
      기준시점: string;
    }
  | {
      적용: false;
      사유: string;
      최근거래개월: number | null;
    };

const 중간값계산 = (값들: number[]): number => {
  const s = [...값들].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** 'YYYYMM' 두 개의 개월 차이 */
export function 개월차(이전: string, 이후: string): number {
  const y1 = Number(이전.slice(0, 4));
  const m1 = Number(이전.slice(4, 6));
  const y2 = Number(이후.slice(0, 4));
  const m2 = Number(이후.slice(4, 6));
  return (y2 - y1) * 12 + (m2 - m1);
}

/** 거래일 'YYYY-MM-DD' → 'YYYYMM' */
export function 거래월(거래일: string): string {
  return (거래일 ?? '').slice(0, 4) + (거래일 ?? '').slice(5, 7);
}

/**
 * 거래들을 기준월 시점으로 환산한다.
 *
 * @param 기준월 환산 기준 'YYYYMM'. 지수에 그 달이 없으면 가장 최근 달을 쓴다.
 */
export function 시점보정(
  거래들: { 거래일: string; 거래금액: number }[],
  지수들: 월지수[],
  기준월: string,
): 보정결과 {
  if (거래들.length === 0) return { 적용: false, 사유: '보정할 거래가 없습니다.', 최근거래개월: null };
  if (지수들.length === 0) {
    return { 적용: false, 사유: '가격지수를 불러오지 못해 시점 보정을 생략했습니다.', 최근거래개월: null };
  }

  const 표 = new Map(지수들.map(i => [i.월, i.지수]));
  const 가능한월 = [...표.keys()].sort();
  const 실제기준월 = 표.has(기준월) ? 기준월 : 가능한월[가능한월.length - 1]!;
  const 기준지수 = 표.get(실제기준월)!;

  const 항목: 보정항목[] = [];
  let 미보정 = 0;
  for (const t of 거래들) {
    const 월 = 거래월(t.거래일);
    const 지수 = 표.get(월);
    if (지수 === undefined || 지수 <= 0) { 미보정 += 1; continue; }
    항목.push({
      거래일: t.거래일,
      거래월: 월,
      원금액: t.거래금액,
      보정금액: Math.round((t.거래금액 * 기준지수) / 지수),
      거래월지수: 지수,
      기준월지수: 기준지수,
    });
  }

  if (항목.length === 0) {
    return { 적용: false, 사유: '거래가 일어난 달의 가격지수가 없어 시점 보정을 생략했습니다.', 최근거래개월: null };
  }

  return {
    적용: true,
    기준월: 실제기준월,
    기준월지수: 기준지수,
    항목,
    보정중간값: Math.round(중간값계산(항목.map(i => i.보정금액))),
    미보정,
    출처: REB_SOURCE_LABEL,
    분류명: 지수들[0]!.분류명,
    통계표명: REB_검증된.통계표명,
    기준시점: REB_검증된.기준시점,
  };
}

/** 보정을 못 할 때의 경고 재료. 「N개월 전 거래, 시점 보정 안 됨」을 만든다. */
export function 보정생략(
  거래들: { 거래일: string }[],
  기준월: string,
  사유: string,
): Extract<보정결과, { 적용: false }> {
  const 월들 = 거래들.map(t => 거래월(t.거래일)).filter(m => /^\d{6}$/.test(m)).sort();
  const 최근 = 월들[월들.length - 1];
  const 최근거래개월 = 최근 === undefined ? null : Math.max(0, 개월차(최근, 기준월));
  return { 적용: false, 사유, 최근거래개월 };
}

/** 화면에 띄울 보정 생략 경고 문구. */
export function 보정생략문구(결과: Extract<보정결과, { 적용: false }>): string {
  const 앞 = 결과.최근거래개월 !== null && 결과.최근거래개월 > 0
    ? `가장 최근 거래가 ${결과.최근거래개월}개월 전입니다. 시점 보정이 적용되지 않았습니다. `
    : '시점 보정이 적용되지 않았습니다. ';
  return 앞 + 결과.사유;
}
