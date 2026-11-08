'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useClients } from '@/lib/client-store';
import Header from './Header';
import s from './portal.module.css';
export default function ClientList() {
  const data = useClients();
  const [query,setQuery] = useState('');
  const clients = data?.clients ?? [];
  const filtered = clients.filter(c => `${c.name} ${c.id} ${c.notes}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <><Header signedIn /><main className={s.page}><div className={s.pageTitle}><div><span className={s.eyebrow}>YOUR CLIENTS, THEIR NEXT CHAPTER</span><h1>고객과 함께 만드는 내일</h1><p>새로운 고객을 만나고, 진행 중인 재무계획을 이어가세요.</p></div><Link href="/clients/new" className={s.primary}>＋ 새 고객 등록</Link></div>
  <div className={s.summaryStrip}><div><span>전체 고객</span><strong>{clients.length}<small>명</small></strong></div><div><span>직접 등록한 고객</span><strong>{clients.filter(c=>!c.isExample).length}<small>명</small></strong></div><div><span>예시 고객</span><strong>{clients.filter(c=>c.isExample).length}<small>명</small></strong></div></div>
  {data?.error && <p role="alert" className={s.error}>{data.error}</p>}
  <section className={s.listPanel}><div className={s.listToolbar}><h2>고객 목록 <span className={s.pill}>{filtered.length}</span></h2><input type="search" aria-label="고객 검색" className={s.search} placeholder="이름, 고객 번호, 메모로 검색" value={query} onChange={e=>setQuery(e.target.value)} /></div>
  {!data ? <p className={s.empty}>고객 목록을 불러오는 중…</p> : filtered.length === 0 ? <div className={s.empty}><b>검색 결과가 없어요.</b><p>다른 이름으로 검색하거나 새 고객을 등록해 주세요.</p><button className={s.secondary} onClick={()=>setQuery('')}>전체 고객 보기</button></div> : filtered.map(c=><article key={c.id} className={s.clientRow}><div className={s.clientIdentity}><span className={s.avatar}>{c.name.slice(0,1)}</span><div><h3>{c.name}{c.isExample && <span className={s.pill}>예시 고객</span>}</h3><p>{c.id}</p></div></div><div className={s.clientMeta}><small>선택한 주거 계획</small><b>{c.settings.selected} · {c.input.시작연도}년 시작</b></div><div className={s.clientMeta}><small>최근 수정</small><b>{new Date(c.updatedAt).toLocaleDateString('ko-KR')}</b></div><div className={s.rowLinks}><Link href={`/clients/${c.id}/edit`}>정보 수정</Link><Link href={`/clients/${c.id}`}>상담 열기 ↗</Link></div></article>)}
  </section><p className={s.storageNote}>고객 정보와 설계 조건은 이 브라우저에 저장됩니다. 김OO 부부는 흐름을 살펴보기 위한 예시 고객입니다.</p></main></>;
}
