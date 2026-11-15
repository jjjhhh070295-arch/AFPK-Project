'use client';

/**
 * 고객 등록·수정 화면.
 *
 * 신규와 수정이 **같은 폼·검증·목표 선택 컴포넌트**를 쓴다 (로드맵 E1).
 * 사람이 고치는 값은 가구 모델(`household`)과 재무목표(`goals`)이고,
 * 엔진 입력(`input`)은 저장할 때 `입력만들기` 가 투영해서 만든다.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { useClientStore } from './ClientStoreProvider';
import { 새고객만들기, 입력만들기, type ClientRecord } from '@/lib/plan';
import { validateInput } from '@/lib/client-fields';
import { defaultGoals, validateGoalSelection, type FinancialGoal } from '@/lib/goals';
import { 가구가격이바뀌면목표에, 매매가맞추기, 매매가충돌, 목표금액이바뀌면가구에 } from '@/lib/housing-price';
import { 빈가구 } from '@/lib/household/blank';
import { 가구검증 } from '@/lib/household/validate';
import type { HouseholdPlanInput } from '@/lib/household/types';
import GoalPicker from './GoalPicker';
import Header from './Header';
import HouseholdForm, { 폼구역 } from './HouseholdForm';
import s from './portal.module.css';

function Form({ client, store }: { client?: ClientRecord; store: ReturnType<typeof useClientStore> }) {
  const router = useRouter();
  const [household, setHousehold] = useState<HouseholdPlanInput>(() => client?.household ?? 빈가구());
  const [name, setName] = useState(client?.name ?? '');
  const [notes, setNotes] = useState(client?.notes ?? '');
  const [goals, setGoals] = useState<FinancialGoal[]>(() => client?.goals ?? defaultGoals());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [현재구역, set현재구역] = useState(폼구역[0]!.id);

  // 참고값 환산에 쓰는 연도·물가는 현재 입력 중인 값을 따른다.
  const 계획연도 = household.설계시작연도;
  const 물가상승률 = 입력만들기(household, goals, client?.initialInput.희망매매가).물가상승률;
  const 충돌 = 매매가충돌(household, goals, client?.initialInput.희망매매가);

  function 목표바꿈(next: FinancialGoal[]) {
    setHousehold(h => 목표금액이바뀌면가구에(goals, next, h));
    setGoals(next);
  }

  /**
   * 충돌을 고른 금액으로 맞춘다 — 목표 금액과 희망 주택 가격을 **함께** 바꾼다.
   * 조용히 한쪽으로 계산하지 않기 위해, 선택이 있을 때만 맞춘다.
   */
  function 가격선택(금액: number) {
    const r = 매매가맞추기(household, goals, 금액);
    setHousehold(r.household);
    setGoals(r.goals);
  }

  function 가구바꿈(next: HouseholdPlanInput) {
    const 가격바뀜 = next.housing.희망매매가 !== household.housing.희망매매가;
    setHousehold(next);
    if (가격바뀜) setGoals(gs => 가구가격이바뀌면목표에(gs, next.housing.희망매매가));
  }

  // 긴 폼에서 현재 위치를 보여 준다 (로드맵 E6). 스크롤을 가로채지 않는다.
  useEffect(() => {
    const 요소 = 폼구역.map(g => document.getElementById(g.id)).filter((el): el is HTMLElement => el !== null);
    if (요소.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      entries => {
        const 보이는 = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (보이는) set현재구역(보이는.target.id);
      },
      { rootMargin: '-80px 0px -60% 0px', threshold: 0 },
    );
    요소.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError('고객 이름을 입력해 주세요.');
      return;
    }
    const goalIssue = validateGoalSelection(goals);
    if (goalIssue) {
      setError(goalIssue);
      return;
    }
    const 가구문제 = 가구검증(household);
    if (가구문제) {
      setError(가구문제);
      return;
    }
    // 목표 → 입력값 동기화는 lib/plan.ts 의 입력만들기 한 곳에서만 한다.
    const input = 입력만들기(household, goals);
    const issue = validateInput(input);
    if (issue) {
      setError(issue);
      return;
    }
    setSaving(true);
    const now = new Date().toISOString();
    if (client) {
      await store.저장({
        ...client,
        name: name.trim(),
        notes: notes.trim(),
        household,
        goals,
        input,
        updatedAt: now,
        // 명시적으로 저장한 시점을 상담일로 본다 (수정일과 별개 필드다).
        lastConsultedAt: now,
      });
      router.push(`/clients/${client.id}`);
    } else {
      const id = `LP-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8)}`;
      await store.저장(새고객만들기({ id, name: name.trim(), notes: notes.trim(), household, goals, now }));
      router.push(`/clients/${id}?step=1`);
    }
  }

  return (
    <div className={s.formLayout}>
      <aside className={s.formAside} aria-label="입력 구역 이동">
        <h2>입력 안내</h2>
        <ol>
          {폼구역.map(g => (
            <li key={g.id} aria-current={현재구역 === g.id ? 'true' : undefined} data-active={현재구역 === g.id ? '' : undefined}>
              <a href={`#${g.id}`}>{g.제목}</a>
            </li>
          ))}
        </ol>
        <p>
          입력 후에도 고객 목록의
          <br />
          ‘정보 수정’에서 바꿀 수 있어요.
        </p>
      </aside>
      <form onSubmit={submit}>
        <HouseholdForm
          household={household}
          onChange={가구바꿈}
          goalPicker={
            <GoalPicker
              goals={goals}
              onChange={목표바꿈}
              계획연도={계획연도}
              물가상승률={물가상승률}
              저장된매매가={client?.input.희망매매가 ?? null}
              충돌={충돌}
              onResolve={가격선택}
            />
          }
          profileFields={
            <>
              <label className={s.fieldLabel}>
                <span>고객 이름 (가명) *</span>
                <input required maxLength={60} value={name} placeholder="예: 박OO · 이OO 부부" onChange={e => setName(e.target.value)} />
                <small>실명·연락처는 입력하지 마세요.</small>
              </label>
              <label className={s.fieldLabel}>
                <span>상담 목표 · 메모</span>
                <input maxLength={240} value={notes} placeholder="예: 결혼 자금과 첫 집 마련" onChange={e => setNotes(e.target.value)} />
              </label>
            </>
          }
        />
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
        <div className={s.formActions}>
          <Link href={client ? `/clients/${client.id}` : '/clients'} className={s.secondary}>
            취소
          </Link>
          <button className={s.primary} disabled={saving}>
            {saving ? '저장 중…' : client ? '변경사항 저장' : '고객 등록하고 재무정보 확인'} →
          </button>
        </div>
        <p className={s.storageNote}>
          * 필수 입력 · 비워 둔 금액은 「미입력」으로 저장합니다 (0 과 다릅니다).{' '}
          {store.종류 === 'db' ? '입력한 정보는 로그인한 계정에 저장됩니다.' : '입력한 정보는 이 브라우저에만 저장됩니다.'} 대회 데모
          기간에는 실명·연락처 등 실제 개인정보를 입력하지 마세요.
        </p>
      </form>
    </div>
  );
}

export default function ClientEditor({ clientId }: { clientId?: string }) {
  const store = useClientStore();
  const data = store.로딩 ? null : { clients: store.clients, error: store.error };
  const client = store.clients.find(c => c.id === clientId);
  return (
    <>
      <Header signedIn />
      <main className={s.page}>
        <Link className={s.back} href="/clients">
          ← 고객 목록
        </Link>
        <div className={s.pageTitle}>
          <div>
            <span className={s.eyebrow}>{clientId ? 'CLIENT PROFILE' : 'A NEW BEGINNING'}</span>
            <h1>{clientId ? '고객 정보 수정' : '새 고객 등록'}</h1>
            <p>{clientId ? '입력한 정보는 진단·비교·리포트에 함께 반영됩니다.' : '고객의 오늘을 입력하고, 함께할 내일을 설계하세요.'}</p>
          </div>
        </div>
        {!data ? (
          <p className={s.loading}>고객 정보를 불러오는 중…</p>
        ) : clientId && !client ? (
          <div className={s.empty}>
            <p>이 브라우저에 해당 고객 정보가 없습니다.</p>
            <Link href="/clients" className={s.primary}>
              고객 목록으로
            </Link>
          </div>
        ) : (
          <>
            <p className={s.notice}>
              직접 등록하는 고객은 개인 재무정보를 빈칸에서 시작합니다. 비워 둔 값은 「입력 필요」로 표시되고, 예시 고객의
              생활비·연금·대출 조건이 들어가지 않습니다.
            </p>
            {data.error && (
              <p className={s.error} role="alert">
                {data.error}
              </p>
            )}
            <Form key={clientId ?? 'new'} client={client} store={store} />
          </>
        )}
      </main>
    </>
  );
}
