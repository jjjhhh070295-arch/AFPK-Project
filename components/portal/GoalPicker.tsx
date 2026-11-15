'use client';

/**
 * 재무목표 선택 섹션 — 신규 등록·고객 수정 화면에서 쓴다.
 *
 * 체크하면 카드 아래에 상세 입력이 펼쳐진다. 선택하지 않은 목표의 상세값은
 * 저장을 막지 않는다. 평균 참고값은 「평균값 적용」을 눌러야 들어가고,
 * 이미 입력한 값을 덮어쓰지 않는다.
 */

import { useId } from 'react';
import { formatKRW } from '@/lib/format';
import {
  addCustomGoal,
  applyChildcareAverage,
  applyMarriageAverage,
  canApplyChildcareAverage,
  canApplyMarriageAverage,
  goalCatalog,
  goalDefinition,
  marriageTotal,
  priorityLabel,
  removeGoal,
  resizeBirthYears,
  selectedGoals,
  syncMarriageAmount,
  updateGoal,
  결혼서비스참고값,
  물가환산,
  영유아월양육비참고값,
  반영전,
  type ChildcareDetails,
  type FinancialGoal,
  type GoalPriority,
  type HousingDetails,
  type MarriageDetails,
  type VehicleDetails,
} from '@/lib/goals';
import LandPermitNotice from '../ui/LandPermitNotice';
import HousingLookup from './HousingLookup';
import VehicleLookup from './VehicleLookup';
import MoneyInput from '../ui/MoneyInput';
import { 만원라벨, 만원파싱, 만원표시 } from '@/lib/money';
import { 설계가격출처, type 주택가격충돌 } from '@/lib/housing-price';
import g from './goals.module.css';

type Props = {
  goals: FinancialGoal[];
  onChange: (goals: FinancialGoal[]) => void;
  /** 참고값 환산에 쓰는 계획 연도와 물가상승률 */
  계획연도: number;
  물가상승률: number;
  /** 마지막 저장본의 희망 매매가. 없으면 아직 저장 전이다. */
  저장된매매가?: number | null;
  충돌?: 주택가격충돌 | null;
  /** 충돌을 고른 금액으로 맞춘다 (목표 금액 = 희망 주택 가격) */
  onResolve?: (금액: number) => void;
};

const num = (v: string): number | null => (v.trim() === '' ? null : Number(v));
const str = (v: number | null): string => (v === null ? '' : String(v));

/**
 * 금액 칸은 전부 공통 `MoneyInput`(만원 입력 · 정수 원 저장)을 쓴다.
 *
 * 이전에는 `type="number" step={10_000}` 이어서 「평균값 적용」이 채우는
 * 807,000원(80.7만원)을 브라우저가 거부했다 (로드맵 E7 에서 재현한 결함).
 */
function Amount({ label, value, onChange, hint, period }: { label: string; value: number | null; onChange: (v: number | null) => void; hint?: string; period?: '월' | '연' }) {
  return <MoneyInput className={g.field} label={label} hint={hint} period={period ?? ''} value={value} onChange={onChange} />;
}

function Text({ label, value, onChange, placeholder, maxLength = 60 }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number }) {
  const id = useId();
  return (
    <label className={g.field} htmlFor={id}>
      <span>{label}</span>
      <input id={id} type="text" maxLength={maxLength} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
    </label>
  );
}

/** 모든 목표가 공통으로 갖는 시점·금액·우선순위·메모 */
function CommonFields({ goal, set }: { goal: FinancialGoal; set: (patch: Partial<FinancialGoal>) => void }) {
  const dateId = useId();
  const amountId = useId();
  const priorityId = useId();
  const notesId = useId();
  const 금액고정 = goal.type === 'marriage' && marriageTotal(goal.details) !== null;
  return (
    <>
      <div className={g.row}>
        <label className={g.field} htmlFor={dateId}>
          <span>목표 시점 <em>YYYY 또는 YYYY-MM</em></span>
          <input id={dateId} type="text" inputMode="numeric" maxLength={7} placeholder="예: 2029 또는 2029-03" value={goal.targetDate ?? ''} onChange={e => set({ targetDate: e.target.value.trim() === '' ? null : e.target.value })} />
        </label>
        <label className={g.field} htmlFor={amountId}>
          <span>목표 금액 <em>만원{금액고정 ? ' · 상세 합계로 자동 계산' : ''}</em></span>
          <input
            id={amountId}
            type="text"
            inputMode="decimal"
            placeholder="미입력"
            readOnly={금액고정}
            value={만원표시(goal.targetAmount)}
            onChange={e => {
              const r = 만원파싱(e.target.value);
              if (r.상태 !== '오류') set({ targetAmount: r.값 });
            }}
          />
          <small>{만원라벨(goal.targetAmount)}</small>
        </label>
        <label className={g.field} htmlFor={priorityId}>
          <span>우선순위</span>
          <select id={priorityId} value={goal.priority} onChange={e => set({ priority: e.target.value as GoalPriority })}>
            {(['high', 'medium', 'low'] as GoalPriority[]).map(p => <option key={p} value={p}>{priorityLabel[p]}</option>)}
          </select>
        </label>
      </div>
      <div className={g.row}>
        <label className={`${g.field} ${g.wide}`} htmlFor={notesId}>
          <span>메모</span>
          <textarea id={notesId} maxLength={240} placeholder="상담에서 남길 내용" value={goal.notes} onChange={e => set({ notes: e.target.value })} />
        </label>
      </div>
    </>
  );
}

function MarriagePanel({ goal, onChange, 계획연도, 물가상승률 }: { goal: FinancialGoal & { type: 'marriage' }; onChange: (goal: FinancialGoal) => void; 계획연도: number; 물가상승률: number }) {
  const d: MarriageDetails = goal.details;
  const setDetail = (patch: Partial<MarriageDetails>) => onChange(syncMarriageAmount({ ...goal, details: { ...d, ...patch } }));
  const 합계 = marriageTotal(d);
  const 환산 = 물가환산(결혼서비스참고값.금액, 2026, 계획연도, 물가상승률);
  return (
    <>
      <p className={g.reference}>
        <b>통계 참고값 · 결혼서비스 전국 평균 {formatKRW(결혼서비스참고값.금액)}</b>
        {결혼서비스참고값.기준시점} 기준 · {결혼서비스참고값.출처}
        {' '}(<a href={결혼서비스참고값.url} target="_blank" rel="noreferrer noopener">원문 보기</a>)
        <br />{결혼서비스참고값.범위} 확정값이 아니므로 고객 조건에 맞게 수정해 주세요.
        {계획연도 !== 2026 && <><br />{계획연도}년 물가 환산 참고치는 {formatKRW(환산)} 입니다 — 환산액이며 통계 원문 값이 아닙니다.</>}
        <span className={g.refActions}>
          <button type="button" className={g.apply} disabled={!canApplyMarriageAverage(goal)} onClick={() => onChange(applyMarriageAverage(goal))}>
            평균값 적용
          </button>
          {!canApplyMarriageAverage(goal) && <span className={g.applied}>이미 입력한 값이 있어 덮어쓰지 않습니다.</span>}
        </span>
      </p>
      <div className={g.row}>
        <Amount label="결혼서비스 (식장 + 스드메)" value={d.결혼서비스비용} onChange={v => setDetail({ 결혼서비스비용: v })} hint="참고값 적용 가능" />
        <Amount label="혼수 · 예물" value={d.혼수예물} onChange={v => setDetail({ 혼수예물: v })} />
        <Amount label="신혼여행" value={d.신혼여행} onChange={v => setDetail({ 신혼여행: v })} />
      </div>
      <div className={g.row}>
        <Amount label="기타 비용" value={d.기타비용} onChange={v => setDetail({ 기타비용: v })} />
        <div className={`${g.field} ${g.wide}`} style={{ gridColumn: 'span 2' }}>
          <span>합계 → 현금흐름의 결혼비용</span>
          <p className={g.total}>
            <span>{합계 === null ? '상세 금액을 입력하면 합계가 결혼비용에 반영됩니다.' : '결혼비용으로 반영'}</span>
            <b>{합계 === null ? '—' : formatKRW(합계)}</b>
          </p>
        </div>
      </div>
      <CommonFields goal={goal} set={patch => onChange({ ...goal, ...patch } as FinancialGoal)} />
    </>
  );
}

function ChildcarePanel({ goal, onChange, 계획연도, 물가상승률 }: { goal: FinancialGoal & { type: 'childcare' }; onChange: (goal: FinancialGoal) => void; 계획연도: number; 물가상승률: number }) {
  const d: ChildcareDetails = goal.details;
  const countId = useId();
  const setDetail = (patch: Partial<ChildcareDetails>) => onChange({ ...goal, details: { ...d, ...patch } });
  const 환산 = 물가환산(영유아월양육비참고값.금액, 영유아월양육비참고값.기준연도, 계획연도, 물가상승률);
  return (
    <>
      <p className={g.reference}>
        {/* 안내 금액과 「평균값 적용」이 넣는 값이 같아야 한다 —
            formatKRW 는 만원 미만을 버려 807,000원을 「81만 원」으로 보여 줬다. */}
        <b>통계 참고값 · 영유아 1인당 월평균 양육비 {만원라벨(영유아월양육비참고값.금액, '월')}</b>
        {영유아월양육비참고값.기준연도}년 기준 · {영유아월양육비참고값.출처}
        {' '}(<a href={영유아월양육비참고값.url} target="_blank" rel="noreferrer noopener">원문 보기</a>)
        <br />{영유아월양육비참고값.범위}
        <br />{계획연도}년 물가 환산 참고치 {만원라벨(환산, '월')} — <strong>환산액이며 통계 원문 값이 아닙니다.</strong>
        <br />기본 계산은 연령별 월 양육비 표를 씁니다. 아래 「월 양육비 직접 설정」을 켜면 이 값이 표를 대체합니다.
        <br /><strong>우선순위: 「정보 수정 → 자녀」의 자녀별 월 양육비 &gt; 여기의 직접 설정 &gt; 연령별 표.</strong> 자녀별 값이 입력돼 있으면 여기 값은 쓰이지 않습니다.
        <br />정부 지원금은 비용과 분리해 표시하고 순비용에서만 차감합니다.
        <span className={g.refActions}>
          <button type="button" className={g.apply} disabled={!canApplyChildcareAverage(goal)} onClick={() => onChange(applyChildcareAverage(goal))}>
            평균값 적용
          </button>
          {!canApplyChildcareAverage(goal) && <span className={g.applied}>이미 입력한 값이 있어 덮어쓰지 않습니다.</span>}
        </span>
      </p>
      <div className={g.row}>
        <label className={g.field} htmlFor={countId}>
          <span>자녀 수 <em>0 ~ 2명</em></span>
          <select id={countId} value={d.자녀수 === null ? '' : String(d.자녀수)} onChange={e => onChange({ ...goal, details: resizeBirthYears(d, e.target.value === '' ? null : Number(e.target.value)) })}>
            <option value="">선택</option>
            {[0, 1, 2].map(n => <option key={n} value={n}>{n}명</option>)}
          </select>
        </label>
        {d.출산예정연도.map((year, i) => (
          <label className={g.field} key={i}>
            <span>{i === 0 ? '첫째' : '둘째'} 출산 예정 연도</span>
            <input type="number" min={2027} max={2045} step={1} inputMode="numeric" placeholder="예: 2029" value={str(year)}
              onChange={e => setDetail({ 출산예정연도: d.출산예정연도.map((y, j) => (j === i ? num(e.target.value) : y)) })} />
          </label>
        ))}
      </div>
      <div className={g.row}>
        <Amount label="월 양육비 (자녀 1인)" period="월" value={d.월양육비} onChange={v => setDetail({ 월양육비: v })} hint="참고값 적용 가능 · 80.7 처럼 소수로 적을 수 있습니다" />
        <div className={g.field}>
          <span>계산 방식</span>
          <label className={g.toggle}>
            <input type="checkbox" checked={d.월양육비직접설정} onChange={e => setDetail({ 월양육비직접설정: e.target.checked })} />
            월 양육비 직접 설정 (연령별 표 대체)
          </label>
        </div>
      </div>
      <CommonFields goal={goal} set={patch => onChange({ ...goal, ...patch } as FinancialGoal)} />
    </>
  );
}

function HousingPanel({ goal, onChange, 저장된매매가, 충돌, onResolve }: {
  goal: FinancialGoal & { type: 'housing' };
  onChange: (goal: FinancialGoal) => void;
  저장된매매가: number | null;
  충돌: 주택가격충돌 | null;
  /** 충돌을 고른 금액으로 맞춘다 — 목표 금액과 희망 주택 가격을 함께 바꾼다 */
  onResolve?: (금액: number) => void;
}) {
  const d: HousingDetails = goal.details;
  const typeId = useId();
  const setDetail = (patch: Partial<HousingDetails>) => onChange({ ...goal, details: { ...d, ...patch } });
  const 스냅 = d.조회스냅샷 ?? null;
  const 매매 = d.거래유형 === '매매';
  const 조회와다름 = 매매 && 스냅 !== null && goal.targetAmount !== 스냅.금액;
  const 적용됨 = 매매 && 스냅 !== null && goal.targetAmount === 스냅.금액 && goal.source.kind === 'market-lookup';
  const 미저장 = 매매 && 저장된매매가 !== null && goal.targetAmount !== 저장된매매가;
  return (
    <>
      <p className={g.reference}>
        <b>목표 금액은 주택 전체 가격입니다</b>
        대출을 뺀 부족액이 아닙니다. 실거래가를 적용하거나 금액을 고치면 희망 주택 가격도 같은 값으로 바뀝니다. 거래를 고르기만 해서는 설계 가격이 바뀌지 않습니다.
      </p>
      <div className={g.row}>
        <label className={g.field} htmlFor={typeId}>
          <span>거래 유형</span>
          <select id={typeId} value={d.거래유형} onChange={e => setDetail({ 거래유형: e.target.value as HousingDetails['거래유형'] })}>
            {(['매매', '전세', '월세'] as const).map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <LandPermitNotice 지역={d.지역} 유형={d.거래유형 === '매매' ? '매매' : d.거래유형} />
      {/*
        실거래가 조회는 **매매 목표에서만** 쓴다. 매매 실거래가는 주택 전체 가격이라
        전세 보증금·월세 목표에 넣을 값이 아니고, 넣어도 희망 주택 가격으로 전달되지
        않아 조용히 어긋났다.
      */}
      {!매매 && (
        <p className={g.sourceNote}>
          실거래가 조회는 거래 유형이 「매매」일 때만 쓸 수 있어요. 전세 보증금·월세는 확인한 조건을 금액 칸에 직접 입력해
          주세요.
        </p>
      )}
      {매매 && <HousingLookup
        key={goal.id}
        goal={goal}
        // 적용 버튼을 눌러야 금액이 바뀐다. 스냅샷도 함께 저장한다.
        onApply={(금액, source, 스냅샷) =>
          onChange({
            ...goal,
            targetAmount: 금액,
            source,
            details: {
              ...d,
              지역: 스냅샷.지역,
              단지: 스냅샷.단지,
              전용면적: 스냅샷.전용면적,
              법정동: 스냅샷.법정동 ?? '',
              지번: 스냅샷.지번 ?? '',
              단지주소: 스냅샷.주소,
              조회개월: 스냅샷.개월수,
              직거래포함: 스냅샷.직거래포함,
              조회스냅샷: 스냅샷,
            },
          })
        }
        // 조회에서 고른 지역·단지·면적을 목표 상세에 그대로 반영한다 (입력 하나로 합침)
        onDetail={patch => setDetail(patch)}
      />}
      {적용됨 && 스냅 && (
        <p className={g.sourceNote}>
          설계 가격에 적용됨 · {formatKRW(스냅.금액)}
          {스냅.단지 ? ` · ${스냅.단지}` : ''}
          {스냅.주소 ? ` · ${스냅.주소}` : ''}
          {스냅.거래일 ? ` · ${스냅.거래일}` : ''}
          {` · ${goal.source.label}`}
        </p>
      )}
      {조회와다름 && 스냅 && (
        <p className={g.sourceNote}>
          조회한 실거래 가격은 {formatKRW(스냅.금액)}
          {스냅.단지 ? ` · ${스냅.단지}` : ''}
          {스냅.거래일 ? ` · ${스냅.거래일}` : ''}
          입니다. 지금 설계 가격 {goal.targetAmount === null ? '미입력' : formatKRW(goal.targetAmount)}은 직접 수정한 값이라 실거래가로 표시하지 않습니다.
        </p>
      )}
      {충돌 && 매매 && (
        <div role="alert" className={g.lookupError}>
          <b>목표 금액과 희망 주택 가격이 다릅니다 — 어느 값을 쓸지 선택</b>
          <p style={{ margin: '6px 0 10px' }}>
            목표 금액 {formatKRW(충돌.목표금액)} · 희망 주택 가격 {formatKRW(충돌.가구가격)}. 고르기 전에는 두 값을 그대로
            두고, 조용히 한쪽으로 계산하지 않습니다.
          </p>
          <div className={g.refActions}>
            <button type="button" className={g.apply} onClick={() => onResolve?.(충돌.목표금액)}>
              목표 금액 {formatKRW(충돌.목표금액)} 쓰기
            </button>
            <button type="button" className={g.apply} onClick={() => onResolve?.(충돌.가구가격)}>
              희망 주택 가격 {formatKRW(충돌.가구가격)} 쓰기
            </button>
          </div>
        </div>
      )}
      {미저장 && (
        <p role="status" className={g.sourceNote}>
          이 가격은 아직 저장되지 않았습니다. 고객 정보를 저장해야 재무진단과 주거 비교에 반영됩니다.
        </p>
      )}
      <CommonFields
        goal={goal}
        set={patch => {
          if (Object.prototype.hasOwnProperty.call(patch, 'targetAmount')) {
            onChange(설계가격출처({ ...goal, ...patch } as FinancialGoal, patch.targetAmount ?? null));
            return;
          }
          onChange({ ...goal, ...patch } as FinancialGoal);
        }}
      />
    </>
  );
}

function VehiclePanel({ goal, onChange }: { goal: FinancialGoal & { type: 'vehicle' }; onChange: (goal: FinancialGoal) => void }) {
  const d: VehicleDetails = goal.details;
  const kindId = useId();
  const setDetail = (patch: Partial<VehicleDetails>) => onChange({ ...goal, details: { ...d, ...patch } });
  return (
    <>
      <p className={g.reference}>
        <b>자동차 목표는 아직 현금흐름에 반영하지 않습니다</b>
        금액과 조건을 기록해 두고, 리포트에는 「목표 등록됨 · 현금흐름 반영 전」으로 표시합니다. 중고차 가격은 주행거리·사고 이력·옵션·지역에 따라 달라지는 참고값입니다.
      </p>
      <div className={g.row}>
        <label className={g.field} htmlFor={kindId}>
          <span>구분</span>
          <select id={kindId} value={d.구분} onChange={e => setDetail({ 구분: e.target.value as VehicleDetails['구분'] })}>
            {(['신차', '중고차'] as const).map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <Text label="제조사" value={d.제조사} onChange={v => setDetail({ 제조사: v })} placeholder="예: 현대" />
        <Text label="대표 차명" value={d.대표차명} onChange={v => setDetail({ 대표차명: v })} placeholder="예: 아반떼" />
      </div>
      <div className={g.row}>
        <Text label="모델 · 트림" value={d.모델} onChange={v => setDetail({ 모델: v })} placeholder="예: 1.6 가솔린 모던" />
        <label className={g.field}>
          <span>연식</span>
          <input type="number" min={1990} max={2040} step={1} inputMode="numeric" placeholder="예: 2024" value={str(d.연식)} onChange={e => setDetail({ 연식: num(e.target.value) })} />
        </label>
        <Amount label="예상 가격" value={d.예상가격} onChange={v => setDetail({ 예상가격: v })} hint="자동차365 확인 후 입력" />
      </div>
      <VehicleLookup goal={goal} onApply={(금액, source) => onChange({ ...goal, targetAmount: 금액, source })} />
      <CommonFields goal={goal} set={patch => onChange({ ...goal, ...patch } as FinancialGoal)} />
    </>
  );
}

function Panel({ goal, onChange, 계획연도, 물가상승률, 저장된매매가, 충돌, onResolve }: {
  goal: FinancialGoal;
  onChange: (goal: FinancialGoal) => void;
  계획연도: number;
  물가상승률: number;
  저장된매매가: number | null;
  충돌: 주택가격충돌 | null;
  onResolve?: (금액: number) => void;
}) {
  switch (goal.type) {
    case 'marriage':
      return <MarriagePanel goal={goal} onChange={onChange} 계획연도={계획연도} 물가상승률={물가상승률} />;
    case 'childcare':
      return <ChildcarePanel goal={goal} onChange={onChange} 계획연도={계획연도} 물가상승률={물가상승률} />;
    case 'housing':
      return <HousingPanel goal={goal} onChange={onChange} 저장된매매가={저장된매매가} 충돌={충돌} onResolve={onResolve} />;
    case 'vehicle':
      return <VehiclePanel goal={goal} onChange={onChange} />;
    default:
      return (
        <>
          {반영전(goal) && (
            <p className={g.reference}>
              <b>이 목표는 아직 현금흐름에 반영하지 않습니다</b>
              시점·금액·우선순위를 기록해 두고, 리포트에는 「목표 등록됨 · 현금흐름 반영 전」으로 표시합니다.
            </p>
          )}
          <CommonFields goal={goal} set={patch => onChange({ ...goal, ...patch } as FinancialGoal)} />
        </>
      );
  }
}

/** 상세 패널의 DOM id — 바로가기와 스크롤이 같은 값을 쓴다. */
const 패널id = (goalId: string) => `goal-panel-${goalId}`;

export default function GoalPicker({ goals, onChange, 계획연도, 물가상승률, 저장된매매가 = null, 충돌 = null, onResolve }: Props) {
  const 선택수 = selectedGoals(goals).length;
  const builtIn = goalCatalog.map(def => goals.find(go => go.type === def.type)).filter((go): go is FinancialGoal => !!go);
  const customs = goals.filter(go => go.type === 'custom');

  const set = (id: string, update: (goal: FinancialGoal) => FinancialGoal) => onChange(updateGoal(goals, id, update));

  /**
   * 목표를 체크하면 그 상세 패널로 데려간다.
   *
   * 전에는 카드 10개를 먼저 다 나열하고 상세 패널을 **그 아래에** 쌓았다. 신규 고객은
   * 전부 미선택이라 패널이 하나도 없고, 하나를 체크해도 긴 카드 목록 밑에 생겨
   * 화면 밖에 있었다. 예시 고객은 이미 몇 개 선택돼 있어 패널이 보였기 때문에
   * 「수정은 되고 신규는 안 된다」로 보였다. (docs/ROADMAP-allocation.md 1단계)
   */
  const 선택토글 = (goal: FinancialGoal, 켬: boolean) => {
    set(goal.id, go => ({ ...go, selected: 켬 }));
    if (!켬) return;
    // 렌더 후에 패널이 생기므로 다음 프레임에 옮긴다.
    requestAnimationFrame(() => {
      const el = document.getElementById(패널id(goal.id));
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.setAttribute('data-just-opened', 'true');
      setTimeout(() => el.removeAttribute('data-just-opened'), 1600);
    });
  };

  return (
    <fieldset className={g.block}>
      <div className={g.blockHead}>
        <legend className={g.legend}>재무목표 선택</legend>
        <span className={g.count} aria-live="polite">{선택수}개 선택됨</span>
      </div>
      <p className={g.hint}>
        고객이 원하는 목표를 체크하면 아래에 상세 입력이 열립니다. 최소 1개를 선택해야 저장할 수 있어요.
        선택하지 않은 목표의 상세값은 저장을 막지 않고, 계산에도 들어가지 않습니다.
      </p>

      {선택수 > 0 && (
        <div className={g.jump} role="group" aria-label="선택한 목표 상세로 이동">
          <b>선택한 목표 상세</b>
          {builtIn.filter(go => go.selected).map(go => (
            <a key={go.id} href={`#${패널id(go.id)}`}>
              {goalDefinition(go.type).이름} ↓
            </a>
          ))}
        </div>
      )}

      <div className={g.cards}>
        {builtIn.map(goal => {
          const def = goalDefinition(goal.type);
          return (
            <label className={g.card} key={goal.id} data-on={goal.selected}>
              <input type="checkbox" checked={goal.selected} onChange={e => set(goal.id, go => ({ ...go, selected: e.target.checked }))} />
              <div>
                <b><i aria-hidden="true">{def.기호}</i>{def.이름}</b>
                <small>{def.설명}</small>
                {!def.계산반영 && <span className={g.pending}>현금흐름 반영 전</span>}
              </div>
            </label>
          );
        })}
      </div>

      {builtIn.filter(goal => goal.selected).map(goal => (
        <div className={g.panel} key={goal.id} id={패널id(goal.id)}>
          <div className={g.panelHead}>
            <h4>{goalDefinition(goal.type).이름} 상세</h4>
            <a className={g.panelUp} href="#goals">↑ 목표 목록</a>
          </div>
          <Panel goal={goal} onChange={next => set(goal.id, () => next)} 계획연도={계획연도} 물가상승률={물가상승률} 저장된매매가={저장된매매가} 충돌={충돌} onResolve={onResolve} />
        </div>
      ))}

      <div className={g.customList}>
        {customs.map((goal, i) => (
          <div className={g.panel} key={goal.id}>
            <div className={g.panelHead}>
              <h4>기타 목표 {i + 1}</h4>
              <button type="button" className={g.remove} onClick={() => onChange(removeGoal(goals, goal.id))}>삭제</button>
            </div>
            <div className={g.row}>
              <Text label="목표 이름 *" value={goal.title} onChange={v => set(goal.id, go => ({ ...go, title: v }))} placeholder="예: 대학원 학비" />
              <div className={g.field}>
                <span>상담에 포함</span>
                <label className={g.toggle}>
                  <input type="checkbox" checked={goal.selected} onChange={e => 선택토글(goal, e.target.checked)} />
                  선택한 목표로 표시
                </label>
              </div>
            </div>
            <CommonFields goal={goal} set={patch => set(goal.id, go => ({ ...go, ...patch } as FinancialGoal))} />
          </div>
        ))}
      </div>

      <button type="button" className={g.addCustom} onClick={() => onChange(addCustomGoal(goals))}>＋ 기타 목표 추가</button>

      <p className={g.sourceNote}>
        통계 참고값은 금융상품 권유나 확정값이 아닙니다. 기준시점과 출처를 함께 표시하며 모두 수정할 수 있습니다.
        시세 조회 결과는 과거 신고 자료이고 미래 가격 예측이나 매수 추천이 아닙니다.
      </p>
    </fieldset>
  );
}
