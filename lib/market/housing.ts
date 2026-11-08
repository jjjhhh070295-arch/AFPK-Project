/**
 * 아파트 매매 실거래가 조회 — 응답 파싱과 집계.
 *
 * 자료: 국토교통부_아파트 매매 실거래가 상세 자료 (공공데이터포털)
 *   안내 https://www.data.go.kr/data/15126469/openapi.do
 *   상세 https://www.data.go.kr/data/15126468/openapi.do
 *   엔드포인트 https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev
 *
 * 과거 신고된 거래 자료다. 미래 가격 예측이나 매수 추천이 아니다.
 *
 * ⚠ 응답 필드명 — 공공데이터포털 상세 페이지의 「출력결과」 표는 header·body 두
 * 항목만 싣고 세부 필드를 문서에 담지 않는다. 아래 FIELDS 는 포털 활용가이드와
 * 공개된 호출 예시에서 확인한 이름이며, 인증키를 발급한 뒤 실제 응답 한 건으로
 * 반드시 재확인해야 한다 (README 「주택 시세 조회」 절 참고). 그래서 화면의
 * 조회 결과에는 '확인 필요' 배지를 붙인다.
 *
 * 이 파일은 서버에서만 쓴다. 인증키는 여기서도 다루지 않는다 —
 * Route Handler(`app/api/market/housing/route.ts`)가 환경변수에서 읽는다.
 */

export const MOLIT_ENDPOINT = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
export const MOLIT_GUIDE_URL = 'https://www.data.go.kr/data/15126469/openapi.do';
export const MOLIT_SOURCE_LABEL = '국토교통부 아파트 매매 실거래가 (공공데이터포털)';

/** 응답 XML 의 필드명 → 내부 이름 */
export const FIELDS = {
  단지: 'aptNm',
  법정동: 'umdNm',
  지번: 'jibun',
  시군구코드: 'sggCd',
  전용면적: 'excluUseAr',
  층: 'floor',
  건축연도: 'buildYear',
  거래금액: 'dealAmount',
  연: 'dealYear',
  월: 'dealMonth',
  일: 'dealDay',
  해제여부: 'cdealType',
  해제일: 'cdealDay',
  거래유형: 'dealingGbn',
  도로명: 'roadNm',
} as const;

export type 실거래 = {
  단지: string;
  법정동: string;
  지번: string;
  /** 전용면적 ㎡ */
  전용면적: number | null;
  층: number | null;
  건축연도: number | null;
  /** 원 단위. 응답은 만 원이므로 10,000 을 곱한다. */
  거래금액: number;
  /** 'YYYY-MM-DD' */
  거래일: string;
  거래유형: string;
  해제됨: boolean;
  해제일: string;
};

export type 조회조건 = {
  /** 법정동코드 앞 5자리 (시군구) */
  지역코드: string;
  /** 조회 개월 수 — 기본 12, 최대 24 */
  개월수: number;
  /** 끝 계약월 'YYYYMM'. 비우면 현재 월 */
  종료월: string;
  단지?: string;
  전용면적최소?: number;
  전용면적최대?: number;
};

export type 조회집계 = {
  건수: number;
  기간: string;
  중간값: number;
  평균: number;
  최저: number;
  최고: number;
};

export type 조회결과 = {
  조건: 조회조건;
  /** 조건에 정확히 맞는 거래 — 대표 금액은 이 집계의 중간값을 쓴다 */
  일치: 실거래[];
  일치집계: 조회집계 | null;
  /** 같은 지역의 나머지 거래 (참고용) */
  참고: 실거래[];
  /** 해제 신고로 집계에서 제외한 건수 */
  해제제외: number;
  /** 조회 기준시각 (ISO) */
  조회시각: string;
  /** 표본이 적어 참고용으로만 보라는 경고 */
  표본부족: boolean;
  /** 개발 모드 fixture 로 만든 결과인지 */
  데모: boolean;
  /** 조회한 전체 건수가 상한에 걸려 잘렸는지 */
  잘림: boolean;
};

export const 상한 = {
  개월수: 24,
  기본개월수: 12,
  페이지크기: 1000,
  /** 집계에 쓰는 거래 건수 상한 */
  거래건수: 5000,
  /** 표본부족 경고 기준 */
  표본부족기준: 5,
} as const;

// ---------------------------------------------------------------------------
// 입력 검증 (서버에서 실행)
// ---------------------------------------------------------------------------

export type 검증결과 = { ok: true; 조건: 조회조건 } | { ok: false; 메시지: string };

function 월목록(종료월: string, 개월수: number): string[] {
  const 연 = Number(종료월.slice(0, 4));
  const 월 = Number(종료월.slice(4, 6));
  const out: string[] = [];
  for (let i = 개월수 - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(연, 월 - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export function 조회월들(조건: 조회조건): string[] {
  return 월목록(조건.종료월, 조건.개월수);
}

/** 현재 월 'YYYYMM' */
export function 이번달(now: Date = new Date()): string {
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function 조건검증(raw: Record<string, string | undefined>, now: Date = new Date()): 검증결과 {
  const 지역코드 = (raw.지역코드 ?? raw.lawdCd ?? '').trim();
  if (!/^\d{5}$/.test(지역코드)) {
    return { ok: false, 메시지: '지역코드는 법정동코드 앞 5자리 숫자로 입력해 주세요. 예: 11110 (서울 종로구)' };
  }

  const 개월원본 = (raw.개월수 ?? raw.months ?? '').trim();
  const 개월수 = 개월원본 === '' ? 상한.기본개월수 : Number(개월원본);
  if (!Number.isInteger(개월수) || 개월수 < 1 || 개월수 > 상한.개월수) {
    return { ok: false, 메시지: `조회 기간은 1~${상한.개월수}개월 사이로 입력해 주세요.` };
  }

  const 종료원본 = (raw.종료월 ?? raw.endMonth ?? '').trim();
  const 종료월 = 종료원본 === '' ? 이번달(now) : 종료원본;
  if (!/^\d{6}$/.test(종료월)) {
    return { ok: false, 메시지: '종료월은 YYYYMM 형식으로 입력해 주세요. 예: 202610' };
  }
  const 월번호 = Number(종료월.slice(4, 6));
  if (월번호 < 1 || 월번호 > 12) {
    return { ok: false, 메시지: '종료월의 월이 1~12 범위를 벗어났습니다.' };
  }
  if (Number(종료월) > Number(이번달(now))) {
    return { ok: false, 메시지: '종료월은 이번 달보다 뒤일 수 없습니다. 실거래가는 신고된 과거 자료입니다.' };
  }

  const 단지 = (raw.단지 ?? raw.aptNm ?? '').trim();
  if (단지.length > 60) return { ok: false, 메시지: '단지명이 너무 깁니다.' };

  const 면적 = (key: 'areaMin' | 'areaMax', ko: '전용면적최소' | '전용면적최대'): number | undefined | null => {
    const v = (raw[ko] ?? raw[key] ?? '').trim();
    if (v === '') return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > 500) return null;
    return n;
  };
  const 최소 = 면적('areaMin', '전용면적최소');
  const 최대 = 면적('areaMax', '전용면적최대');
  if (최소 === null || 최대 === null) {
    return { ok: false, 메시지: '전용면적은 0보다 크고 500㎡ 이하인 숫자로 입력해 주세요.' };
  }
  if (최소 !== undefined && 최대 !== undefined && 최소 > 최대) {
    return { ok: false, 메시지: '전용면적 최소값이 최대값보다 큽니다.' };
  }

  return {
    ok: true,
    조건: {
      지역코드,
      개월수,
      종료월,
      ...(단지 ? { 단지 } : {}),
      ...(최소 !== undefined ? { 전용면적최소: 최소 } : {}),
      ...(최대 !== undefined ? { 전용면적최대: 최대 } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// XML 파싱
// ---------------------------------------------------------------------------

/**
 * 공공데이터포털 응답은 XML 이다. 의존성을 늘리지 않기 위해 필요한 만큼만 읽는다 —
 * `<item>` 블록을 끊고, 블록 안에서 한 겹 깊이의 태그 값을 꺼낸다.
 */
function 태그값(xml: string, 태그: string): string {
  const m = new RegExp(`<${태그}>([\\s\\S]*?)</${태그}>`).exec(xml);
  if (!m || m[1] === undefined) return '';
  return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

function 숫자(v: string): number | null {
  const cleaned = v.replace(/,/g, '').trim();
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export type 응답헤더 = { 코드: string; 메시지: string };

export function 헤더읽기(xml: string): 응답헤더 {
  return {
    코드: 태그값(xml, 'resultCode') || 태그값(xml, 'returnReasonCode'),
    메시지: 태그값(xml, 'resultMsg') || 태그값(xml, 'returnAuthMsg'),
  };
}

export function 전체건수(xml: string): number | null {
  return 숫자(태그값(xml, 'totalCount'));
}

export function 거래목록파싱(xml: string): 실거래[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map((item) => {
    const g = (키: keyof typeof FIELDS) => 태그값(item, FIELDS[키]);
    const 연 = g('연');
    const 월 = g('월').padStart(2, '0');
    const 일 = g('일').padStart(2, '0');
    const 만원 = 숫자(g('거래금액'));
    const 해제여부 = g('해제여부').toUpperCase();
    const 해제일 = g('해제일');
    return {
      단지: g('단지'),
      법정동: g('법정동'),
      지번: g('지번'),
      전용면적: 숫자(g('전용면적')),
      층: 숫자(g('층')),
      건축연도: 숫자(g('건축연도')),
      거래금액: 만원 === null ? 0 : 만원 * 10_000,
      거래일: 연 && 월 && 일 ? `${연}-${월}-${일}` : '',
      거래유형: g('거래유형'),
      // 해제 신고된 거래 — 집계에서 제외한다
      해제됨: 해제여부 === 'O' || 해제일 !== '',
      해제일,
    };
  });
}

// ---------------------------------------------------------------------------
// 집계
// ---------------------------------------------------------------------------

export function 중간값(값들: number[]): number {
  if (값들.length === 0) return 0;
  const s = [...값들].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function 집계(거래들: 실거래[], 기간: string): 조회집계 | null {
  if (거래들.length === 0) return null;
  const 금액들 = 거래들.map((t) => t.거래금액);
  return {
    건수: 거래들.length,
    기간,
    중간값: 중간값(금액들),
    평균: Math.round(금액들.reduce((a, b) => a + b, 0) / 금액들.length),
    최저: Math.min(...금액들),
    최고: Math.max(...금액들),
  };
}

function 기간표기(조건: 조회조건): string {
  const 월들 = 조회월들(조건);
  const f = (m: string) => `${m.slice(0, 4)}-${m.slice(4, 6)}`;
  const 처음 = 월들[0];
  const 마지막 = 월들[월들.length - 1];
  return 처음 && 마지막 ? `${f(처음)} ~ ${f(마지막)}` : '';
}

/** 조건에 정확히 맞는 거래인지 — 단지명 완전 일치, 전용면적 구간 포함 */
export function 조건일치(거래: 실거래, 조건: 조회조건): boolean {
  if (조건.단지) {
    const a = 거래.단지.replace(/\s/g, '');
    const b = 조건.단지.replace(/\s/g, '');
    if (a !== b) return false;
  }
  if (조건.전용면적최소 !== undefined) {
    if (거래.전용면적 === null || 거래.전용면적 < 조건.전용면적최소) return false;
  }
  if (조건.전용면적최대 !== undefined) {
    if (거래.전용면적 === null || 거래.전용면적 > 조건.전용면적최대) return false;
  }
  return true;
}

/** 파싱한 거래들을 화면이 쓰는 결과로 정리한다. */
export function 결과만들기(
  거래들: 실거래[],
  조건: 조회조건,
  opts: { 데모: boolean; 잘림: boolean; 조회시각?: string },
): 조회결과 {
  const 해제제외 = 거래들.filter((t) => t.해제됨).length;
  const 유효 = 거래들
    .filter((t) => !t.해제됨 && t.거래금액 > 0)
    .sort((a, b) => b.거래일.localeCompare(a.거래일));
  const 일치 = 유효.filter((t) => 조건일치(t, 조건));
  const 참고 = 유효.filter((t) => !조건일치(t, 조건));
  const 기간 = 기간표기(조건);
  const 일치집계 = 집계(일치, 기간);
  return {
    조건,
    일치,
    일치집계,
    참고,
    해제제외,
    조회시각: opts.조회시각 ?? new Date().toISOString(),
    표본부족: 일치.length > 0 && 일치.length < 상한.표본부족기준,
    데모: opts.데모,
    잘림: opts.잘림,
  };
}

/** 조회 결과의 대표 목표금액 — 이상치 영향이 작은 중간값을 쓴다. */
export function 대표금액(결과: 조회결과): number | null {
  return 결과.일치집계?.중간값 ?? null;
}
