/**
 * MOLIT 실거래 조회의 공용 부분 — **서버 전용**.
 *
 * 왜 따로 뺐나: 가격 조회(`/api/market/housing`)와 단지명 자동완성
 * (`/api/market/apartments`)이 **같은 월별 캐시**를 써야 한다. 라우트 파일 안에
 * 캐시를 두면 두 라우트가 캐시를 따로 가져 API 호출이 두 배가 된다.
 *
 * 인증키는 이 모듈과 라우트에서만 읽는다. 응답 본문·로그·클라이언트에 넣지 않는다.
 */

import {
  MOLIT_ENDPOINT,
  거래목록파싱,
  상한,
  응답오류판정,
  월목록,
  전체건수,
  type 실거래,
} from './housing';
import { TTL캐시, 캐시수명 } from './market-cache';

export const 요청시간제한 = 8_000;

/** 공공데이터포털이 HTTP 200·403 본문에 담아 주는 오류 — 코드로 구분한다. */
export class PortalError extends Error {
  constructor(
    public 코드: string,
    public 원문: string,
  ) {
    super(`포털 오류 ${코드}`);
  }
}

/** 시군구·계약월 단위 캐시. 두 라우트가 공유한다. */
export const 월캐시 = new TTL캐시<{ 거래: 실거래[]; 잘림: boolean }>(캐시수명.월);

async function 월조회(지역코드: string, 계약월: string, 키: string): Promise<{ 거래: 실거래[]; 잘림: boolean }> {
  const url = new URL(MOLIT_ENDPOINT);
  url.searchParams.set('serviceKey', 키);
  url.searchParams.set('LAWD_CD', 지역코드);
  url.searchParams.set('DEAL_YMD', 계약월);
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('numOfRows', String(상한.페이지크기));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 요청시간제한);
  let xml = '';
  let ok = false;
  let 상태 = 0;
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/xml' } });
    ok = res.ok;
    상태 = res.status;
    // 상태만 보고 먼저 던지지 않는다 — 포털은 인증키 오류를 HTTP 403 +
    // <returnReasonCode>30</returnReasonCode> 로 돌려준다 (VERIFICATION 10.3-1).
    xml = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const 판정 = 응답오류판정(xml, ok, 상태);
  if (판정) {
    if (판정.kind === 'portal') throw new PortalError(판정.코드, 판정.원문);
    throw new Error(`상태 ${판정.상태}`);
  }

  const 전체 = 전체건수(xml);
  return { 거래: 거래목록파싱(xml), 잘림: 전체 !== null && 전체 > 상한.페이지크기 };
}

/** 월 하나를 캐시에서 꺼내거나 받아 온다. */
export async function 월가져오기(지역코드: string, 월: string, 키: string): Promise<{ 거래: 실거래[]; 잘림: boolean }> {
  const k = `${지역코드}:${월}`;
  const 있는것 = 월캐시.get(k);
  if (있는것) return 있는것;
  const 받은것 = await 월조회(지역코드, 월, 키);
  월캐시.set(k, 받은것);
  return 받은것;
}

/** 캐시에 이미 있는 월만 모은다 — 호출 없이 쓸 수 있는 자료. */
export function 캐시된거래(지역코드: string, 종료월: string, 개월수: number): { 거래: 실거래[]; 받은월: string[] } {
  const 거래: 실거래[] = [];
  const 받은월: string[] = [];
  for (const 월 of 월목록(종료월, Math.min(개월수, 상한.확장개월))) {
    const v = 월캐시.get(`${지역코드}:${월}`);
    if (!v) continue;
    거래.push(...v.거래);
    받은월.push(월);
  }
  return { 거래, 받은월 };
}

/**
 * 여러 달을 모은다. 이미 받은 달은 건너뛴다.
 *
 * **매 키 입력마다 전국을 요청하지 않는다** — 지역 하나, 정해진 개월 수만 받는다
 * (로드맵 9쪽).
 */
export async function 거래모으기(
  지역코드: string,
  종료월: string,
  개월수: number,
  키: string,
): Promise<{ 거래: 실거래[]; 받은월: string[]; 잘림: boolean }> {
  const 거래: 실거래[] = [];
  const 받은월: string[] = [];
  let 잘림 = false;
  for (const 월 of 월목록(종료월, Math.min(개월수, 상한.확장개월))) {
    const r = await 월가져오기(지역코드, 월, 키);
    받은월.push(월);
    거래.push(...r.거래);
    잘림 = 잘림 || r.잘림;
    if (거래.length >= 상한.거래건수) {
      잘림 = true;
      break;
    }
  }
  return { 거래, 받은월, 잘림 };
}

// ---------------------------------------------------------------------------
// 단지 색인 — 자동완성
// ---------------------------------------------------------------------------

export type 단지항목 = {
  /** 단지명 (응답 그대로) */
  단지: string;
  /** 법정동 */
  법정동: string;
  /** 지번 — 같은 이름의 다른 단지를 구분한다 */
  지번: string;
  /** 화면에 보여 줄 주소 */
  주소: string;
  /** 같은 단지·주소의 거래 건수 */
  건수: number;
  /** 거래된 전용면적 목록 (오름차순, 중복 제거) */
  면적들: number[];
  /** 가장 최근 거래월 'YYYYMM' */
  최근거래월: string;
  건축연도: number | null;
};

/** 단지명 비교용 정규화 — 공백·괄호를 떼고 소문자로. */
export function 이름정규화(s: string): string {
  return (s ?? '')
    .replace(/[\s()[\]{}·,.-]/g, '')
    .toLowerCase();
}

/**
 * 거래 목록에서 단지 색인을 만든다.
 *
 * **같은 이름은 주소(법정동+지번)로 구분한다** — 「○○아파트」가 한 시군구에 여러 개
 * 있을 수 있다 (로드맵 9쪽: 동명 단지 구분).
 */
export function 단지색인(거래들: 실거래[]): 단지항목[] {
  const 표 = new Map<string, 단지항목>();
  for (const t of 거래들) {
    const 단지 = (t.단지 ?? '').trim();
    if (단지 === '') continue;
    // 해제된 거래는 색인에 넣지 않는다 — 없던 거래다.
    if (t.해제됨) continue;
    const 법정동 = (t.법정동 ?? '').trim();
    const 지번 = (t.지번 ?? '').trim();
    const key = `${단지}|${법정동}|${지번}`;
    const 월 = (t.거래일 ?? '').slice(0, 4) + (t.거래일 ?? '').slice(5, 7);
    const 있는것 = 표.get(key);
    if (있는것) {
      있는것.건수 += 1;
      if (t.전용면적 !== null && !있는것.면적들.includes(t.전용면적)) 있는것.면적들.push(t.전용면적);
      if (월 > 있는것.최근거래월) 있는것.최근거래월 = 월;
      if (있는것.건축연도 === null && t.건축연도 !== null) 있는것.건축연도 = t.건축연도;
      continue;
    }
    표.set(key, {
      단지,
      법정동,
      지번,
      주소: [법정동, 지번].filter(Boolean).join(' '),
      건수: 1,
      면적들: t.전용면적 === null ? [] : [t.전용면적],
      최근거래월: 월,
      건축연도: t.건축연도,
    });
  }
  const out = [...표.values()];
  for (const r of out) r.면적들.sort((a, b) => a - b);
  // 거래가 많은 단지를 먼저, 같으면 이름 순으로.
  return out.sort((a, b) => b.건수 - a.건수 || a.단지.localeCompare(b.단지, 'ko-KR'));
}

/** 질의로 색인을 걸러낸다. 질의가 비면 전체(건수 순)를 돌려준다. */
export function 단지검색(색인: 단지항목[], 질의: string, 최대 = 20): 단지항목[] {
  const q = 이름정규화(질의);
  if (q === '') return 색인.slice(0, 최대);
  const 걸린것 = 색인.filter(r => 이름정규화(r.단지).includes(q));
  // 이름이 질의로 **시작**하는 단지를 먼저 보여 준다.
  return 걸린것
    .sort((a, b) => {
      const as = 이름정규화(a.단지).startsWith(q) ? 0 : 1;
      const bs = 이름정규화(b.단지).startsWith(q) ? 0 : 1;
      return as - bs || b.건수 - a.건수 || a.단지.localeCompare(b.단지, 'ko-KR');
    })
    .slice(0, 최대);
}

/** 같은 이름이 둘 이상인 단지 — 화면에서 주소를 꼭 함께 보여 줘야 한다. */
export function 동명단지(결과: 단지항목[]): Set<string> {
  const 센다 = new Map<string, number>();
  for (const r of 결과) 센다.set(r.단지, (센다.get(r.단지) ?? 0) + 1);
  return new Set([...센다].filter(([, n]) => n > 1).map(([이름]) => 이름));
}
