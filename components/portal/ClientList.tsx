'use client';

/**
 * 고객관리 화면 (로드맵 C1~C4 · 10쪽).
 *
 * 바뀐 점
 * - C1: 로그인 직후 이 화면으로 온다. 「직접 등록한 고객」 카운트를 없애고 **전체 고객**이
 *   기본이다. 예시 여부는 작은 보조 태그만 둔다.
 * - C2: 제출 사례 1명을 상단 고정 카드로 두고, 아래 목록에서는 중복을 제거한다.
 *   고정 카드는 검색·정렬과 분리해 유지한다.
 * - C3: 총자산·순자산·금융자산(만원)과 자산·상담일·가나다 정렬. 정렬은 원본 숫자로 하고
 *   **미입력은 0 이 아니라 「미입력」**이다. 수정일을 상담일로 쓰지 않는다.
 * - C4: 하드코딩된 「데모 플래너」 계정 이름을 없앴다 (Header).
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';

import { useClientStore } from './ClientStoreProvider';
import { 독신예시고객, 독신예시고객ID } from '@/lib/household/single-example';
import Header from './Header';
import {
  고객검색,
  고객요약만들기,
  고객정렬,
  금융자산라벨,
  날짜칸,
  만원칸,
  목록나누기,
  정렬라벨,
  type 고객요약,
  type 정렬키,
} from '@/lib/client-list';
import s from './portal.module.css';

export default function ClientList() {
  const store = useClientStore();
  const [query, setQuery] = useState('');
  const [정렬, set정렬] = useState<정렬키>('상담일');
  const [가져온결과, set가져온결과] = useState<string | null>(null);
  const [사례알림, set사례알림] = useState<string | null>(null);
  const [독신알림, set독신알림] = useState<string | null>(null);
  const 독신있음 = store.clients.some(c => c.id === 독신예시고객ID);

  async function 독신예시추가() {
    if (store.clients.some(c => c.id === 독신예시고객ID)) {
      set독신알림('독신 예시 고객은 이미 목록에 있습니다.');
      return;
    }
    await store.저장(독신예시고객());
    set독신알림('독신 예시 고객 이도현을 추가했습니다. 기존 고객은 그대로입니다.');
  }

  const data = store.로딩 ? null : { clients: store.clients, error: store.error };
  const 요약들 = useMemo(() => store.clients.map(고객요약만들기), [store.clients]);
  const { 고정, 나머지 } = useMemo(() => 목록나누기(요약들), [요약들]);
  const 보이는목록 = useMemo(() => 고객정렬(고객검색(나머지, query), 정렬), [나머지, query, 정렬]);

  async function 제출사례로(id: string, 이름: string) {
    // 한 번에 한 명만 지정한다. 자동으로 다른 고객을 지정하지 않는다.
    for (const c of store.clients) {
      const 되어야 = c.id === id;
      if (c.submissionCase !== 되어야) await store.저장({ ...c, submissionCase: 되어야 });
    }
    set사례알림(`${이름}을 제출 사례로 지정했습니다.`);
  }

  return (
    <>
      <Header signedIn />
      <main className={s.page}>
        <div className={s.pageTitle}>
          <div>
            <span className={s.eyebrow}>YOUR CLIENTS, THEIR NEXT CHAPTER</span>
            <h1>고객과 함께 만드는 내일</h1>
            <p>새로운 고객을 만나고, 진행 중인 재무계획을 이어가세요.</p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className={s.secondary} onClick={() => void 독신예시추가()} disabled={독신있음 || store.로딩}>
              {독신있음 ? '독신 예시 고객 있음' : '독신 예시 고객 추가'}
            </button>
            <Link href="/clients/new" className={s.primary}>
              ＋ 새 고객 등록
            </Link>
          </div>
        </div>

        {data?.error && (
          <p role="alert" className={s.error}>
            {data.error}
          </p>
        )}

        {store.종류 === 'db' && store.브라우저고객수 > 0 && (
          <div className={s.notice}>
            <b>이 브라우저에 저장된 고객 {store.브라우저고객수}명이 있습니다.</b>
            <p>계정으로 옮기면 다른 기기에서도 이어서 볼 수 있어요. 이미 계정에 있는 고객은 덮어쓰지 않습니다.</p>
            <button
              type="button"
              className={s.secondary}
              onClick={async () => {
                const r = await store.가져오기();
                set가져온결과(`${r.넣음}명을 계정으로 가져왔습니다.${r.건너뜀 > 0 ? ` 이미 있는 ${r.건너뜀}명은 그대로 두었습니다.` : ''}`);
              }}
            >
              이 브라우저의 고객 {store.브라우저고객수}명을 계정으로 가져오기
            </button>
          </div>
        )}
        {독신알림 && (
          <p className={s.notice} role="status">
            {독신알림}
          </p>
        )}

        {가져온결과 && (
          <p className={s.notice} role="status">
            {가져온결과}
          </p>
        )}
        {사례알림 && (
          <p className={s.notice} role="status">
            {사례알림}
          </p>
        )}

        {고정 && <SubmissionCard 요약={고정} />}

        <section className={s.listPanel}>
          <div className={s.listToolbar}>
            <h2>
              전체 고객 <span className={s.pill}>{보이는목록.length}</span>
            </h2>
            <div className={s.toolbarControls}>
              <label className={s.sortLabel}>
                <span>정렬</span>
                <select value={정렬} onChange={e => set정렬(e.target.value as 정렬키)} aria-label="고객 목록 정렬">
                  {(Object.keys(정렬라벨) as 정렬키[]).map(k => (
                    <option key={k} value={k}>
                      {정렬라벨[k]}
                    </option>
                  ))}
                </select>
              </label>
              <input
                type="search"
                aria-label="고객 검색"
                className={s.search}
                placeholder="이름, 고객 번호, 목표로 검색"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </div>
          </div>

          {!data ? (
            <p className={s.empty}>고객 목록을 불러오는 중…</p>
          ) : 보이는목록.length === 0 ? (
            <div className={s.empty}>
              <b>{query ? '검색 결과가 없어요.' : 고정 ? '제출 사례 외에 등록한 고객이 없어요.' : '등록한 고객이 없어요.'}</b>
              <p>{query ? '다른 이름으로 검색하거나 새 고객을 등록해 주세요.' : '새 고객을 등록하면 이 목록에 나타납니다.'}</p>
              {query ? (
                <button className={s.secondary} onClick={() => setQuery('')}>
                  전체 고객 보기
                </button>
              ) : (
                <Link href="/clients/new" className={s.primary}>
                  ＋ 새 고객 등록
                </Link>
              )}
            </div>
          ) : (
            보이는목록.map(r => (
              <article key={r.id} className={s.clientRow}>
                <div className={s.clientIdentity}>
                  <span className={s.avatar}>{r.이름.slice(0, 1)}</span>
                  <div>
                    <h3>
                      {r.이름}
                      {r.isExample && <span className={s.tagSmall}>예시</span>}
                    </h3>
                    <p>
                      {r.id} · {r.가구} 가구 · {r.목표}
                    </p>
                  </div>
                </div>
                <div className={s.clientMeta}>
                  <small>총자산 / 순자산</small>
                  <b>
                    {만원칸(r.총자산)} / {만원칸(r.순자산)}
                  </b>
                </div>
                <div className={s.clientMeta}>
                  <small>{금융자산라벨(r)}</small>
                  <b>{만원칸(r.금융자산)}</b>
                </div>
                <div className={s.clientMeta}>
                  <small>최근 상담일</small>
                  <b>{날짜칸(r.상담일)}</b>
                </div>
                <div className={s.rowLinks}>
                  <button type="button" className={s.textLink} onClick={() => 제출사례로(r.id, r.이름)}>
                    제출 사례로
                  </button>
                  <Link href={`/clients/${r.id}/edit`}>정보 수정</Link>
                  <Link href={`/clients/${r.id}`}>상담 열기 ↗</Link>
                </div>
              </article>
            ))
          )}
        </section>

        <p className={s.storageNote}>
          {store.종류 === 'db'
            ? '고객 정보와 설계 조건은 로그인한 계정에 저장됩니다. 다른 기기에서도 같은 계정으로 이어서 볼 수 있어요.'
            : '고객 정보와 설계 조건은 이 브라우저에 저장됩니다.'}{' '}
          금액은 만원 단위로 보여 주고 정렬은 원본 숫자로 합니다. 등록하지 않은 금액은 0 이 아니라 「미입력」으로 표시합니다. 대회 데모
          기간에는 실명·연락처 등 실제 개인정보를 입력하지 마세요.
        </p>
      </main>
    </>
  );
}

/** 제출 사례 1명 — 상단 고정 카드 (10쪽 구성). */
function SubmissionCard({ 요약: r }: { 요약: 고객요약 }) {
  return (
    <section className={s.submissionCard} aria-label="제출 사례 고객">
      <div className={s.submissionTop}>
        <span className={s.eyebrow}>SUBMISSION CASE · 제출용 사례</span>
        <h2>
          {r.이름}
          {r.isExample && <span className={s.tagSmall}>예시</span>}
        </h2>
        <p>
          {r.id} · {r.가구} 가구 · {r.목표}
        </p>
      </div>
      <dl className={s.submissionStats}>
        <div>
          <dt>총자산</dt>
          <dd>{만원칸(r.총자산)}</dd>
        </div>
        <div>
          <dt>순자산</dt>
          <dd>{만원칸(r.순자산)}</dd>
        </div>
        <div>
          <dt>{금융자산라벨(r)}</dt>
          <dd>{만원칸(r.금융자산)}</dd>
        </div>
        <div>
          <dt>최근 상담일</dt>
          <dd>{날짜칸(r.상담일)}</dd>
        </div>
      </dl>
      <div className={s.submissionActions}>
        <Link href={`/clients/${r.id}`} className={s.primary}>
          상담 열기 ↗
        </Link>
        <Link href={`/clients/${r.id}/edit`} className={s.secondary}>
          정보 수정
        </Link>
        <span className={s.submissionHint}>아래 목록에서 다른 고객을 「제출 사례로」 지정하면 바뀝니다.</span>
      </div>
    </section>
  );
}
