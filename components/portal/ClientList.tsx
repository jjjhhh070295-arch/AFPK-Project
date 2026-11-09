'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useClientStore } from './ClientStoreProvider';
import { goalLabel, selectedGoals, type FinancialGoal } from '@/lib/goals';
import Header from './Header';
import s from './portal.module.css';

/** 선택한 목표를 최대 3개까지 적고 나머지는 +N 으로 줄인다. */
function goalSummary(goals: FinancialGoal[]): string {
  const 선택 = selectedGoals(goals);
  if (선택.length === 0) return '선택한 목표 없음';
  const 앞 = 선택.slice(0, 3).map(goalLabel).join(' · ');
  const 나머지 = 선택.length - 3;
  return 나머지 > 0 ? `${앞} +${나머지}` : 앞;
}

export default function ClientList() {
  const store = useClientStore();
  const [query,setQuery] = useState('');
  const [가져온결과, set가져온결과] = useState<string | null>(null);
  const data = store.로딩 ? null : { clients: store.clients, error: store.error };
  const clients = store.clients;
  const filtered = clients.filter(c => `${c.name} ${c.id} ${c.notes}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <><Header signedIn /><main className={s.page}><div className={s.pageTitle}><div><span className={s.eyebrow}>YOUR CLIENTS, THEIR NEXT CHAPTER</span><h1>고객과 함께 만드는 내일</h1><p>새로운 고객을 만나고, 진행 중인 재무계획을 이어가세요.</p></div><Link href="/clients/new" className={s.primary}>＋ 새 고객 등록</Link></div>
  <div className={s.summaryStrip}><div><span>전체 고객</span><strong>{clients.length}<small>명</small></strong></div><div><span>직접 등록한 고객</span><strong>{clients.filter(c=>!c.isExample).length}<small>명</small></strong></div><div><span>예시 고객</span><strong>{clients.filter(c=>c.isExample).length}<small>명</small></strong></div></div>
  {data?.error && <p role="alert" className={s.error}>{data.error}</p>}
  {store.종류 === 'db' && store.브라우저고객수 > 0 && (
    <div className={s.notice}>
      <b>이 브라우저에 저장된 고객 {store.브라우저고객수}명이 있습니다.</b>
      <p>계정으로 옮기면 다른 기기에서도 이어서 볼 수 있어요. 이미 계정에 있는 고객은 덮어쓰지 않습니다.</p>
      <button type="button" className={s.secondary} onClick={async () => {
        const r = await store.가져오기();
        set가져온결과(`${r.넣음}명을 계정으로 가져왔습니다.${r.건너뜀 > 0 ? ` 이미 있는 ${r.건너뜀}명은 그대로 두었습니다.` : ''}`);
      }}>이 브라우저의 고객 {store.브라우저고객수}명을 계정으로 가져오기</button>
    </div>
  )}
  {가져온결과 && <p className={s.notice} role="status">{가져온결과}</p>}
  <section className={s.listPanel}><div className={s.listToolbar}><h2>고객 목록 <span className={s.pill}>{filtered.length}</span></h2><input type="search" aria-label="고객 검색" className={s.search} placeholder="이름, 고객 번호, 메모로 검색" value={query} onChange={e=>setQuery(e.target.value)} /></div>
  {!data ? <p className={s.empty}>고객 목록을 불러오는 중…</p> : filtered.length === 0 ? <div className={s.empty}><b>검색 결과가 없어요.</b><p>다른 이름으로 검색하거나 새 고객을 등록해 주세요.</p><button className={s.secondary} onClick={()=>setQuery('')}>전체 고객 보기</button></div> : filtered.map(c=><article key={c.id} className={s.clientRow}><div className={s.clientIdentity}><span className={s.avatar}>{c.name.slice(0,1)}</span><div><h3>{c.name}{c.isExample && <span className={s.pill}>예시 고객</span>}</h3><p>{c.id} · {c.settings.selected} · {c.input.시작연도}년 시작</p></div></div><div className={s.clientMeta}><small>재무목표</small><b>{goalSummary(c.goals)}</b></div><div className={s.clientMeta}><small>최근 수정</small><b>{new Date(c.updatedAt).toLocaleDateString('ko-KR')}</b></div><div className={s.rowLinks}><Link href={`/clients/${c.id}/edit`}>정보 수정</Link><Link href={`/clients/${c.id}`}>상담 열기 ↗</Link></div></article>)}
  </section><p className={s.storageNote}>{store.종류 === 'db' ? '고객 정보와 설계 조건은 로그인한 계정에 저장됩니다. 다른 기기에서도 같은 계정으로 이어서 볼 수 있어요.' : '고객 정보와 설계 조건은 이 브라우저에 저장됩니다.'} 김OO 부부는 흐름을 살펴보기 위한 예시 고객입니다. 대회 데모 기간에는 실명·연락처 등 실제 개인정보를 입력하지 마세요.</p></main></>;
}
