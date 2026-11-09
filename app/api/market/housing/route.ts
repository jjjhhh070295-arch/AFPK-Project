/**
 * 아파트 매매 실거래가 조회 — 서버 Route Handler.
 *
 * 브라우저에서 공공데이터 API 를 직접 부르지 않는다. 인증키는 이 파일에서만
 * 환경변수로 읽고 응답 본문·로그·클라이언트에 내보내지 않는다.
 *
 * 인증키 환경변수: MOLIT_REAL_ESTATE_API_KEY (.env.example 참고)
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
  조건검증,
  조회월들,
  전체건수,
  헤더읽기,
  type 실거래,
  type 조회결과,
  type 조회조건,
} from '@/lib/market/housing';
import { fixtureXml } from '@/lib/market/housing-fixture';

/** 요청마다 실행한다 — 조회 기준시각을 결과에 담아야 한다. */
export const dynamic = 'force-dynamic';

const 요청시간제한 = 8_000;
const 캐시수명 = 10 * 60 * 1000;

type 캐시항목 = { 결과: 조회결과; 만료: number };
const 캐시 = new Map<string, 캐시항목>();

function 캐시키(조건: 조회조건): string {
  return JSON.stringify([조건.지역코드, 조건.종료월, 조건.개월수, 조건.단지 ?? '', 조건.전용면적최소 ?? '', 조건.전용면적최대 ?? '']);
}

function 오류(상태: number, 메시지: string, 안내?: string) {
  return Response.json({ 오류: 메시지, ...(안내 ? { 안내 } : {}) }, { status: 상태 });
}

/** 공공데이터포털 공통 오류 코드를 한국어 상태로 바꾼다. */
function 포털오류메시지(코드: string, 원문: string): string {
  switch (코드) {
    case '30':
      return '등록되지 않은 인증키입니다. 공공데이터포털에서 발급한 키인지, 이 API 활용신청이 승인되었는지 확인해 주세요.';
    case '31':
      return '인증키 사용 기간이 만료되었습니다. 공공데이터포털에서 연장해 주세요.';
    case '22':
      return '오늘 조회 한도를 넘었습니다. 잠시 뒤에 다시 시도해 주세요.';
    case '20':
      return '이 인증키로는 해당 서비스에 접근할 수 없습니다. 활용신청 승인 상태를 확인해 주세요.';
    case '04':
    case '12':
      return '공공데이터포털에서 서비스를 찾을 수 없다고 응답했습니다. 잠시 뒤에 다시 시도해 주세요.';
    default:
      return `공공데이터포털이 오류로 응답했습니다${원문 ? ` (${원문})` : ''}. 잠시 뒤에 다시 시도해 주세요.`;
  }
}

async function 월조회(조건: 조회조건, 계약월: string, 키: string): Promise<{ 거래: 실거래[]; 잘림: boolean }> {
  const url = new URL(MOLIT_ENDPOINT);
  url.searchParams.set('serviceKey', 키);
  url.searchParams.set('LAWD_CD', 조건.지역코드);
  url.searchParams.set('DEAL_YMD', 계약월);
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('numOfRows', String(상한.페이지크기));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 요청시간제한);
  let xml: string;
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/xml' },
    });
    if (!res.ok) throw new Error(`상태 ${res.status}`);
    xml = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const 헤더 = 헤더읽기(xml);
  // 정상 코드는 '000' 또는 '00'. 그 밖의 코드는 포털 오류다.
  if (헤더.코드 && !['000', '00', '0'].includes(헤더.코드)) {
    throw new PortalError(헤더.코드, 헤더.메시지);
  }

  const 전체 = 전체건수(xml);
  return {
    거래: 거래목록파싱(xml),
    잘림: 전체 !== null && 전체 > 상한.페이지크기,
  };
}

class PortalError extends Error {
  constructor(public 코드: string, public 원문: string) {
    super(`포털 오류 ${코드}`);
  }
}

export async function GET(request: NextRequest) {
  // 로그인한 플래너만 조회한다 — 공개 프록시가 되어 인증키 할당량이 소모되지 않게.
  if (!(await getSession())) {
    return 오류(401, '로그인이 필요합니다. 다시 로그인한 뒤 조회해 주세요.');
  }

  const q = Object.fromEntries(request.nextUrl.searchParams.entries());
  const 검증 = 조건검증(q);
  if (!검증.ok) return 오류(400, 검증.메시지);
  const { 조건 } = 검증;

  const 키 = process.env.MOLIT_REAL_ESTATE_API_KEY?.trim();
  const 개발모드 = process.env.NODE_ENV !== 'production';

  const 캐시된 = 캐시.get(캐시키(조건));
  if (캐시된 && 캐시된.만료 > Date.now()) {
    return Response.json({ 결과: 캐시된.결과, 출처: MOLIT_SOURCE_LABEL, 안내: MOLIT_GUIDE_URL, 캐시: true });
  }

  // 인증키가 없을 때: 개발 모드에서만 fixture 를 쓰고 「데모 데이터」로 표시한다.
  if (!키) {
    if (!개발모드) {
      return 오류(
        503,
        '실거래가 조회 설정이 아직 끝나지 않았습니다.',
        '공공데이터포털에서 아파트 매매 실거래가 API 활용신청 후 MOLIT_REAL_ESTATE_API_KEY 환경변수를 등록해 주세요.',
      );
    }
    // fixture 는 네트워크를 타지 않으므로 캐시하지 않는다 — 매번 새 조회시각을 준다.
    const 결과 = 결과만들기(거래목록파싱(fixtureXml()), 조건, { 데모: true, 잘림: false });
    return Response.json({ 결과, 출처: '개발용 데모 데이터 (실제 시세가 아닙니다)', 안내: MOLIT_GUIDE_URL, 캐시: false });
  }

  const 월들 = 조회월들(조건);
  const 모은거래: 실거래[] = [];
  let 잘림 = false;
  try {
    for (const 월 of 월들) {
      const { 거래, 잘림: 월잘림 } = await 월조회(조건, 월, 키);
      모은거래.push(...거래);
      잘림 = 잘림 || 월잘림;
      if (모은거래.length >= 상한.거래건수) {
        잘림 = true;
        break;
      }
    }
  } catch (e) {
    if (e instanceof PortalError) {
      return 오류(502, 포털오류메시지(e.코드, e.원문));
    }
    if (e instanceof Error && e.name === 'AbortError') {
      return 오류(504, '공공데이터포털 응답이 늦어 조회를 멈췄습니다. 조회 기간을 줄이고 다시 시도해 주세요.');
    }
    // 인증키가 섞여 들어가지 않도록 원본 오류 메시지는 내보내지 않는다.
    return 오류(502, '실거래가를 불러오지 못했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.');
  }

  const 결과 = 결과만들기(모은거래.slice(0, 상한.거래건수), 조건, { 데모: false, 잘림 });
  캐시.set(캐시키(조건), { 결과, 만료: Date.now() + 캐시수명 });
  return Response.json({ 결과, 출처: MOLIT_SOURCE_LABEL, 안내: MOLIT_GUIDE_URL, 캐시: false });
}
