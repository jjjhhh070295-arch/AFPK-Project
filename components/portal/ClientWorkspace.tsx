'use client';
import Link from 'next/link';
import { useClientStore } from './ClientStoreProvider';
import { PlanProvider } from '../PlanContext';
import PersonaPreview from '../preview/PersonaPreview';
import Header from './Header';
import s from './portal.module.css';
export default function ClientWorkspace({ clientId }: { clientId: string }) {
  const store = useClientStore();
  const data = store.로딩 ? null : { clients: store.clients, error: store.error };
  if (!data) return <><Header signedIn /><p className={s.loading}>고객의 재무계획을 불러오는 중…</p></>;
  const client = data.clients.find(c=>c.id === clientId);
  if (!client) return <><Header signedIn /><main className={s.page}><div className={s.empty}><h1>고객을 찾을 수 없어요.</h1><p>이 브라우저에 등록된 고객인지 확인해 주세요.</p><Link className={s.primary} href="/clients">고객 목록으로</Link></div></main></>;
  return <PlanProvider client={client} onUpdate={updater=>{ void store.갱신(clientId, updater); }}><PersonaPreview storageError={data.error} /></PlanProvider>;
}
