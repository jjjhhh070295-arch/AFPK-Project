/**
 * 공개 예시 경로 — 로그인 없이 열리는 읽기 전용 데모.
 *
 * `/clients/*` 밖에 있으므로 `app/clients/layout.tsx` 의 로그인 게이트를 타지 않는다.
 * 세션을 읽지 않으므로 `LIFEPLAN_SESSION_SECRET` 상태와도 무관하게 열린다.
 *
 * `?step=` 은 **서버에서** 읽어 초기 화면을 정한다. 클라이언트에서 `useSearchParams` 로
 * 읽으면 이 경로가 정적으로 미리 렌더되면서 본문이 Suspense fallback 으로 굳어
 * 첫 응답 HTML 에 6단계 내용이 담기지 않는다 — 심사위원이 처음 보는 화면이므로
 * 서버에서 완성된 HTML 을 보내는 쪽을 택했다.
 */

import type { Metadata } from 'next';
import DemoWorkspace from '@/components/portal/DemoWorkspace';
import { DEMO_BADGE } from '@/lib/demo';
import { stepFromParam } from '@/lib/steps';

export const metadata: Metadata = {
  title: `라이프플랜 AI — ${DEMO_BADGE}`,
  description: '가명 고객 김OO 부부(LP-2026-0004)의 재무설계 6단계를 로그인 없이 읽기 전용으로 봅니다.',
};

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string | string[] }> }) {
  const { step } = await searchParams;
  return <DemoWorkspace initialStep={stepFromParam(Array.isArray(step) ? step[0] : step)} />;
}
