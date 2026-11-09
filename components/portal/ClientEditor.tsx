'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useClientStore } from './ClientStoreProvider';
import { 기본배분설정 } from '@/lib/allocation/allocation';
import { defaultSettings, type ClientRecord } from '@/lib/plan';
import { defaultInput, type PersonaInput } from '@/lib/data/persona';
import { assumptionKeys, customerGroups, personalKeys, requiredKeys, fieldLabel, fieldUnit, limits, validateInput, type InputKey } from '@/lib/client-fields';
import { applyGoalsToInput, defaultGoals, validateGoalSelection, type FinancialGoal } from '@/lib/goals';
import GoalPicker from './GoalPicker';
import Header from './Header';
import s from './portal.module.css';

type Draft = Record<InputKey,string>;
function draftFor(client?: ClientRecord): Draft {
  return Object.fromEntries(Object.entries(client?.input ?? defaultInput).map(([k,v]) => [k, !client && personalKeys.includes(k as InputKey) ? '' : v === null ? '' : String(v)])) as Draft;
}
function Form({ client, store }: { client?: ClientRecord; store: ReturnType<typeof useClientStore> }) {
  const router = useRouter();
  const [draft,setDraft] = useState(()=>draftFor(client));
  const [name,setName] = useState(client?.name ?? '');
  const [notes,setNotes] = useState(client?.notes ?? '');
  const [goals,setGoals] = useState<FinancialGoal[]>(()=>client?.goals ?? defaultGoals());
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  // 참고값 환산에 쓰는 연도·물가는 현재 입력 중인 값을 따른다.
  const 계획연도 = Number.isFinite(Number(draft.시작연도)) && draft.시작연도 !== '' ? Number(draft.시작연도) : defaultInput.시작연도;
  const 물가상승률 = Number.isFinite(Number(draft.물가상승률)) && draft.물가상승률 !== '' ? Number(draft.물가상승률) : defaultInput.물가상승률;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) { setError('고객 이름을 입력해 주세요.'); return; }
    const goalIssue = validateGoalSelection(goals);
    if (goalIssue) { setError(goalIssue); return; }
    const raw = Object.fromEntries((Object.keys(defaultInput) as InputKey[]).map(key => [key, typeof defaultInput[key] === 'string' ? draft[key] : draft[key] === '' && key === '남편상승률수동' ? null : Number(draft[key])])) as PersonaInput;
    // 목표 → 입력값 동기화는 lib/goals.ts 의 applyGoalsToInput 한 곳에서만 한다.
    const input = applyGoalsToInput(raw, goals);
    const issue = validateInput(input);
    if (issue) { setError(issue); return; }
    setSaving(true);
    if (client) {
      await store.저장({...client,name:name.trim(),notes:notes.trim(),input,goals,updatedAt:new Date().toISOString()});
      router.push(`/clients/${client.id}`);
    } else {
      const now = new Date().toISOString();
      const id = `LP-${new Date().getFullYear()}-${crypto.randomUUID().slice(0,8)}`;
      await store.저장({id,name:name.trim(),notes:notes.trim(),isExample:false,createdAt:now,updatedAt:now,input,initialInput:{...input},settings:defaultSettings(),checklist:{},informationChecks:{},goals,allocation:기본배분설정()});
      router.push(`/clients/${id}?step=1`);
    }
  }
  function field(key: InputKey) {
    const unit = fieldUnit(key);
    const isRate = ['%','비율'].includes(unit);
    const value = draft[key];
    const isString = typeof defaultInput[key] === 'string';
    // The current Excel model only contains one wage curve, so unsupported curves cannot be selected.
    return <label key={key} className={s.fieldLabel}><span>{fieldLabel(key)}{requiredKeys.includes(key) ? ' *' : ''}<i>{isRate ? '비율 (0.03 = 3%)' : unit}</i></span>
      {isString ? <select value={value} onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))}><option value={String(defaultInput[key])}>{String(defaultInput[key])}</option></select> : <input type="number" inputMode={isRate ? 'decimal' : 'numeric'} {...limits(key)} required={requiredKeys.includes(key)} value={value} placeholder={requiredKeys.includes(key) ? '직접 입력' : key === '남편상승률수동' ? '비우면 통계 곡선 적용' : '해당 없으면 0'} onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))} />}
      {isString && <small>현재 계산 엔진에서 지원하는 통계 기준</small>}
    </label>;
  }
  return <form onSubmit={submit}><section className={s.formSection} id="profile"><h2>고객 프로필</h2><p>상담에서 사용할 이름과 목표를 남겨 주세요.</p><div className={s.fieldGrid}><label className={s.fieldLabel}>고객 이름 *<input required maxLength={60} value={name} placeholder="예: 박OO · 이OO 부부" onChange={e=>setName(e.target.value)} /></label><label className={s.fieldLabel}>상담 목표 · 메모<input maxLength={240} value={notes} placeholder="예: 결혼 자금과 첫 집 마련" onChange={e=>setNotes(e.target.value)} /></label></div></section>
    <section className={s.formSection} id="goals"><GoalPicker goals={goals} onChange={setGoals} 계획연도={계획연도} 물가상승률={물가상승률} /></section>
    {customerGroups.map((group,i)=><section className={s.formSection} id={`group-${i}`} key={group.title}><h2>{String(i+1).padStart(2,'0')} · {group.title}</h2><p>{group.description}</p><div className={s.fieldGrid}>{group.keys.map(field)}</div></section>)}
    <section className={s.formSection}><details><summary>공통 계산 가정 · 금리와 정책값</summary><p className={s.storageNote}>기존 모델의 가정을 미리 채웠습니다. 고객의 실제 조건과 다르면 수정해 주세요. 결혼 후 생활비·양육비는 기존 모델의 항목표를 사용하며, 재무정보 화면에서 확인할 수 있습니다.</p><div className={s.fieldGrid} style={{marginTop:20}}>{assumptionKeys.map(field)}</div></details></section>
    {error && <p role="alert" className={s.error}>{error}</p>}
    <div className={s.formActions}><Link href={client ? `/clients/${client.id}` : '/clients'} className={s.secondary}>취소</Link><button className={s.primary} disabled={saving}>{saving ? '저장 중…' : client ? '변경사항 저장' : '고객 등록하고 재무정보 확인'} →</button></div><p className={s.storageNote}>* 필수 입력 · 금액이 비어 있는 선택 항목은 0으로 저장합니다. {store.종류 === 'db' ? '입력한 정보는 로그인한 계정에 저장됩니다.' : '입력한 정보는 이 브라우저에만 저장됩니다.'} 대회 데모 기간에는 실명·연락처 등 실제 개인정보를 입력하지 마세요.</p>
  </form>;
}
export default function ClientEditor({ clientId }: { clientId?: string }) {
  const store = useClientStore();
  const data = store.로딩 ? null : { clients: store.clients, error: store.error };
  const client = store.clients.find(c=>c.id === clientId);
  return <><Header signedIn /><main className={s.page}><Link className={s.back} href="/clients">← 고객 목록</Link><div className={s.pageTitle}><div><span className={s.eyebrow}>{clientId ? 'CLIENT PROFILE' : 'A NEW BEGINNING'}</span><h1>{clientId ? '고객 정보 수정' : '새 고객 등록'}</h1><p>{clientId ? '입력한 정보는 진단·비교·리포트에 함께 반영됩니다.' : '고객의 오늘을 입력하고, 함께할 내일을 설계하세요.'}</p></div><span className={s.pill}>예비부부 설계</span></div>
  {!data ? <p className={s.loading}>고객 정보를 불러오는 중…</p> : clientId && !client ? <div className={s.empty}><p>이 브라우저에 해당 고객 정보가 없습니다.</p><Link href="/clients" className={s.primary}>고객 목록으로</Link></div> : <><p className={s.notice}>직접 등록하는 고객은 개인 재무정보를 빈칸에서 시작합니다. 기존 김OO 부부 정보는 고객 목록의 ‘예시 고객’에서 확인할 수 있어요.</p>{data.error && <p className={s.error} role="alert">{data.error}</p>}<div className={s.formLayout}><aside className={s.formAside}><h2>입력 안내</h2><ol><li><a href="#profile">고객 프로필</a></li><li><a href="#goals">재무목표 선택</a></li>{customerGroups.map((g,i)=><li key={g.title}><a href={`#group-${i}`}>0{i+1} {g.title}</a></li>)}</ol><p>입력 후에도 고객 목록의<br />‘정보 수정’에서 바꿀 수 있어요.</p></aside><Form key={clientId ?? 'new'} client={client} store={store} /></div></>}
  </main></>;
}
