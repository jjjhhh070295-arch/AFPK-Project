/**
 * 가구 모델 ↔ 엔진 입력 투영.
 *
 * `HouseholdPlanInput` 은 사람이 고치는 모델이고, `PersonaInput` 은 계산 엔진이
 * 받는 평평한 입력이다. 투영은 **한 방향**(가구 → 엔진)만 계산에 쓴다. 반대 방향
 * (`householdFromPersona`) 은 기존 v3 저장 자료를 올릴 때 한 번만 쓴다.
 *
 * 왜 두 모양을 두는가: 엔진의 소득·주거·현금흐름은 엑셀 v4 와 1원 단위로 대조해
 * 둔 코드다. 그 모양을 바꾸면 대조가 깨진다. 그래서 엔진은 그대로 두고, 고객마다
 * 달라지는 부분을 엔진의 **손잡이**(소득 모드·가구인원·생활비·은퇴 나이)로 뺐다.
 *
 * 왕복 보장: 김OO 부부(= `defaultInput`)는
 * `personaFromHousehold(householdFromPersona(defaultInput))` 가 **같은 값**이다.
 * `lib/__tests__/household-project.test.ts` 가 고정한다.
 */

import { defaultInput, type PersonaInput } from '../data/persona';
import { 생활비항목 } from '../data/tables';
import { 기본프로필ID, policyProfile, 프로필적용, teamProfile2026_1 } from './policy';
import {
  가구월생활비,
  구성원연세전,
  구성원연실수령,
  만나이계산,
  배우자,
  본인,
  솔로인가,
  종류별자산,
  주거투입가능자산,
  type Asset,
  type Child,
  type HouseholdPlanInput,
  type Member,
} from './types';

// ---------------------------------------------------------------------------
// 엔진 → 가구 (v3 자료 올리기)
// ---------------------------------------------------------------------------

function 소득줄(id: string, label: string, net: number | null, gross: number | null): import('./types').IncomeEntry {
  return { id, kind: '근로', label, net, gross, period: '연', 상여포함: true, 시작연도: null, 종료연도: null, 비례추정: false };
}

/**
 * 기존 `PersonaInput` 한 건을 가구 모델로 옮긴다.
 *
 * 김OO 부부는 **members 2명으로 명시 변환**한다 — 남편은 통계 임금곡선, 아내는
 * 교원 상세 모드다. 누락값은 `null` 로 두어 화면이 「확인 필요」로 표시한다.
 */
export function householdFromPersona(p: PersonaInput, opts: { 예시고객?: boolean } = {}): HouseholdPlanInput {
  const 부부 = p.가구인원 >= 2;
  const profile = teamProfile2026_1;

  const 본인구성원: Member = {
    memberId: 'm1',
    표시명: 부부 ? '본인 (남편)' : '본인',
    관계: '본인',
    birthDate: null,
    만나이: p.남편나이,
    직업명: p.남편소득모드 === '통계곡선' ? '직장인' : '',
    고용유형: p.남편소득모드 === '통계곡선' ? '정규직' : '정규직',
    incomes: [
      p.남편소득모드 === '통계곡선'
        ? 소득줄('m1-i1', '급여 (세전 연봉)', null, p.남편세전연봉)
        : 소득줄('m1-i1', '급여', p.남편직접세후연액, p.남편직접세전연액),
    ],
    결혼전월생활비: p.남편결혼전생활비,
    은퇴나이: p.남편은퇴나이,
    pensions: [
      { id: 'm1-p1', kind: '국민연금', label: '국민연금', 월수령액: null, 개시나이: p.남편연금개시나이, 확인방법: '추정' },
      { id: 'm1-p2', kind: '퇴직연금', label: '퇴직연금 (DC 가정)', 월수령액: null, 개시나이: p.남편은퇴나이, 확인방법: '추정' },
    ],
    교원상세: null,
    임금곡선:
      p.남편소득모드 === '통계곡선'
        ? { 회사규모: p.남편회사규모, 학력: p.남편학력, 성별: p.남편성별, 상승률수동: p.남편상승률수동 }
        : null,
  };

  const 배우자구성원: Member | null = !부부
    ? null
    : {
        memberId: 'm2',
        표시명: '배우자 (아내)',
        관계: '배우자',
        birthDate: null,
        만나이: p.아내나이,
        직업명: p.아내소득모드 === '교원상세' ? '교사' : '',
        고용유형: p.아내소득모드 === '교원상세' ? '교원상세' : '정규직',
        incomes: [
          p.아내소득모드 === '교원상세'
            ? 소득줄('m2-i1', '교원 봉급 (호봉·수당표)', null, null)
            : 소득줄('m2-i1', '급여', p.아내직접세후연액, p.아내직접세전연액),
        ],
        결혼전월생활비: p.아내결혼전생활비,
        은퇴나이: p.아내은퇴나이,
        pensions: [
          p.아내소득모드 === '교원상세'
            ? { id: 'm2-p1', kind: '공무원연금' as const, label: '공무원연금', 월수령액: null, 개시나이: p.아내연금개시나이, 확인방법: '추정' as const }
            : { id: 'm2-p1', kind: '국민연금' as const, label: '국민연금', 월수령액: null, 개시나이: p.아내연금개시나이, 확인방법: '미확인' as const },
        ],
        교원상세:
          p.아내소득모드 === '교원상세'
            ? { 호봉: p.아내호봉2026, 임용연도: p.아내임용연도, 담임여부: p.담임수당 > 0, 담임수당: p.담임수당 }
            : null,
        임금곡선: null,
      };

  const members = 배우자구성원 ? [본인구성원, 배우자구성원] : [본인구성원];

  const 출생들 = [p.첫째출생연도, p.둘째출생연도].slice(0, Math.max(0, Math.min(2, Math.trunc(p.자녀수))));
  const children: Child[] = 출생들.map((year, i) => ({
    childId: `c${i + 1}`,
    표시명: i === 0 ? '첫째' : '둘째',
    // 설계 시작 연도 이후 출생이면 「계획」이다.
    구분: year > p.시작연도 ? '계획' : '기존',
    birthYear: year,
    birthMonth: p.출생월,
    비용적용시작나이: 0,
    비용적용종료나이: p.양육비적용종료나이 ?? 18,
    // 엔진 입력의 직접 입력값을 자녀별 칸에 되돌려 둔다 (왕복 무손실).
    월양육비: p.자녀월양육비,
  }));

  const asset = (
    assetId: string,
    label: string,
    kind: Asset['kind'],
    balance: number,
    ownerId: string | null,
    주거투입가능: boolean,
  ): Asset => ({ assetId, label, kind, balance, ownerId, 지분: 1, 주거투입가능, 금융자산: kind !== '부동산' });

  const assets: Asset[] = [
    asset('a1', '예금', '예금', p.남편예금, 'm1', true),
    asset('a2', '투자자산 (평가액)', '투자', p.남편투자자산, 'm1', true),
    asset('a3', '주택청약저축', '청약저축', p.남편청약저축, 'm1', false),
  ];
  if (부부) {
    assets.push(asset('a4', '예금', '예금', p.아내예금, 'm2', true));
    assets.push(asset('a5', '교직원공제회', '공제회', p.아내공제회, 'm2', false));
  }

  const 가구: HouseholdPlanInput = {
    schemaVersion: 4,
    householdType: 부부 ? 'couple' : 'single',
    // 기존 모델은 결혼 예정 부부다. 결혼까지 개월이 0 이면 이미 혼인한 상태로 본다.
    maritalStatus: 부부 ? (p.결혼까지개월 > 0 ? 'engaged' : 'married') : 'single',
    members,
    children,
    assets,
    liabilities: [],
    householdExpenses: 생활비항목.map((r, i) => ({
      id: `e${i + 1}`,
      비목: r.비목,
      세부: r.세부,
      월금액: r.월금액,
      성격: r.성격,
    })),
    // 기존 모델은 「생활비」 시트 합계를 쓴다. 비목 합계와 같으면 null 로 둬 비목을 따라가게 한다.
    월생활비직접: p.월생활비 === 생활비항목.reduce((n, r) => n + r.월금액, 0) ? null : p.월생활비,
    housing: {
      희망매매가: p.희망매매가,
      반전세보증금: p.반전세보증금,
      // 엔진 입력에는 「직접 입력한 임대 조건」 칸이 없다. 비율로만 들고 있으므로
      // 되돌릴 때는 비워 둔다 — 추정치를 직접 입력으로 바꿔 적지 않는다.
      전세보증금: null,
      월세: null,
      시도: '서울특별시',
      시군구: '',
      단지: '',
      전용면적: null,
    },
    비상자금유보: p.비상자금,
    marriage:
      // 결혼 비용·축의금·증여가 남아 있으면 이미 혼인한 가구에도 결혼 계획을 유지한다 —
      // 투영으로 금액이 사라지지 않게 한다.
      부부 && (p.결혼까지개월 > 0 || p.결혼비용 > 0 || p.축의금 > 0 || p.양가증여 > 0)
        ? {
            // 예식 시점은 기준일 + 결혼까지 개월이다. 설계 시작 연도와 다를 수 있다.
            예정연도: 더한달(profile.asOfDate, p.결혼까지개월).연,
            예정월: 더한달(profile.asOfDate, p.결혼까지개월).월,
            비용: p.결혼비용,
            축의금: p.축의금,
            양가증여: p.양가증여,
          }
        : null,
    설계시작연도: p.시작연도,
    policyProfileId: 기본프로필ID,
    asOfDate: profile.asOfDate,
    priceReferenceYear: profile.priceReferenceYear,
    sourceVersions: { ...profile.sourceVersions, ...(opts.예시고객 ? { 사례: '가상 김OO 부부 (LP-2026-0004)' } : {}) },
  };

  // 투영해 보고 되돌아오지 않는 칸을 `엔진보정` 에 담는다 → 왕복이 무손실이 된다.
  const 되돌림 = personaFromHousehold(가구);
  const 보정: Record<string, unknown> = {};
  for (const key of Object.keys(defaultInput) as (keyof PersonaInput)[]) {
    if (되돌림[key] !== p[key]) 보정[key] = p[key];
  }
  return Object.keys(보정).length > 0 ? { ...가구, 엔진보정: 보정 } : 가구;
}

// ---------------------------------------------------------------------------
// 가구 → 엔진 (계산에 쓰는 방향)
// ---------------------------------------------------------------------------

function 수(값: number | null | undefined, 기본: number): number {
  return 값 === null || 값 === undefined || !Number.isFinite(값) ? 기본 : 값;
}

/**
 * 가구 모델을 엔진 입력으로 투영한다.
 *
 * - 솔로 가구는 `가구인원 = 1` 이다. 배우자 소득·연금 칸은 엔진에서 쓰이지 않는다.
 * - 교원 상세 모드가 아닌 구성원은 `직접입력` 으로 보내 호봉·수당표를 타지 않게 한다.
 * - 공통 가정은 정책 프로필이 덮어쓴다 — 고객 수정으로 금리·물가가 바뀌지 않는다.
 */
/**
 * 직접 입력한 임대 조건을 엔진이 쓰는 **비율**로 역산한다 (지시서 8절).
 *
 * - 전세보증금을 넣었으면 `전세가율 = 전세보증금 ÷ 희망매매가`
 * - 월세를 넣었으면 `전월세전환율 = 월세 × 12 ÷ (전세가 − 반전세보증금)`
 *
 * 비우면 비율 기본값(평균 전세가율·전월세전환율)을 그대로 쓰고, 화면은 그 값을
 * 「가정 기반 추정」으로 표시한다.
 */
export function 전세가율보정(h: HouseholdPlanInput): Partial<PersonaInput> {
  const out: Partial<PersonaInput> = {};
  const 매매가 = h.housing.희망매매가;
  const 전세 = h.housing.전세보증금;
  const 월세 = h.housing.월세;
  const 보증금 = h.housing.반전세보증금 ?? 0;
  if (전세 !== null && 전세 > 0 && 매매가 !== null && 매매가 > 0) {
    out.전세가율 = 전세 / 매매가;
  }
  const 전세가 = 전세 !== null && 전세 > 0 ? 전세 : 매매가 !== null ? 매매가 * (out.전세가율 ?? defaultInput.전세가율) : null;
  if (월세 !== null && 월세 > 0 && 전세가 !== null && 전세가 - 보증금 > 0) {
    out.전월세전환율 = (월세 * 12) / (전세가 - 보증금);
  }
  return out;
}

/** 임대 조건이 직접 입력인지 추정인지 — 화면 배지에 쓴다. */
export function 임대조건출처(h: HouseholdPlanInput): { 전세: '직접입력' | '추정'; 월세: '직접입력' | '추정' } {
  return {
    전세: h.housing.전세보증금 !== null && h.housing.전세보증금 > 0 ? '직접입력' : '추정',
    월세: h.housing.월세 !== null && h.housing.월세 > 0 ? '직접입력' : '추정',
  };
}

export function personaFromHousehold(h: HouseholdPlanInput): PersonaInput {
  const me = 본인(h);
  const sp = 배우자(h);
  const 솔로 = 솔로인가(h);
  const profile = policyProfile(h.policyProfileId);
  const 시작연도 = h.설계시작연도;

  const 나 = me ?? null;
  const 내나이 = 나 ? 수(만나이계산(나, h.asOfDate), defaultInput.남편나이) : defaultInput.남편나이;
  const 배나이 = sp ? 수(만나이계산(sp, h.asOfDate), defaultInput.아내나이) : defaultInput.아내나이;

  const 내모드: PersonaInput['남편소득모드'] = 나?.임금곡선 ? '통계곡선' : '직접입력';
  const 배모드: PersonaInput['아내소득모드'] = sp?.교원상세 ? '교원상세' : '직접입력';

  const 내세전 = 나 ? 구성원연세전(나, 2026) : null;
  const 내세후 = 나 ? 구성원연실수령(나, 2026) : null;
  const 배세전 = sp ? 구성원연세전(sp, 2026) : null;
  const 배세후 = sp ? 구성원연실수령(sp, 2026) : null;

  const 월생활비 = 수(가구월생활비(h), defaultInput.월생활비);
  const 자녀들 = h.children.filter(c => c.birthYear !== null);
  const 종료나이들 = 자녀들.map(c => c.비용적용종료나이).filter(v => Number.isFinite(v));

  const base: PersonaInput = {
    ...defaultInput,

    가구인원: 솔로 ? 1 : 2,
    월생활비,
    // 자녀별 종료 나이가 다르면 **가장 긴** 기간을 쓴다 — 비용을 일찍 끊어 설계를
    // 좋아 보이게 하지 않는다. 자녀별로 다른 값은 화면에 따로 표시한다.
    양육비적용종료나이: 종료나이들.length > 0 ? Math.max(...종료나이들) : defaultInput.양육비적용종료나이,

    남편나이: 내나이,
    아내나이: 솔로 ? defaultInput.아내나이 : 배나이,
    시작연도,
    결혼까지개월: h.marriage ? 수(개월차(h.asOfDate, h.marriage.예정연도, h.marriage.예정월), defaultInput.결혼까지개월) : 0,

    남편소득모드: 내모드,
    남편세전연봉: 내모드 === '통계곡선' ? 수(내세전, defaultInput.남편세전연봉) : defaultInput.남편세전연봉,
    남편직접세전연액: 내모드 === '직접입력' ? 수(내세전, 0) : 0,
    남편직접세후연액: 내모드 === '직접입력' ? 수(내세후, 0) : 0,
    남편직접상승률: 나?.임금곡선?.상승률수동 ?? null,
    남편회사규모: 나?.임금곡선?.회사규모 ?? defaultInput.남편회사규모,
    남편학력: 나?.임금곡선?.학력 ?? defaultInput.남편학력,
    남편성별: 나?.임금곡선?.성별 ?? defaultInput.남편성별,
    남편상승률수동: 나?.임금곡선?.상승률수동 ?? null,
    남편결혼전생활비: 수(나?.결혼전월생활비 ?? null, 0),

    아내소득모드: 배모드,
    아내직접세전연액: 배모드 === '직접입력' ? 수(배세전, 0) : 0,
    아내직접세후연액: 배모드 === '직접입력' ? 수(배세후, 0) : 0,
    아내직접상승률: null,
    아내호봉2026: 수(sp?.교원상세?.호봉 ?? null, defaultInput.아내호봉2026),
    아내임용연도: 수(sp?.교원상세?.임용연도 ?? null, defaultInput.아내임용연도),
    담임수당: sp?.교원상세 ? (sp.교원상세.담임여부 ? 수(sp.교원상세.담임수당, defaultInput.담임수당) : 0) : 0,
    아내결혼전생활비: 수(sp?.결혼전월생활비 ?? null, 0),
    // 육아휴직 소득 감소는 교원 상세 모드에서 확인한 일정만 쓴다.
    육아휴직적용: 배모드 === '교원상세' ? 1 : 0,

    남편은퇴나이: 수(나?.은퇴나이 ?? null, defaultInput.남편은퇴나이),
    아내은퇴나이: 수(sp?.은퇴나이 ?? null, defaultInput.아내은퇴나이),
    남편연금개시나이: 수(연금개시(나), defaultInput.남편연금개시나이),
    아내연금개시나이: 수(연금개시(sp ?? null), defaultInput.아내연금개시나이),

    // 자녀별 「월 양육비」가 하나라도 있으면 그 값을 쓴다 (우선순위 1).
    // 자녀마다 다르면 가장 큰 값을 쓴다 — 비용을 낮춰 설계를 좋아 보이게 하지 않는다.
    자녀월양육비: (() => {
      const 값들 = 자녀들.map(c => c.월양육비).filter((v): v is number => v !== null && Number.isFinite(v));
      return 값들.length > 0 ? Math.max(...값들) : null;
    })(),
    자녀수: 자녀들.length,
    첫째출생연도: 수(자녀들[0]?.birthYear ?? null, defaultInput.첫째출생연도),
    둘째출생연도: 수(자녀들[1]?.birthYear ?? null, defaultInput.둘째출생연도),
    출생월: 수(자녀들[0]?.birthMonth ?? null, defaultInput.출생월),

    남편예금: 종류별자산({ assets: h.assets.filter(a => a.ownerId !== 'm2') }, '예금'),
    남편투자자산: 종류별자산({ assets: h.assets.filter(a => a.ownerId !== 'm2') }, '투자'),
    남편청약저축: 종류별자산(h, '청약저축'),
    아내예금: 솔로 ? 0 : 종류별자산({ assets: h.assets.filter(a => a.ownerId === 'm2') }, '예금'),
    아내공제회: 솔로 ? 0 : 종류별자산(h, '공제회'),

    결혼비용: 수(h.marriage?.비용 ?? null, 0),
    축의금: 수(h.marriage?.축의금 ?? null, 0),
    양가증여: 수(h.marriage?.양가증여 ?? null, 0),
    비상자금: 수(h.비상자금유보, defaultInput.비상자금),

    희망매매가: 수(h.housing.희망매매가, defaultInput.희망매매가),
    반전세보증금: 수(h.housing.반전세보증금, defaultInput.반전세보증금),
  };

  // 가구 모델이 표현하지 못하는 사용자 값을 되살린다 (무손실 투영).
  const 보정 = h.엔진보정 ?? {};
  const 보정적용 = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(보정)) {
    // 희망매매가는 가구 모델 칸이 현재 값이다. 보정에 남은 예전 금액으로 되돌리지 않는다.
    if (k === '희망매매가') continue;
    if (k in defaultInput) 보정적용[k] = v;
  }

  // 공통 가정은 마지막에 프로필이 덮어쓴다 (E5) — 보정보다 프로필이 이긴다.
  const 프로필반영 = 프로필적용(보정적용 as PersonaInput, profile);

  /*
   * 확인한 임대 조건(직접 입력)은 **공통 가정보다 우선한다** (지시서 8절).
   *
   * 엔진은 전세가를 `희망매매가 × 전세가율` 로, 월세를 `(전세가 − 보증금) ×
   * 전월세전환율 / 12` 로 만든다. 그래서 직접 입력한 금액을 비율로 역산해 마지막에
   * 덮는다 — 계산 구조를 바꾸지 않고 입력한 금액이 그대로 쓰이게 하는 방법이다.
   * 비워 두면 프로필의 평균 비율이 그대로 남고, 화면은 그 값을 「가정 기반 추정」으로
   * 표시한다.
   */
  return { ...프로필반영, ...전세가율보정(h) };
}

/** 기준일에 개월을 더한 연·월 */
export function 더한달(asOfDate: string, 개월: number): { 연: number; 월: number } {
  const [y, m = '1'] = asOfDate.split('-');
  const 총 = Number(y) * 12 + (Number(m) - 1) + 개월;
  return { 연: Math.floor(총 / 12), 월: (총 % 12) + 1 };
}

/** 기준일부터 결혼 예정 시점까지 남은 개월. 값이 없으면 null. */
export function 개월차(asOfDate: string, 예정연도: number | null, 예정월: number | null): number | null {
  if (예정연도 === null) return null;
  const [y, m = '1'] = asOfDate.split('-');
  const 기준 = Number(y) * 12 + Number(m);
  const 목표 = 예정연도 * 12 + (예정월 ?? 1);
  if (!Number.isFinite(기준) || !Number.isFinite(목표)) return null;
  return Math.max(0, 목표 - 기준);
}

/** 공적연금(국민·공무원·사학·군인) 중 가장 이른 개시 나이. 없으면 null. */
function 연금개시(m: Member | null | undefined): number | null {
  if (!m) return null;
  const 공적: import('./types').PensionKind[] = ['국민연금', '공무원연금', '사학연금', '군인연금'];
  const 나이들 = m.pensions.filter(p => 공적.includes(p.kind)).map(p => p.개시나이).filter((v): v is number => v !== null);
  return 나이들.length === 0 ? null : Math.min(...나이들);
}

/** 주거 투입 가능 자기자금 — 화면이 자산 목록과 같은 규칙을 쓰게 한다. */
export function 투입가능합계(h: HouseholdPlanInput): number {
  return 주거투입가능자산(h);
}
