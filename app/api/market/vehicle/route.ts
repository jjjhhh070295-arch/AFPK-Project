/**
 * 자동차 시세 조회 — 서버 Route Handler.
 *
 * provider 는 `VEHICLE_MARKET_PROVIDER` 환경변수로 고른다. 현재 등록된 것은
 * `manual` 하나다. 허가받은 API 가 생기면 `lib/market/vehicle.ts` 에
 * provider 를 추가하면 이 경로와 화면은 그대로 쓸 수 있다.
 */

import type { NextRequest } from 'next/server';

import { getSession } from '@/lib/auth';
import { selectProvider, 차량조건검증 } from '@/lib/market/vehicle';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!(await getSession())) {
    return Response.json({ 오류: '로그인이 필요합니다. 다시 로그인한 뒤 조회해 주세요.' }, { status: 401 });
  }

  const 검증 = 차량조건검증(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!검증.ok) return Response.json({ 오류: 검증.메시지 }, { status: 400 });

  const provider = selectProvider();
  try {
    const 결과 = await provider.search(검증.입력);
    return Response.json({ 결과 });
  } catch {
    // provider 내부 오류 메시지는 인증정보가 섞일 수 있으므로 내보내지 않는다.
    return Response.json(
      { 오류: `자동차 시세 조회(${provider.name})에 실패했습니다. 잠시 뒤에 다시 시도하거나 금액을 직접 입력해 주세요.` },
      { status: 502 },
    );
  }
}
