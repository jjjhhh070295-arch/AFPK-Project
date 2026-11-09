import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { db사용중 } from '@/lib/db/supabase';
import ClientStoreProvider from '@/components/portal/ClientStoreProvider';

/**
 * 로그인 게이트 + 고객 저장소 공급자.
 *
 * 어디에 저장할지는 **서버가 환경변수를 보고 판단**해서 내려준다. 브라우저가
 * 공개 변수 같은 간접 신호로 추측하지 않는다.
 */
export default async function ClientsLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSession())) redirect('/login');
  return <ClientStoreProvider kind={db사용중() ? 'db' : 'local'}>{children}</ClientStoreProvider>;
}
