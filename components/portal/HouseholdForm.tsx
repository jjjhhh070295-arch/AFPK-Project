'use client';

/**
 * 신규 등록과 정보 수정이 **같이 쓰는** 가구 입력 폼 (로드맵 E1 · 1단계 게이트).
 *
 * 이전 폼은 `PersonaInput` 의 86개 칸을 그대로 늘어놓아서 남편·교원 아내를 전제로
 * 했다. 이 폼은 가구 모델(`HouseholdPlanInput`)을 고친다 —
 *   가구 구성 · 혼인 상태 → 구성원 1~2명 → 자녀 → 자산 → 부채 → 생활비 → 주거 → 결혼
 * 공통 가정(금리·물가·수익률)은 정책 프로필이 잠그고 여기서는 읽기 전용으로 보여 준다.
 *
 * 금액은 모두 `MoneyInput`(만원 입력 · 정수 원 저장)을 쓴다.
 */

import { useMemo, useState } from 'react';

import MoneyInput from '../ui/MoneyInput';
import { 비율파싱, 정수파싱 } from '@/lib/money';
import { policyProfile } from '@/lib/household/policy';
import {
  빈부채,
  빈연금,
  빈소득,
  빈자녀,
  빈자산,
  부부로바꾸기,
  솔로로바꾸기,
  솔로전환영향,
} from '@/lib/household/blank';
import {
  assetKindLabel,
  employmentTypeLabel,
  householdTypeLabel,
  maritalStatusLabel,
  type Asset,
  type AssetKind,
  type Child,
  type EmploymentType,
  type HouseholdPlanInput,
  type IncomeEntry,
  type Liability,
  type Member,
  type PensionEntry,
} from '@/lib/household/types';
import s from './portal.module.css';

export const 폼구역 = [
  { id: 'profile', 제목: '고객 프로필' },
  { id: 'goals', 제목: '재무목표 선택' },
  { id: 'members', 제목: '구성원과 소득' },
  { id: 'children', 제목: '자녀' },
  { id: 'assets', 제목: '자산' },
  { id: 'liabilities', 제목: '부채' },
  { id: 'expenses', 제목: '생활비' },
  { id: 'housing', 제목: '주거' },
  { id: 'assumptions', 제목: '적용 기준·가정' },
];

type Props = {
  household: HouseholdPlanInput;
  onChange: (next: HouseholdPlanInput) => void;
  /** 재무목표 선택 영역 — 호출하는 쪽이 GoalPicker 를 넣는다 */
  goalPicker: React.ReactNode;
  /** 고객 이름·메모 영역 */
  profileFields: React.ReactNode;
};

export default function HouseholdForm({ household: h, onChange, goalPicker, profileFields }: Props) {
  const [솔로확인, set솔로확인] = useState(false);
  const profile = useMemo(() => policyProfile(h.policyProfileId), [h.policyProfileId]);
  const 영향 = useMemo(() => 솔로전환영향(h), [h]);

  const 구성원바꿈 = (memberId: string, update: (m: Member) => Member) =>
    onChange({ ...h, members: h.members.map(m => (m.memberId === memberId ? update(m) : m)) });

  return (
    <>
      <section className={s.formSection} id="profile">
        <h2>01 · 고객 프로필</h2>
        <p>상담에서 사용할 이름과 가구 구성을 먼저 정합니다. 가구 구성과 혼인 상태는 별개 항목입니다.</p>
        <div className={s.fieldGrid}>{profileFields}</div>
        <div className={s.fieldGrid} style={{ marginTop: 22 }}>
          <label className={s.fieldLabel}>
            <span>가구 구성 *</span>
            <select
              value={h.householdType}
              onChange={e => {
                const v = e.target.value as HouseholdPlanInput['householdType'];
                if (v === 'single' && 영향.배우자) {
                  // 배우자와 연결 자산을 조용히 지우지 않는다 — 확인 단계를 둔다.
                  set솔로확인(true);
                  return;
                }
                onChange(v === 'couple' ? 부부로바꾸기(h) : { ...h, householdType: v });
              }}
            >
              {Object.entries(householdTypeLabel).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <small>1인 가구는 배우자 칸을 만들지 않습니다.</small>
          </label>
          <label className={s.fieldLabel}>
            <span>혼인 상태 *</span>
            <select
              value={h.maritalStatus}
              onChange={e => {
                const v = e.target.value as HouseholdPlanInput['maritalStatus'];
                onChange({
                  ...h,
                  maritalStatus: v,
                  marriage:
                    v === 'engaged'
                      ? (h.marriage ?? { 예정연도: null, 예정월: null, 비용: null, 축의금: null, 양가증여: null })
                      : h.marriage,
                });
              }}
            >
              {Object.entries(maritalStatusLabel).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <small>「결혼 예정」을 고르면 결혼 자금 항목이 열립니다.</small>
          </label>
          <label className={s.fieldLabel}>
            <span>
              설계 시작 연도 *<i>년</i>
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={String(h.설계시작연도)}
              onChange={e => {
                const r = 정수파싱(e.target.value, { 최소: 2000, 최대: 2100 });
                if (r.상태 === '정상') onChange({ ...h, 설계시작연도: r.값 });
              }}
            />
            <small>10년 현금흐름의 첫해입니다.</small>
          </label>
          <MoneyInput
            className={s.fieldLabel}
            label="비상자금 유보"
            period="월"
            value={h.비상자금유보}
            onChange={v => onChange({ ...h, 비상자금유보: v })}
            hint="주거 보증금에 넣지 않고 남길 금액입니다. 월 단위가 아니라 총액으로 적어 주세요."
          />
        </div>

        {솔로확인 && 영향.배우자 && (
          <div className={s.notice} role="alertdialog" aria-label="1인 가구로 바꾸기 확인" style={{ marginTop: 20 }}>
            <b>1인 가구로 바꾸면 배우자 정보가 설계에서 빠집니다.</b>
            <p>
              「{영향.배우자.표시명}」과 연결된 자산 {영향.자산.length}건 · 부채 {영향.부채.length}건이 있습니다. 자산·부채를
              남기면 공동 보유로 옮기고, 삭제하면 목록에서 사라집니다.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={s.secondary}
                onClick={() => {
                  onChange(솔로로바꾸기(h, { 연결자산: '남김' }));
                  set솔로확인(false);
                }}
              >
                자산·부채를 공동 보유로 남기고 바꾸기
              </button>
              <button
                type="button"
                className={s.secondary}
                onClick={() => {
                  onChange(솔로로바꾸기(h, { 연결자산: '삭제' }));
                  set솔로확인(false);
                }}
              >
                연결 자산·부채도 삭제하고 바꾸기
              </button>
              <button type="button" className={s.textLink} onClick={() => set솔로확인(false)}>
                취소
              </button>
            </div>
          </div>
        )}
      </section>

      <section className={s.formSection} id="goals">
        {goalPicker}
      </section>

      <section className={s.formSection} id="members">
        <h2>02 · 구성원과 소득</h2>
        <p>
          기본은 <b>월 실수령액</b>입니다. 세전 금액은 연봉·대출 한도 계산에만 씁니다. 직업 이름만으로 세금·수당·연금
          자격을 추정하지 않습니다 — 교직 수당은 고용 유형에서 「교원 상세 추정」을 직접 고를 때만 들어갑니다.
        </p>
        {h.members.map((m, i) => (
          <MemberFields
            key={m.memberId}
            member={m}
            순번={i}
            결혼예정={h.maritalStatus === 'engaged'}
            onChange={update => 구성원바꿈(m.memberId, update)}
          />
        ))}
      </section>

      <section className={s.formSection} id="children">
        <h2>03 · 자녀</h2>
        <p>
          이미 있는 자녀와 계획 중인 자녀를 나눠 등록합니다. 양육비는 적용 연령·기간이 끝나면 종료됩니다. 만 7세 이후
          금액은 자료(육아정책연구소 0~6세) 밖이라 6세 금액을 유지한 <b>가정</b>입니다.
          <br />
          <b>월 양육비 우선순위: 아래 자녀별 입력 &gt; 재무목표 「자녀 출산·양육」의 직접 설정 &gt; 연령별 표.</b>
        </p>
        {h.children.length === 0 && <p className={s.storageNote}>등록한 자녀가 없습니다. 자녀 계획이 없으면 비워 두세요.</p>}
        {h.children.map((c, i) => (
          <ChildFields
            key={c.childId}
            child={c}
            onChange={update => onChange({ ...h, children: h.children.map(x => (x.childId === c.childId ? update(x) : x)) })}
            onRemove={() => onChange({ ...h, children: h.children.filter(x => x.childId !== c.childId) })}
            순번={i}
          />
        ))}
        <button type="button" className={s.secondary} onClick={() => onChange({ ...h, children: [...h.children, 빈자녀(h.children.length)] })}>
          ＋ 자녀 추가
        </button>
      </section>

      <section className={s.formSection} id="assets">
        <h2>04 · 자산</h2>
        <p>
          각 자산은 <b>한 번만</b> 등록합니다. 공동 보유는 소유자를 「공동」으로 두세요. 미래의 내 집 마련 목표 가격은
          현재 자산에 더하지 않습니다.
        </p>
        {h.assets.map(a => (
          <AssetFields
            key={a.assetId}
            asset={a}
            members={h.members}
            onChange={update => onChange({ ...h, assets: h.assets.map(x => (x.assetId === a.assetId ? update(x) : x)) })}
            onRemove={() => onChange({ ...h, assets: h.assets.filter(x => x.assetId !== a.assetId) })}
          />
        ))}
        <button type="button" className={s.secondary} onClick={() => onChange({ ...h, assets: [...h.assets, 빈자산()] })}>
          ＋ 자산 추가
        </button>
      </section>

      <section className={s.formSection} id="liabilities">
        <h2>05 · 부채</h2>
        <p>남은 원금과 월 납입액을 <b>따로</b> 적습니다. 월 납입액은 현금흐름에서 빠지고, 잔액은 순자산에서 빠집니다.</p>
        {h.liabilities.map(l => (
          <LiabilityFields
            key={l.liabilityId}
            liability={l}
            members={h.members}
            onChange={update => onChange({ ...h, liabilities: h.liabilities.map(x => (x.liabilityId === l.liabilityId ? update(x) : x)) })}
            onRemove={() => onChange({ ...h, liabilities: h.liabilities.filter(x => x.liabilityId !== l.liabilityId) })}
          />
        ))}
        {h.liabilities.length === 0 && <p className={s.storageNote}>등록한 부채가 없습니다.</p>}
        <button type="button" className={s.secondary} onClick={() => onChange({ ...h, liabilities: [...h.liabilities, 빈부채()] })}>
          ＋ 부채 추가
        </button>
      </section>

      <section className={s.formSection} id="expenses">
        <h2>06 · 생활비</h2>
        <p>가구 월 생활비를 직접 적거나, 비목별로 나눠 적을 수 있습니다. 주거비·부채 상환·양육비는 여기에 넣지 마세요 — 따로 계산합니다.</p>
        <div className={s.fieldGrid}>
          <MoneyInput
            className={s.fieldLabel}
            label="가구 월 생활비 (직접 입력)"
            period="월"
            value={h.월생활비직접}
            onChange={v => onChange({ ...h, 월생활비직접: v })}
            hint="비워 두면 아래 비목 합계를 씁니다."
          />
          <div className={s.fieldLabel}>
            <span>비목 합계</span>
            <b style={{ fontSize: 15, padding: '12px 0' }}>
              {h.householdExpenses.length === 0
                ? '등록한 비목 없음'
                : `${(h.householdExpenses.reduce((n, e) => n + (e.월금액 ?? 0), 0) / 10_000).toLocaleString('ko-KR')}만원 · 월`}
            </b>
            <small>{h.월생활비직접 !== null ? '직접 입력값이 계산에 쓰입니다.' : '이 합계가 계산에 쓰입니다.'}</small>
          </div>
        </div>
        <details style={{ marginTop: 18 }}>
          <summary>비목별로 나눠 입력</summary>
          {h.householdExpenses.map(e => (
            <div className={s.fieldGrid} key={e.id} style={{ marginTop: 16 }}>
              <label className={s.fieldLabel}>
                <span>비목</span>
                <input
                  type="text"
                  value={e.비목}
                  placeholder="예: 식료품"
                  onChange={ev => onChange({ ...h, householdExpenses: h.householdExpenses.map(x => (x.id === e.id ? { ...x, 비목: ev.target.value } : x)) })}
                />
              </label>
              <MoneyInput
                className={s.fieldLabel}
                label={e.비목 || '금액'}
                period="월"
                value={e.월금액}
                onChange={v => onChange({ ...h, householdExpenses: h.householdExpenses.map(x => (x.id === e.id ? { ...x, 월금액: v } : x)) })}
              />
            </div>
          ))}
          <button
            type="button"
            className={s.secondary}
            style={{ marginTop: 14 }}
            onClick={() => onChange({ ...h, householdExpenses: [...h.householdExpenses, { id: `e-${Date.now()}`, 비목: '', 세부: '', 월금액: null, 성격: '변동' }] })}
          >
            ＋ 비목 추가
          </button>
        </details>
      </section>

      <section className={s.formSection} id="housing">
        <h2>07 · 주거</h2>
        <p>
          입력한 주택 가격과 보증금으로 매수·전세·반전세·월세를 같은 기준으로 비교합니다. 전세보증금과 월세는 확인한 임대
          조건을 직접 넣으면 그 값을 먼저 씁니다. 비워 두면 평균 비율로 추정하고, 화면에 「가정 기반 추정」으로 표시합니다.
        </p>
        <div className={s.fieldGrid}>
          <MoneyInput
            className={s.fieldLabel}
            label="희망 주택 가격"
            value={h.housing.희망매매가}
            onChange={v => onChange({ ...h, housing: { ...h.housing, 희망매매가: v } })}
            hint="내 집 마련 목표에서 실거래가를 적용하면 이 값이 바뀝니다."
          />
          <MoneyInput
            className={s.fieldLabel}
            label="반전세 보증금"
            value={h.housing.반전세보증금}
            onChange={v => onChange({ ...h, housing: { ...h.housing, 반전세보증금: v } })}
          />
          <MoneyInput
            className={s.fieldLabel}
            label="전세보증금 (확인한 조건)"
            value={h.housing.전세보증금}
            onChange={v => onChange({ ...h, housing: { ...h.housing, 전세보증금: v } })}
            hint="비우면 주택 가격 × 평균 전세가율로 추정합니다. 추정치는 그 아파트의 실제 전세 실거래가가 아닙니다."
          />
          <MoneyInput
            className={s.fieldLabel}
            label="월세 (확인한 조건)"
            value={h.housing.월세}
            onChange={v => onChange({ ...h, housing: { ...h.housing, 월세: v } })}
            hint="비우면 전세가에서 보증금을 뺀 금액에 전월세전환율을 적용해 추정합니다."
          />
          <label className={s.fieldLabel}>
            <span>희망 지역 — 시·도</span>
            <input
              type="text"
              value={h.housing.시도}
              placeholder="예: 서울특별시"
              onChange={e => onChange({ ...h, housing: { ...h.housing, 시도: e.target.value } })}
            />
            <small>제출용 출력에는 시·도/시·군·구까지만 표시합니다.</small>
          </label>
          <label className={s.fieldLabel}>
            <span>희망 지역 — 시·군·구</span>
            <input
              type="text"
              value={h.housing.시군구}
              placeholder="예: 송파구"
              onChange={e => onChange({ ...h, housing: { ...h.housing, 시군구: e.target.value } })}
            />
          </label>
        </div>

        {h.maritalStatus === 'engaged' && h.marriage && (
          <div style={{ marginTop: 24 }}>
            <h2 style={{ fontSize: 15 }}>결혼 자금</h2>
            <div className={s.fieldGrid}>
              <label className={s.fieldLabel}>
                <span>
                  예식 예정 — 연도<i>년</i>
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={h.marriage.예정연도 === null ? '' : String(h.marriage.예정연도)}
                  placeholder="미입력"
                  onChange={e => {
                    const r = 정수파싱(e.target.value, { 최소: 2000, 최대: 2100 });
                    if (r.상태 !== '오류') onChange({ ...h, marriage: { ...h.marriage!, 예정연도: r.값 } });
                  }}
                />
              </label>
              <label className={s.fieldLabel}>
                <span>
                  예식 예정 — 월<i>월</i>
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={h.marriage.예정월 === null ? '' : String(h.marriage.예정월)}
                  placeholder="미입력"
                  onChange={e => {
                    const r = 정수파싱(e.target.value, { 최소: 1, 최대: 12 });
                    if (r.상태 !== '오류') onChange({ ...h, marriage: { ...h.marriage!, 예정월: r.값 } });
                  }}
                />
              </label>
              <MoneyInput className={s.fieldLabel} label="결혼 비용" value={h.marriage.비용} onChange={v => onChange({ ...h, marriage: { ...h.marriage!, 비용: v } })} />
              <MoneyInput className={s.fieldLabel} label="축의금 수령 예상" value={h.marriage.축의금} onChange={v => onChange({ ...h, marriage: { ...h.marriage!, 축의금: v } })} />
              <MoneyInput className={s.fieldLabel} label="양가 증여 예정액" value={h.marriage.양가증여} onChange={v => onChange({ ...h, marriage: { ...h.marriage!, 양가증여: v } })} />
            </div>
          </div>
        )}
      </section>

      <section className={s.formSection} id="assumptions">
        <h2>08 · 적용 기준·가정 (읽기 전용)</h2>
        <p>
          공통 계산 가정은 버전이 있는 프로필로 잠급니다. 고객 정보를 수정해도 이 값은 바뀌지 않습니다. 고객의 은퇴
          나이·실제 소득·선택 목표는 위에서 수정할 수 있습니다.
        </p>
        <p className={s.notice} style={{ marginBottom: 18 }}>
          <b>{profile.표시문구}</b>
          <br />
          기준일 {profile.asOfDate} · 기준가격연도 {profile.priceReferenceYear}년
        </p>
        <div className={s.scrollTableWrap}>
          <table className={s.assumptionTable}>
            <thead>
              <tr>
                <th>가정</th>
                <th>값</th>
                <th>등급</th>
                <th>출처</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(profile.가정).map(([k, a]) => (
                <tr key={k}>
                  <td>{a.라벨}</td>
                  <td>
                    {a.단위.includes('비율') ? `${(a.값 * 100).toFixed(3)}%` : a.값.toLocaleString('ko-KR')}
                    {a.단위.includes('비율') ? '' : ` ${a.단위}`}
                  </td>
                  <td>{a.등급}</td>
                  <td>{a.출처}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// 구성원
// ---------------------------------------------------------------------------

function MemberFields({
  member: m,
  순번,
  결혼예정,
  onChange,
}: {
  member: Member;
  순번: number;
  결혼예정: boolean;
  onChange: (update: (m: Member) => Member) => void;
}) {
  return (
    <div className={s.subCard}>
      <h3>
        {순번 + 1}. {m.관계} {m.표시명 ? `· ${m.표시명}` : ''}
      </h3>
      <div className={s.fieldGrid}>
        <label className={s.fieldLabel}>
          <span>표시명 (가명) *</span>
          <input type="text" maxLength={30} value={m.표시명} placeholder="예: 본인 · 배우자" onChange={e => onChange(x => ({ ...x, 표시명: e.target.value }))} />
          <small>실명·주민번호는 입력하지 마세요.</small>
        </label>
        <label className={s.fieldLabel}>
          <span>
            생년월<i>YYYY-MM</i>
          </span>
          <input type="text" value={m.birthDate ?? ''} placeholder="예: 1994-03" onChange={e => onChange(x => ({ ...x, birthDate: e.target.value.trim() === '' ? null : e.target.value.trim() }))} />
          <small>비워 두면 아래 만 나이를 씁니다.</small>
        </label>
        <label className={s.fieldLabel}>
          <span>
            만 나이<i>세</i>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={m.만나이 === null ? '' : String(m.만나이)}
            placeholder="미입력"
            onChange={e => {
              const r = 정수파싱(e.target.value, { 최소: 0, 최대: 110 });
              if (r.상태 !== '오류') onChange(x => ({ ...x, 만나이: r.값 }));
            }}
          />
        </label>
        <label className={s.fieldLabel}>
          <span>직업명</span>
          <input type="text" maxLength={40} value={m.직업명} placeholder="예: 개발자 · 교사 · 자영업" onChange={e => onChange(x => ({ ...x, 직업명: e.target.value }))} />
          <small>설명에만 씁니다. 직업명으로 세금·수당을 추정하지 않습니다.</small>
        </label>
        <label className={s.fieldLabel}>
          <span>고용 유형</span>
          <select
            value={m.고용유형}
            onChange={e => {
              const v = e.target.value as EmploymentType;
              onChange(x => ({
                ...x,
                고용유형: v,
                // 교원 상세는 직접 고를 때만 켠다. 끄면 호봉·수당 값을 떼어 낸다.
                교원상세: v === '교원상세' ? (x.교원상세 ?? { 호봉: null, 임용연도: null, 담임여부: false, 담임수당: null }) : null,
              }));
            }}
          >
            {Object.entries(employmentTypeLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <small>「교원 상세 추정」을 고르면 호봉·수당표로 소득을 계산합니다.</small>
        </label>
        <label className={s.fieldLabel}>
          <span>
            은퇴 나이<i>세</i>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={m.은퇴나이 === null ? '' : String(m.은퇴나이)}
            placeholder="미입력"
            onChange={e => {
              const r = 정수파싱(e.target.value, { 최소: 40, 최대: 90 });
              if (r.상태 !== '오류') onChange(x => ({ ...x, 은퇴나이: r.값 }));
            }}
          />
          <small>은퇴 나이를 바꾸면 은퇴 연도·연금 공백·노후 부족액이 함께 바뀝니다.</small>
        </label>
        {결혼예정 && (
          <MoneyInput
            className={s.fieldLabel}
            label="결혼 전 월 생활비"
            period="월"
            value={m.결혼전월생활비}
            onChange={v => onChange(x => ({ ...x, 결혼전월생활비: v }))}
            hint="결혼 전까지 모을 수 있는 금액을 계산할 때 씁니다."
          />
        )}
      </div>

      {m.교원상세 && (
        <div className={s.fieldGrid} style={{ marginTop: 18 }}>
          <label className={s.fieldLabel}>
            <span>
              현재 호봉<i>호봉</i>
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={m.교원상세.호봉 === null ? '' : String(m.교원상세.호봉)}
              placeholder="미입력"
              onChange={e => {
                const r = 정수파싱(e.target.value, { 최소: 1, 최대: 40 });
                if (r.상태 !== '오류') onChange(x => ({ ...x, 교원상세: { ...x.교원상세!, 호봉: r.값 } }));
              }}
            />
          </label>
          <label className={s.fieldLabel}>
            <span>
              임용 연도<i>년</i>
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={m.교원상세.임용연도 === null ? '' : String(m.교원상세.임용연도)}
              placeholder="미입력"
              onChange={e => {
                const r = 정수파싱(e.target.value, { 최소: 1980, 최대: 2100 });
                if (r.상태 !== '오류') onChange(x => ({ ...x, 교원상세: { ...x.교원상세!, 임용연도: r.값 } }));
              }}
            />
          </label>
          <label className={s.fieldLabel}>
            <span>담임 여부</span>
            <select
              value={m.교원상세.담임여부 ? 'y' : 'n'}
              onChange={e => onChange(x => ({ ...x, 교원상세: { ...x.교원상세!, 담임여부: e.target.value === 'y' } }))}
            >
              <option value="y">담임 (담임수당 포함)</option>
              <option value="n">비담임</option>
            </select>
          </label>
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <h4 className={s.subHead}>소득</h4>
        {m.incomes.map(e => (
          <IncomeFields
            key={e.id}
            income={e}
            교원={!!m.교원상세}
            onChange={update => onChange(x => ({ ...x, incomes: x.incomes.map(y => (y.id === e.id ? update(y) : y)) }))}
            onRemove={m.incomes.length > 1 ? () => onChange(x => ({ ...x, incomes: x.incomes.filter(y => y.id !== e.id) })) : undefined}
          />
        ))}
        <button type="button" className={s.secondary} onClick={() => onChange(x => ({ ...x, incomes: [...x.incomes, 빈소득('기타 소득')] }))}>
          ＋ 소득 추가
        </button>
      </div>

      <div style={{ marginTop: 18 }}>
        <h4 className={s.subHead}>연금</h4>
        {m.pensions.map(p => (
          <PensionFields
            key={p.id}
            pension={p}
            onChange={update => onChange(x => ({ ...x, pensions: x.pensions.map(y => (y.id === p.id ? update(y) : y)) }))}
            onRemove={() => onChange(x => ({ ...x, pensions: x.pensions.filter(y => y.id !== p.id) }))}
          />
        ))}
        <button type="button" className={s.secondary} onClick={() => onChange(x => ({ ...x, pensions: [...x.pensions, 빈연금('연금저축')] }))}>
          ＋ 연금 추가
        </button>
      </div>
    </div>
  );
}

function IncomeFields({
  income: e,
  교원,
  onChange,
  onRemove,
}: {
  income: IncomeEntry;
  교원: boolean;
  onChange: (update: (e: IncomeEntry) => IncomeEntry) => void;
  onRemove?: () => void;
}) {
  return (
    <div className={s.rowCard}>
      <div className={s.fieldGrid}>
        <label className={s.fieldLabel}>
          <span>항목</span>
          <input type="text" maxLength={30} value={e.label} placeholder="예: 급여" onChange={ev => onChange(x => ({ ...x, label: ev.target.value }))} />
        </label>
        <label className={s.fieldLabel}>
          <span>단위</span>
          <select value={e.period} onChange={ev => onChange(x => ({ ...x, period: ev.target.value as IncomeEntry['period'] }))}>
            <option value="월">월액</option>
            <option value="연">연액</option>
          </select>
        </label>
        <MoneyInput
          className={s.fieldLabel}
          label="실수령 (세후)"
          period={e.period}
          value={e.net}
          onChange={v => onChange(x => ({ ...x, net: v }))}
          hint={교원 ? '교원 상세 추정을 쓰면 비워 두세요 — 호봉·수당표로 계산합니다.' : '고객이 확인한 실수령액을 적어 주세요.'}
        />
        <MoneyInput
          className={s.fieldLabel}
          label="세전"
          period={e.period}
          value={e.gross}
          onChange={v => onChange(x => ({ ...x, gross: v }))}
          hint="연봉·대출 한도·DSR 계산에 씁니다."
        />
      </div>
      <div className={s.rowFoot}>
        {e.비례추정 && <span className={s.pill}>비례 추정</span>}
        {onRemove && (
          <button type="button" className={s.textLink} onClick={onRemove}>
            이 소득 삭제
          </button>
        )}
      </div>
    </div>
  );
}

function PensionFields({
  pension: p,
  onChange,
  onRemove,
}: {
  pension: PensionEntry;
  onChange: (update: (p: PensionEntry) => PensionEntry) => void;
  onRemove: () => void;
}) {
  return (
    <div className={s.rowCard}>
      <div className={s.fieldGrid}>
        <label className={s.fieldLabel}>
          <span>종류</span>
          <select value={p.kind} onChange={e => onChange(x => ({ ...x, kind: e.target.value as PensionEntry['kind'], label: e.target.value }))}>
            {['국민연금', '공무원연금', '사학연금', '군인연금', '퇴직연금', '연금저축', 'IRP', '기타'].map(k => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className={s.fieldLabel}>
          <span>
            개시 나이<i>세</i>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={p.개시나이 === null ? '' : String(p.개시나이)}
            placeholder="미입력"
            onChange={e => {
              const r = 정수파싱(e.target.value, { 최소: 50, 최대: 90 });
              if (r.상태 !== '오류') onChange(x => ({ ...x, 개시나이: r.값 }));
            }}
          />
        </label>
        <MoneyInput
          className={s.fieldLabel}
          label="예상 월 실수령액"
          period="월"
          value={p.월수령액}
          onChange={v => onChange(x => ({ ...x, 월수령액: v, 확인방법: v === null ? '미확인' : x.확인방법 === '미확인' ? '추정' : x.확인방법 }))}
          hint="비워 두면 「연금 미확인」 조건부 결과로 계산합니다."
        />
        <label className={s.fieldLabel}>
          <span>확인 방법</span>
          <select value={p.확인방법} onChange={e => onChange(x => ({ ...x, 확인방법: e.target.value as PensionEntry['확인방법'] }))}>
            <option value="공단조회">공단 조회값</option>
            <option value="추정">추정</option>
            <option value="미확인">미확인</option>
          </select>
        </label>
      </div>
      <div className={s.rowFoot}>
        <button type="button" className={s.textLink} onClick={onRemove}>
          이 연금 삭제
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 자녀 · 자산 · 부채
// ---------------------------------------------------------------------------

function ChildFields({
  child: c,
  순번,
  onChange,
  onRemove,
}: {
  child: Child;
  순번: number;
  onChange: (update: (c: Child) => Child) => void;
  onRemove: () => void;
}) {
  return (
    <div className={s.subCard}>
      <h3>
        {순번 + 1}. {c.표시명}
      </h3>
      <div className={s.fieldGrid}>
        <label className={s.fieldLabel}>
          <span>구분</span>
          <select value={c.구분} onChange={e => onChange(x => ({ ...x, 구분: e.target.value as Child['구분'] }))}>
            <option value="기존">이미 있는 자녀</option>
            <option value="계획">계획 중</option>
          </select>
        </label>
        <label className={s.fieldLabel}>
          <span>
            출생 연도<i>년</i>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={c.birthYear === null ? '' : String(c.birthYear)}
            placeholder="미입력"
            onChange={e => {
              const r = 정수파싱(e.target.value, { 최소: 1980, 최대: 2100 });
              if (r.상태 !== '오류') onChange(x => ({ ...x, birthYear: r.값 }));
            }}
          />
        </label>
        <label className={s.fieldLabel}>
          <span>
            출생 월<i>월</i>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={c.birthMonth === null ? '' : String(c.birthMonth)}
            placeholder="미입력"
            onChange={e => {
              const r = 정수파싱(e.target.value, { 최소: 1, 최대: 12 });
              if (r.상태 !== '오류') onChange(x => ({ ...x, birthMonth: r.값 }));
            }}
          />
        </label>
        <label className={s.fieldLabel}>
          <span>
            양육비 적용 종료 나이<i>세</i>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={String(c.비용적용종료나이)}
            onChange={e => {
              const r = 정수파싱(e.target.value, { 최소: 0, 최대: 30 });
              if (r.상태 === '정상') onChange(x => ({ ...x, 비용적용종료나이: r.값 }));
            }}
          />
          <small>이 나이를 넘기면 양육비가 끝납니다. 기본 18세(독립 전까지)입니다.</small>
        </label>
        <MoneyInput
          className={s.fieldLabel}
          label="월 양육비 (직접 입력)"
          period="월"
          value={c.월양육비}
          onChange={v => onChange(x => ({ ...x, 월양육비: v }))}
          hint="이 값이 가장 먼저 쓰입니다 (자녀별 입력 > 재무목표의 직접 설정 > 연령별 표). 비워 두면 다음 순위를 따릅니다. 80.7 처럼 소수로 적을 수 있습니다."
        />
      </div>
      <div className={s.rowFoot}>
        <button type="button" className={s.textLink} onClick={onRemove}>
          이 자녀 삭제
        </button>
      </div>
    </div>
  );
}

function AssetFields({
  asset: a,
  members,
  onChange,
  onRemove,
}: {
  asset: Asset;
  members: Member[];
  onChange: (update: (a: Asset) => Asset) => void;
  onRemove: () => void;
}) {
  return (
    <div className={s.rowCard}>
      <div className={s.fieldGrid}>
        <label className={s.fieldLabel}>
          <span>종류</span>
          <select
            value={a.kind}
            onChange={e => {
              const kind = e.target.value as AssetKind;
              onChange(x => ({ ...x, kind, 금융자산: kind !== '부동산' }));
            }}
          >
            {Object.entries(assetKindLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className={s.fieldLabel}>
          <span>이름</span>
          <input type="text" maxLength={40} value={a.label} placeholder="예: 주거래 예금" onChange={e => onChange(x => ({ ...x, label: e.target.value }))} />
        </label>
        <MoneyInput className={s.fieldLabel} label="현재 평가액" value={a.balance} onChange={v => onChange(x => ({ ...x, balance: v }))} />
        <label className={s.fieldLabel}>
          <span>소유자</span>
          <select value={a.ownerId ?? ''} onChange={e => onChange(x => ({ ...x, ownerId: e.target.value === '' ? null : e.target.value }))}>
            <option value="">공동 보유</option>
            {members.map(m => (
              <option key={m.memberId} value={m.memberId}>
                {m.표시명 || m.관계}
              </option>
            ))}
          </select>
          <small>같은 자산을 두 번 등록하지 마세요.</small>
        </label>
      </div>
      <div className={s.rowFoot}>
        <label className={s.checkRow}>
          <input type="checkbox" checked={a.주거투입가능} onChange={e => onChange(x => ({ ...x, 주거투입가능: e.target.checked }))} />
          주거 보증금으로 투입 가능
        </label>
        <label className={s.checkRow}>
          <input type="checkbox" checked={a.금융자산} onChange={e => onChange(x => ({ ...x, 금융자산: e.target.checked }))} />
          금융자산에 포함
        </label>
        <button type="button" className={s.textLink} onClick={onRemove}>
          이 자산 삭제
        </button>
      </div>
    </div>
  );
}

function LiabilityFields({
  liability: l,
  members,
  onChange,
  onRemove,
}: {
  liability: Liability;
  members: Member[];
  onChange: (update: (l: Liability) => Liability) => void;
  onRemove: () => void;
}) {
  return (
    <div className={s.rowCard}>
      <div className={s.fieldGrid}>
        <label className={s.fieldLabel}>
          <span>종류</span>
          <select value={l.kind} onChange={e => onChange(x => ({ ...x, kind: e.target.value as Liability['kind'] }))}>
            {['주담대', '전세대출', '신용대출', '학자금', '카드', '기타'].map(k => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className={s.fieldLabel}>
          <span>이름</span>
          <input type="text" maxLength={40} value={l.label} placeholder="예: 전세자금대출" onChange={e => onChange(x => ({ ...x, label: e.target.value }))} />
        </label>
        <MoneyInput className={s.fieldLabel} label="남은 원금" value={l.balance} onChange={v => onChange(x => ({ ...x, balance: v }))} hint="순자산에서 빠지는 금액입니다." />
        <MoneyInput className={s.fieldLabel} label="월 납입액" period="월" value={l.월납입액} onChange={v => onChange(x => ({ ...x, 월납입액: v }))} hint="현금흐름에서 빠지는 금액입니다. 잔액과 다른 값입니다." />
        <label className={s.fieldLabel}>
          <span>
            이자율<i>0.03 = 3%</i>
          </span>
          <input
            type="text"
            inputMode="decimal"
            value={l.이자율 === null ? '' : String(l.이자율)}
            placeholder="미입력"
            onChange={e => {
              const r = 비율파싱(e.target.value);
              if (r.상태 !== '오류') onChange(x => ({ ...x, 이자율: r.값 }));
            }}
          />
        </label>
        <label className={s.fieldLabel}>
          <span>소유자</span>
          <select value={l.ownerId ?? ''} onChange={e => onChange(x => ({ ...x, ownerId: e.target.value === '' ? null : e.target.value }))}>
            <option value="">공동</option>
            {members.map(m => (
              <option key={m.memberId} value={m.memberId}>
                {m.표시명 || m.관계}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={s.rowFoot}>
        <button type="button" className={s.textLink} onClick={onRemove}>
          이 부채 삭제
        </button>
      </div>
    </div>
  );
}
