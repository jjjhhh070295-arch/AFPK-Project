/**
 * 아파트 매매 실거래가 조회 — 서버 Route Handler.
 *
 * 브라우저에서 공공데이터 API 를 직접 부르지 않는다. 인증키는 이 파일에서만
 * 환경변수로 읽고 응답 본문·로그·클라이언트에 내보내지 않는다.
 *
 * 인증키 환경변수: MOLIT_REAL_ESTATE_API_KEY (.env.example 참고)
 * 시점 보정 환경변수: REB_API_KEY 등 (lib/market/reb.ts 머리 주석 참고)
 *
 * ---------------------------------------------------------------------------
 * 호출량 관리
 * ---------------------------------------------------------------------------
 * 단계적 확장 검색(T1~T6)은 단계마다 API 를 새로 부르지 않는다.
 * 같은 시군구의 **월별 응답을 캐시**해 두고 모든 단계가 그 자료를 필터해서 쓴다.
 * 더 긴 기간이 필요한 단계(T2·T3)에 이르렀을 때만 모자란 달을 추가로 받는다.
 * 그래서 흔한 경우(T1 성공)의 호출 수는 전과 같은 12번이다.
 */

import type { NextRequest } from 'next/server';

import { getSession } from '@/lib/auth';
import {
  MOLIT_ENDPOINT,
  MOLIT_GUIDE_URL,
  MOLIT_SOURCE_LABEL,
  거래목록파싱,
  결과만들기,
  상한,
  응답오류판정,
  월목록,
  이번달,
  조건검증,
  전체건수,
  포털오류메시지,
  type 실거래,
  type 조회결과,
  type 조회조건,
} from '@/lib/market/housing';
import {
  단계실행,
  단지후보찾기,
  더필요한개월,
  등급설명,
  등급판정,
  type 단계결과,
  type 등급결과,
} from '@/lib/market/housing-fallback';
import { fixtureXml } from '@/lib/market/housing-fixture';
import {
  TTL캐시,
  경과표기,
  폴백메타만들기,
  폴백쓸수있나,
  캐시수명,
  type 폴백항목,
} from '@/lib/market/market-cache';
import { 시군구이름, 시군구정보, 시도약칭 } from '@/lib/market/lawd';
import { 공식링크 } from '@/lib/market/presale';
import {
  REB_CODE_URL,
  REB_ENV,
  REB_GUIDE_URL,
  거래월,
  개월차,
  보정생략,
  분류목록파싱,
  분류찾기,
  시점보정,
  지수설정읽기,
  지수URL,
  지수응답파싱,
  type 보정결과,
  type 월지수,
} from '@/lib/market/reb';

/** 요청마다 실행한다 — 조회 기준시각을 결과에 담아야 한다. */
export const dynamic = 'force-dynamic';

const 요청시간제한 = 8_000;

function 오류(상태: number, 메시지: string, 안내?: string) {
  return Response.json({ 오류: 메시지, ...(안내 ? { 안내 } : {}) }, { status: 상태 });
}

// ---------------------------------------------------------------------------
// 캐시
// ---------------------------------------------------------------------------

const 월캐시 = new TTL캐시<{ 거래: 실거래[]; 잘림: boolean }>(캐시수명.월);
const 지수캐시 = new TTL캐시<월지수[]>(캐시수명.지수);
/** 시군구 → R-ONE 분류(CLS_ID). 통계표가 바뀌지 않으면 변하지 않아 길게 둔다. */
const 분류캐시 = new TTL캐시<string>(캐시수명.지수);
/** 장애 대비 — 조건별 마지막 성공 응답 */
const 폴백캐시 = new Map<string, 폴백항목<Record<string, unknown>>>();

function 조건키(조건: 조회조건, 직거래제외: boolean): string {
  return JSON.stringify([
    조건.지역코드, 조건.종료월, 조건.개월수,
    조건.단지 ?? '', 조건.전용면적최소 ?? '', 조건.전용면적최대 ?? '', 직거래제외,
  ]);
}

// ---------------------------------------------------------------------------
// 실거래 월별 조회
// ---------------------------------------------------------------------------

class PortalError extends Error {
  constructor(public 코드: string, public 원문: string) {
    super(`포털 오류 ${코드}`);
  }
}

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
async function 월가져오기(지역코드: string, 월: string, 키: string): Promise<{ 거래: 실거래[]; 잘림: boolean }> {
  const k = `${지역코드}:${월}`;
  const 있는것 = 월캐시.get(k);
  if (있는것) return 있는것;
  const 받은것 = await 월조회(지역코드, 월, 키);
  월캐시.set(k, 받은것);
  return 받은것;
}

// ---------------------------------------------------------------------------
// 가격지수 (시점 보정)
// ---------------------------------------------------------------------------

async function 지수JSON(url: string): Promise<{ ok: true; body: unknown } | { ok: false; 사유: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 요청시간제한);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' } });
    const text = await res.text();
    try {
      return { ok: true, body: JSON.parse(text) };
    } catch {
      return { ok: false, 사유: '가격지수 응답을 읽을 수 없어 시점 보정을 생략했습니다.' };
    }
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      return { ok: false, 사유: '가격지수 응답이 늦어 시점 보정을 생략했습니다.' };
    }
    // 인증키가 섞이지 않도록 원본 오류 메시지는 내보내지 않는다.
    return { ok: false, 사유: '가격지수를 불러오지 못해 시점 보정을 생략했습니다.' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 시군구에 해당하는 R-ONE 분류(`CLS_ID`)를 찾는다.
 *
 * 분류 코드 226개를 코드에 박아 두지 않고 응답에서 받아 지역 이름으로 맞춘다 —
 * 기관이 코드를 바꿔도 따라간다. 결과는 캐시한다.
 *
 * **한 달치씩 묻는다.** 여러 달을 한 번에 물으면 (분류 226종 × 개월 수) 행이 되어
 * 첫 페이지에 원하는 지역이 안 들어올 수 있다. 실제로 그렇게 만들었다가 로컬에서는
 * 되고 운영에서는 「지역을 찾지 못했다」가 뜨는 문제를 겪었다 — 응답 행 순서는
 * 보장되지 않는다. 한 달치는 226행이라 한 페이지에 다 들어온다.
 * 기준월에 아직 지수가 없을 수 있으므로 **최근 달부터 거꾸로** 몇 번 시도한다.
 */
async function 분류가져오기(
  설정: Parameters<typeof 지수URL>[0],
  지역코드: string,
  종료월: string,
): Promise<{ ok: true; 분류코드: string } | { ok: false; 사유: string }> {
  const 캐시된 = 분류캐시.get(`${설정.통계표}:${지역코드}`);
  if (캐시된) return { ok: true, 분류코드: 캐시된 };

  const 지역 = 시군구정보(지역코드);
  const 약칭 = 시도약칭(지역코드);
  if (!지역 || !약칭) {
    return {
      ok: false,
      사유: `지역코드 ${지역코드} 가 시군구 변환표에 없어 가격지수 지역을 특정할 수 없습니다. 시점 보정을 생략했습니다.`,
    };
  }

  let 마지막사유 = '가격지수 지역 목록을 받지 못해 시점 보정을 생략했습니다.';
  let 본분류수 = 0;
  // 지수 공표가 한두 달 늦을 수 있어 최근 달부터 거꾸로 찾는다.
  for (const 월 of 월목록(종료월, 6).reverse()) {
    const 받은것 = await 지수JSON(지수URL(설정, 월, 월));
    if (!받은것.ok) { 마지막사유 = 받은것.사유; continue; }
    const 분류들 = 분류목록파싱(받은것.body);
    if (분류들.length === 0) continue;
    본분류수 = Math.max(본분류수, 분류들.length);

    const 맞는것 = 분류찾기(분류들, 약칭, 지역.이름);
    if (맞는것) {
      분류캐시.set(`${설정.통계표}:${지역코드}`, 맞는것.코드);
      return { ok: true, 분류코드: 맞는것.코드 };
    }
    // 분류가 너무 적으면 샘플 모드다 — 인증키가 전달되지 않은 것이다.
    // (키 없이 부르면 포털이 오류 없이 5행만 준다. 2026-11-09 확인)
    if (분류들.length < 20) {
      return {
        ok: false,
        사유:
          `가격지수 응답에 지역이 ${분류들.length}개만 와서 시점 보정을 생략했습니다. ` +
          `인증키가 서버에 전달되지 않아 샘플 응답을 받은 것으로 보입니다 — ${REB_ENV.인증키} 환경변수를 확인해 주세요.`,
      };
    }
    // 분류는 충분히 왔는데 그 지역이 없다 → 통계표가 그 지역을 담지 않는다.
    return {
      ok: false,
      사유: `${시군구이름(지역코드)} 가 가격지수 통계표(${설정.통계표})의 지역 목록 ${분류들.length}개에 없어 시점 보정을 생략했습니다. 다른 지역 지수로 환산하지 않았습니다.`,
    };
  }
  return { ok: false, 사유: 마지막사유 };
}

async function 지수가져오기(지역코드: string, 기준월: string, 시작월: string): Promise<{ 지수들: 월지수[] } | { 사유: string }> {
  const 설정상태 = 지수설정읽기();
  if (!설정상태.사용가능) return { 사유: 설정상태.사유 };
  const 설정 = 설정상태.설정;

  const 분류 = await 분류가져오기(설정, 지역코드, 기준월);
  if (!분류.ok) return { 사유: 분류.사유 };

  const k = `${설정.통계표}:${설정.항목}:${분류.분류코드}:${시작월}:${기준월}`;
  const 있는것 = 지수캐시.get(k);
  if (있는것) return { 지수들: 있는것 };

  const 받은것 = await 지수JSON(지수URL(설정, 시작월, 기준월, 분류.분류코드));
  if (!받은것.ok) return { 사유: 받은것.사유 };
  const 파싱 = 지수응답파싱(받은것.body);
  if (!파싱.ok) return { 사유: 파싱.사유 };
  지수캐시.set(k, 파싱.지수들);
  return { 지수들: 파싱.지수들 };
}

/** 보정은 거래가 오래됐을 때만 시도한다 — T2·T3 이거나 최근 거래가 6개월보다 오래됐을 때. */
function 보정필요(단계: 단계결과, 기준월: string): boolean {
  if (단계.거래.length === 0) return false;
  if (단계.tier === 'T2' || 단계.tier === 'T3') return true;
  const 월들 = 단계.거래.map(t => 거래월(t.거래일)).filter(m => /^\d{6}$/.test(m)).sort();
  const 최근 = 월들[월들.length - 1];
  return 최근 !== undefined && 개월차(최근, 기준월) > 6;
}

// ---------------------------------------------------------------------------
// GET
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  // 로그인한 플래너만 조회한다 — 공개 프록시가 되어 인증키 할당량이 소모되지 않게.
  if (!(await getSession())) {
    return 오류(401, '로그인이 필요합니다. 다시 로그인한 뒤 조회해 주세요.');
  }

  const q = Object.fromEntries(request.nextUrl.searchParams.entries());
  const 검증 = 조건검증(q);
  if (!검증.ok) return 오류(400, 검증.메시지);
  const { 조건 } = 검증;

  // 직거래 제외는 기본 켬. ?직거래=포함 또는 ?includeDirect=1 로 끌 수 있다.
  const 직거래값 = (q.직거래 ?? q.includeDirect ?? '').trim();
  const 직거래제외 = !(직거래값 === '포함' || 직거래값 === '1' || 직거래값 === 'true');

  const 키 = process.env.MOLIT_REAL_ESTATE_API_KEY?.trim();
  const 개발모드 = process.env.NODE_ENV !== 'production';
  const 기준월 = 이번달();
  const 폴백키 = 조건키(조건, 직거래제외);

  // 인증키가 없을 때: 개발 모드에서만 fixture 를 쓰고 「데모 데이터」로 표시한다.
  if (!키) {
    if (!개발모드) {
      return 오류(
        503,
        '실거래가 조회 설정이 아직 끝나지 않았습니다.',
        '공공데이터포털에서 아파트 매매 실거래가 API 활용신청 후 MOLIT_REAL_ESTATE_API_KEY 환경변수를 등록해 주세요.',
      );
    }
    const 거래들 = 거래목록파싱(fixtureXml());
    return Response.json(
      응답만들기({
        거래들, 조건, 직거래제외, 기준월, 데모: true, 잘림: false, 캐시: false,
        보정: 보정생략([], 기준월, '개발용 데모 데이터에는 시점 보정을 적용하지 않습니다.'),
        출처: '개발용 데모 데이터 (실제 시세가 아닙니다)',
        가져온개월: 조건.개월수,
      }),
    );
  }

  // --- 실거래 모으기 (월별 캐시 재사용, 필요한 단계에서만 기간 확대) ---
  const 모은거래: 실거래[] = [];
  const 받은월 = new Set<string>();
  let 잘림 = false;

  async function 개월확보(개월수: number): Promise<void> {
    const 쓸개월 = Math.min(개월수, 상한.확장개월);
    for (const 월 of 월목록(조건.종료월, 쓸개월)) {
      if (받은월.has(월)) continue;
      const { 거래, 잘림: 월잘림 } = await 월가져오기(조건.지역코드, 월, 키!);
      받은월.add(월);
      모은거래.push(...거래);
      잘림 = 잘림 || 월잘림;
      if (모은거래.length >= 상한.거래건수) { 잘림 = true; return; }
    }
  }

  let 가져온개월 = 조건.개월수;
  let 단계: 단계결과;
  try {
    await 개월확보(가져온개월);
    단계 = 단계실행(모은거래, 조건, { 직거래제외, 기간표기: 기간표기(조건, 가져온개월), 가져온개월 });

    // 통과한 단계가 없고 더 긴 기간을 보는 단계가 남아 있으면 그만큼만 더 받는다.
    for (let i = 0; i < 2; i += 1) {
      const 더 = 더필요한개월(단계, 조건, 가져온개월);
      if (더 === null) break;
      await 개월확보(더);
      가져온개월 = 더;
      단계 = 단계실행(모은거래, 조건, { 직거래제외, 기간표기: 기간표기(조건, 가져온개월), 가져온개월 });
    }
  } catch (e) {
    // --- 장애 대비: 마지막 성공 결과를 돌려준다 ---
    const 폴백 = 폴백캐시.get(폴백키);
    if (폴백쓸수있나(폴백)) {
      return Response.json({ ...폴백!.본문, 캐시: true, 폴백: 폴백메타만들기(폴백!) });
    }
    if (e instanceof PortalError) return 오류(502, 포털오류메시지(e.코드, e.원문), 수동안내());
    if (e instanceof Error && e.name === 'AbortError') {
      return 오류(504, '공공데이터포털 응답이 늦어 조회를 멈췄습니다. 조회 기간을 줄이고 다시 시도해 주세요.', 수동안내());
    }
    return 오류(502, '실거래가를 불러오지 못했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.', 수동안내());
  }

  // --- 시점 보정 ---
  let 보정: 보정결과 = 보정생략(단계.거래, 기준월, '시점 보정이 필요하지 않은 최근 거래입니다.');
  if (보정필요(단계, 기준월)) {
    // 지수는 거래가 있는 기간을 덮어야 한다 — 가져온 개월 + 여유 한 달.
    const 지수시작월 = 월목록(조건.종료월, Math.min(가져온개월 + 1, 상한.확장개월 + 1))[0]!;
    const 지수 = await 지수가져오기(조건.지역코드, 기준월, 지수시작월);
    보정 = '사유' in 지수
      ? 보정생략(단계.거래, 기준월, 지수.사유)
      : 시점보정(단계.거래, 지수.지수들, 기준월);
    if (!보정.적용) 보정 = 보정생략(단계.거래, 기준월, 보정.사유);
  }

  const 본문 = 응답만들기({
    거래들: 모은거래, 조건, 직거래제외, 기준월, 데모: false, 잘림, 캐시: false,
    보정, 출처: MOLIT_SOURCE_LABEL, 가져온개월, 단계미리계산: 단계,
  });

  폴백캐시.set(폴백키, { 본문: { ...본문, 캐시: true }, 조회시각: Date.now() });
  return Response.json(본문);
}

// ---------------------------------------------------------------------------
// 응답 만들기
// ---------------------------------------------------------------------------

function 기간표기(조건: 조회조건, 개월수: number): string {
  const 월들 = 월목록(조건.종료월, Math.min(개월수, 상한.확장개월));
  const f = (m: string) => `${m.slice(0, 4)}-${m.slice(4, 6)}`;
  const 처음 = 월들[0];
  const 마지막 = 월들[월들.length - 1];
  return 처음 && 마지막 ? `${f(처음)} ~ ${f(마지막)}` : '';
}

function 수동안내(): string {
  return `금액을 직접 입력하거나 ${공식링크.실거래가공개시스템.이름}(${공식링크.실거래가공개시스템.url})에서 확인해 주세요.`;
}

function 최근거래개월(단계: 단계결과, 기준월: string): number | null {
  const 월들 = 단계.거래.map(t => 거래월(t.거래일)).filter(m => /^\d{6}$/.test(m)).sort();
  const 최근 = 월들[월들.length - 1];
  return 최근 === undefined ? null : Math.max(0, 개월차(최근, 기준월));
}

type 응답입력 = {
  거래들: 실거래[];
  조건: 조회조건;
  직거래제외: boolean;
  기준월: string;
  데모: boolean;
  잘림: boolean;
  캐시: boolean;
  보정: 보정결과;
  출처: string;
  가져온개월: number;
  단계미리계산?: 단계결과;
};

function 응답만들기(input: 응답입력): Record<string, unknown> {
  const { 거래들, 조건, 직거래제외, 기준월, 데모, 잘림, 캐시, 보정, 출처, 가져온개월 } = input;
  const 기간 = 기간표기(조건, 가져온개월);
  const 단계 = input.단계미리계산
    ?? 단계실행(거래들, 조건, { 직거래제외, 기간표기: 기간, 가져온개월 });

  // 기존 구조(일치/참고/해제제외/해제제외전체)를 그대로 유지한다 — 화면과 테스트가 쓴다.
  const 결과: 조회결과 = 결과만들기(거래들, 조건, { 데모, 잘림 });

  const 개월 = 최근거래개월(단계, 기준월);
  const 등급: 등급결과 = 등급판정(단계.tier, 단계.거래.length, 개월);

  return {
    결과,
    단계: {
      tier: 단계.tier,
      라벨: 단계.라벨,
      설명: 단계.설명,
      단가환산: 단계.단가환산,
      제곱미터당중간값: 단계.제곱미터당중간값,
      대표금액: 단계.대표금액,
      목표면적: 단계.목표면적,
      단지못찾음: 단계.단지못찾음,
      거래: 단계.거래,
      집계: 단계.집계,
      해제제외: 단계.해제제외,
      시도: 단계.시도,
    },
    정제: {
      직거래제외적용: 직거래제외,
      직거래제외: 단계.직거래제외,
      이상치제외: 단계.이상치제외,
      이상치범위: 단계.이상치범위,
    },
    등급: { ...등급, 설명: 등급설명[등급.등급] },
    보정,
    단지후보: 조건.단지 ? 단지후보찾기(거래들.filter(t => !t.해제됨), 조건.단지) : [],
    지역: 시군구이름(조건.지역코드),
    가져온개월,
    캐시,
    폴백: null,
    공식링크: [공식링크.실거래가공개시스템, 공식링크.청약홈],
    출처,
    안내: MOLIT_GUIDE_URL,
    지수안내: REB_GUIDE_URL,
    지수코드안내: REB_CODE_URL,
  };
}
