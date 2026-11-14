/**
 * 단지명 자동완성 — 서버 Route Handler (로드맵 E2 · 9쪽 1차 구현).
 *
 * 흐름: 브라우저 → 이 라우트 → 지역별 월 거래 캐시 → (모자라면) MOLIT 조회.
 *
 * 범위
 * - **지역을 좁힌 이름 검색**이다. 지역코드(법정동 앞 5자리)가 반드시 필요하다.
 * - 전국 단지 이름만으로 찾는 기능은 **범위 밖**이다. MOLIT 은 지역·계약월 기반
 *   거래 조회이고 REB 는 통계 지수라서, 키만 연결해도 전국 단지 목록이 생기지 않는다
 *   (로드맵 9쪽 S4·S5). 전국 검색은 별도 단지 데이터를 확보한 뒤 확장한다.
 * - 같은 이름은 **주소(법정동 + 지번)로 구분**해서 내려준다.
 * - 매 키 입력마다 전국을 요청하지 않는다. 한 지역·최근 12개월만 본다.
 *   이미 캐시에 있으면 호출하지 않는다.
 *
 * 인증키는 이 파일에서만 환경변수로 읽고 응답·로그에 넣지 않는다.
 */

import type { NextRequest } from 'next/server';

import { getSession } from '@/lib/auth';
import { 거래목록파싱, 상한, 이번달, 월목록 } from '@/lib/market/housing';
import { fixtureXml } from '@/lib/market/housing-fixture';
import { 시군구정보 } from '@/lib/market/lawd';
import {
  PortalError,
  거래모으기,
  단지검색,
  단지색인,
  동명단지,
  캐시된거래,
} from '@/lib/market/molit-source';

/** 요청마다 실행한다 — 조회 기준시각을 결과에 담아야 한다. */
export const dynamic = 'force-dynamic';

/** 자동완성은 가볍게 — 기본 6개월, 최대 12개월만 본다. */
const 기본개월 = 6;
const 최대개월 = 12;
const 최대결과 = 20;

function 오류(상태: number, 메시지: string, 안내?: string) {
  return Response.json({ 오류: 메시지, ...(안내 ? { 안내 } : {}) }, { status: 상태 });
}

export type 자동완성응답 = {
  지역코드: string;
  지역: string;
  질의: string;
  후보: {
    단지: string;
    주소: string;
    건수: number;
    면적들: number[];
    최근거래월: string;
    건축연도: number | null;
    /** 같은 이름이 둘 이상이라 주소를 함께 보여 줘야 하는지 */
    동명: boolean;
  }[];
  /** 더 있는지 — 최대 결과 수를 넘었는지 */
  더있음: boolean;
  가져온개월: number;
  /** API 를 부르지 않고 캐시로만 답했는지 */
  캐시: boolean;
  데모: boolean;
  조회시각: string;
  안내: string;
  범위: string;
};

export async function GET(request: NextRequest) {
  // 로그인한 플래너만 조회한다 — 공개 프록시가 되어 인증키 할당량이 소모되지 않게.
  if (!(await getSession())) {
    return 오류(401, '로그인이 필요합니다. 다시 로그인한 뒤 조회해 주세요.');
  }

  const q = request.nextUrl.searchParams;
  const 지역코드 = (q.get('지역코드') ?? q.get('lawdCd') ?? '').trim();
  if (!/^\d{5}$/.test(지역코드)) {
    return 오류(
      400,
      '지역을 먼저 골라 주세요. 단지명 검색은 지역(시·군·구) 안에서만 찾습니다.',
      '전국 단지 이름만으로 찾는 기능은 아직 범위 밖입니다. 지역을 고르면 그 지역의 최근 거래에서 단지명을 찾아 드립니다.',
    );
  }
  const 질의 = (q.get('q') ?? q.get('단지') ?? q.get('aptNm') ?? '').trim();
  if (질의.length > 60) return 오류(400, '단지명이 너무 깁니다.');

  const 개월원본 = (q.get('개월수') ?? q.get('months') ?? '').trim();
  const 개월수 = 개월원본 === '' ? 기본개월 : Number(개월원본);
  if (!Number.isInteger(개월수) || 개월수 < 1 || 개월수 > 최대개월) {
    return 오류(400, `조회 기간은 1~${최대개월}개월 사이로 입력해 주세요.`);
  }

  const 종료월 = 이번달();
  const 지역 = 시군구정보(지역코드);
  const 키 = process.env.MOLIT_REAL_ESTATE_API_KEY?.trim();
  const 개발모드 = process.env.NODE_ENV !== 'production';

  const 공통 = {
    지역코드,
    지역: 지역 ? `${지역.시도} ${지역.이름}` : 지역코드,
    질의,
    범위:
      '지역(시·군·구) 안에서 최근 거래된 단지명만 찾습니다. 거래가 없던 단지는 목록에 없습니다. 전국 단지 검색은 범위 밖입니다.',
  };

  // 인증키가 없을 때: 개발 모드에서만 fixture 를 쓰고 「데모 데이터」로 표시한다.
  if (!키) {
    if (!개발모드) {
      return 오류(
        503,
        '단지명 검색 설정이 아직 끝나지 않았습니다.',
        // 어떤 설정이 필요한지는 docs/VERIFICATION.md 10.3 과 .env.example 에 있다.
        // 화면에는 고객이 할 수 있는 일만 적는다.
        '단지명은 직접 입력해도 조회할 수 있습니다. 설정은 관리자에게 문의해 주세요.',
      );
    }
    const 색인 = 단지색인(거래목록파싱(fixtureXml()));
    return Response.json(응답만들기(공통, 색인, 질의, 개월수, true, true));
  }

  // 캐시에 이미 있는 달로 먼저 답한다 — 키 입력마다 API 를 부르지 않는다.
  const 캐시 = 캐시된거래(지역코드, 종료월, 개월수);
  const 필요한달 = 월목록(종료월, Math.min(개월수, 상한.확장개월)).length;
  if (캐시.받은월.length >= 필요한달) {
    return Response.json(응답만들기(공통, 단지색인(캐시.거래), 질의, 캐시.받은월.length, false, true));
  }

  try {
    const 받은것 = await 거래모으기(지역코드, 종료월, 개월수, 키);
    return Response.json(응답만들기(공통, 단지색인(받은것.거래), 질의, 받은것.받은월.length, false, false));
  } catch (e) {
    // 캐시에 일부라도 있으면 그걸로 답하고 캐시임을 알린다.
    if (캐시.거래.length > 0) {
      return Response.json(응답만들기(공통, 단지색인(캐시.거래), 질의, 캐시.받은월.length, false, true));
    }
    if (e instanceof PortalError) {
      return 오류(502, '단지명을 불러오지 못했습니다. 잠시 뒤 다시 시도하거나 단지명을 직접 입력해 주세요.');
    }
    if (e instanceof Error && e.name === 'AbortError') {
      return 오류(504, '응답이 늦어 단지명 검색을 멈췄습니다. 단지명을 직접 입력할 수 있습니다.');
    }
    return 오류(502, '단지명을 불러오지 못했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.');
  }
}

function 응답만들기(
  공통: Pick<자동완성응답, '지역코드' | '지역' | '질의' | '범위'>,
  색인: ReturnType<typeof 단지색인>,
  질의: string,
  가져온개월: number,
  데모: boolean,
  캐시: boolean,
): 자동완성응답 {
  const 걸린것 = 단지검색(색인, 질의, 최대결과 + 1);
  const 더있음 = 걸린것.length > 최대결과;
  const 보낼것 = 걸린것.slice(0, 최대결과);
  const 동명 = 동명단지(보낼것);
  return {
    ...공통,
    후보: 보낼것.map(r => ({
      단지: r.단지,
      주소: r.주소,
      건수: r.건수,
      면적들: r.면적들,
      최근거래월: r.최근거래월,
      건축연도: r.건축연도,
      동명: 동명.has(r.단지),
    })),
    더있음,
    가져온개월,
    캐시,
    데모,
    조회시각: new Date().toISOString(),
    안내: 데모
      ? '개발용 데모 데이터입니다. 실제 단지가 아닙니다.'
      : `${가져온개월}개월 거래에서 찾은 단지명입니다. 조회일 기준이며 확정 목록이 아닙니다.`,
  };
}
