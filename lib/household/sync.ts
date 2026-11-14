/**
 * 엔진 입력의 변경을 가구 모델에 되돌려 반영한다.
 *
 * 화면의 슬라이더·입력칸(연봉 조정, 희망 주택 가격, 생활비, 은퇴 나이…)은 편의상
 * `PersonaInput` 한 칸을 바꾼다. 그 변경이 가구 모델에 반영되지 않으면 두 모양이
 * 어긋나고, 다음 저장에서 조용히 되돌려진다.
 *
 * 그래서 변경은 **항상 이 함수를 거친다**: `가구반영(가구, patch)` 이 가구 모델을
 * 고치고, 다시 `personaFromHousehold` 로 투영하면 같은 값이 나온다.
 * 매핑이 없는 칸(공통 가정 등)은 가구 모델을 건드리지 않는다 — 정책 프로필이
 * 고정하는 값이라 화면에서 바꿀 수 없다.
 */

import type { PersonaInput } from '../data/persona';
import {
  배우자,
  본인,
  type Child,
  type HouseholdPlanInput,
  type IncomeEntry,
  type Member,
} from './types';

function 구성원교체(h: HouseholdPlanInput, memberId: string, update: (m: Member) => Member): HouseholdPlanInput {
  return { ...h, members: h.members.map(m => (m.memberId === memberId ? update(m) : m)) };
}

/** 첫 소득 줄의 값을 바꾼다. 줄이 없으면 하나 만든다. */
function 소득설정(m: Member, patch: Partial<Pick<IncomeEntry, 'net' | 'gross' | 'period' | '비례추정'>>): Member {
  const 첫줄 = m.incomes[0];
  if (!첫줄) {
    return {
      ...m,
      incomes: [
        {
          id: `${m.memberId}-i1`,
          kind: '근로',
          label: '급여',
          net: null,
          gross: null,
          period: '연',
          상여포함: true,
          시작연도: null,
          종료연도: null,
          비례추정: false,
          ...patch,
        },
      ],
    };
  }
  return { ...m, incomes: [{ ...첫줄, ...patch }, ...m.incomes.slice(1)] };
}

/** 연액으로 들어온 값을 그 줄의 기간 단위로 되돌린다. */
function 기간맞춤(e: IncomeEntry | undefined, 연액: number): number {
  return e?.period === '월' ? 연액 / 12 : 연액;
}

function 자녀맞춤(children: Child[], 수: number, 출생: (number | null)[], 월: number | null): Child[] {
  const out: Child[] = [];
  for (let i = 0; i < 수; i++) {
    const 기존 = children[i];
    out.push({
      childId: 기존?.childId ?? `c${i + 1}`,
      표시명: 기존?.표시명 ?? (i === 0 ? '첫째' : `${i + 1}째`),
      구분: 기존?.구분 ?? '계획',
      birthYear: 출생[i] ?? 기존?.birthYear ?? null,
      birthMonth: 월 ?? 기존?.birthMonth ?? null,
      비용적용시작나이: 기존?.비용적용시작나이 ?? 0,
      비용적용종료나이: 기존?.비용적용종료나이 ?? 18,
      월양육비: 기존?.월양육비 ?? null,
    });
  }
  return out;
}

/**
 * `PersonaInput` 변경을 가구 모델에 반영한다.
 *
 * @param h 현재 가구 모델
 * @param patch 바뀐 엔진 입력 칸들
 */
export function 가구반영(h: HouseholdPlanInput, patch: Partial<PersonaInput>): HouseholdPlanInput {
  let next = h;
  const me = 본인(h);
  const sp = 배우자(h);

  // --- 소득 ---
  if (me) {
    if (patch.남편세전연봉 !== undefined && me.임금곡선) {
      next = 구성원교체(next, me.memberId, m => 소득설정(m, { gross: 기간맞춤(m.incomes[0], patch.남편세전연봉!) }));
    }
    if (patch.남편직접세전연액 !== undefined && !me.임금곡선) {
      next = 구성원교체(next, me.memberId, m => 소득설정(m, { gross: 기간맞춤(m.incomes[0], patch.남편직접세전연액!) }));
    }
    if (patch.남편직접세후연액 !== undefined && !me.임금곡선) {
      next = 구성원교체(next, me.memberId, m => 소득설정(m, { net: 기간맞춤(m.incomes[0], patch.남편직접세후연액!) }));
    }
    if (patch.남편나이 !== undefined) {
      next = 구성원교체(next, me.memberId, m => ({ ...m, 만나이: patch.남편나이!, birthDate: null }));
    }
    if (patch.남편은퇴나이 !== undefined) {
      next = 구성원교체(next, me.memberId, m => ({ ...m, 은퇴나이: patch.남편은퇴나이! }));
    }
    if (patch.남편연금개시나이 !== undefined) {
      next = 구성원교체(next, me.memberId, m => ({
        ...m,
        pensions: m.pensions.map(p => (p.kind === '국민연금' || p.kind === '공무원연금' ? { ...p, 개시나이: patch.남편연금개시나이! } : p)),
      }));
    }
    if (patch.남편결혼전생활비 !== undefined) {
      next = 구성원교체(next, me.memberId, m => ({ ...m, 결혼전월생활비: patch.남편결혼전생활비! }));
    }
  }

  if (sp) {
    if (patch.아내직접세전연액 !== undefined && !sp.교원상세) {
      next = 구성원교체(next, sp.memberId, m => 소득설정(m, { gross: 기간맞춤(m.incomes[0], patch.아내직접세전연액!) }));
    }
    if (patch.아내직접세후연액 !== undefined && !sp.교원상세) {
      next = 구성원교체(next, sp.memberId, m => 소득설정(m, { net: 기간맞춤(m.incomes[0], patch.아내직접세후연액!) }));
    }
    if (patch.아내나이 !== undefined) {
      next = 구성원교체(next, sp.memberId, m => ({ ...m, 만나이: patch.아내나이!, birthDate: null }));
    }
    if (patch.아내은퇴나이 !== undefined) {
      next = 구성원교체(next, sp.memberId, m => ({ ...m, 은퇴나이: patch.아내은퇴나이! }));
    }
    if (patch.아내연금개시나이 !== undefined) {
      next = 구성원교체(next, sp.memberId, m => ({
        ...m,
        pensions: m.pensions.map(p => (p.kind === '국민연금' || p.kind === '공무원연금' ? { ...p, 개시나이: patch.아내연금개시나이! } : p)),
      }));
    }
    if (patch.아내호봉2026 !== undefined && sp.교원상세) {
      next = 구성원교체(next, sp.memberId, m => ({ ...m, 교원상세: { ...m.교원상세!, 호봉: patch.아내호봉2026! } }));
    }
    if (patch.아내임용연도 !== undefined && sp.교원상세) {
      next = 구성원교체(next, sp.memberId, m => ({ ...m, 교원상세: { ...m.교원상세!, 임용연도: patch.아내임용연도! } }));
    }
    if (patch.담임수당 !== undefined && sp.교원상세) {
      next = 구성원교체(next, sp.memberId, m => ({
        ...m,
        교원상세: { ...m.교원상세!, 담임여부: patch.담임수당! > 0, 담임수당: patch.담임수당! },
      }));
    }
    if (patch.아내결혼전생활비 !== undefined) {
      next = 구성원교체(next, sp.memberId, m => ({ ...m, 결혼전월생활비: patch.아내결혼전생활비! }));
    }
  }

  // --- 주거 ---
  if (patch.희망매매가 !== undefined || patch.반전세보증금 !== undefined) {
    next = {
      ...next,
      housing: {
        ...next.housing,
        희망매매가: patch.희망매매가 ?? next.housing.희망매매가,
        반전세보증금: patch.반전세보증금 ?? next.housing.반전세보증금,
      },
    };
  }

  // --- 생활비 ---
  if (patch.월생활비 !== undefined) {
    next = { ...next, 월생활비직접: patch.월생활비 };
  }

  // --- 자녀 ---
  if (patch.자녀수 !== undefined || patch.첫째출생연도 !== undefined || patch.둘째출생연도 !== undefined || patch.출생월 !== undefined) {
    const 수 = patch.자녀수 ?? next.children.filter(c => c.birthYear !== null).length;
    const 출생 = [
      patch.첫째출생연도 ?? next.children[0]?.birthYear ?? null,
      patch.둘째출생연도 ?? next.children[1]?.birthYear ?? null,
    ];
    next = { ...next, children: 자녀맞춤(next.children, Math.max(0, Math.trunc(수)), 출생, patch.출생월 ?? null) };
  }
  if (patch.양육비적용종료나이 !== undefined && patch.양육비적용종료나이 !== null) {
    next = { ...next, children: next.children.map(c => ({ ...c, 비용적용종료나이: patch.양육비적용종료나이! })) };
  }

  // --- 결혼·비상자금 ---
  if (patch.비상자금 !== undefined) {
    next = { ...next, 비상자금유보: patch.비상자금 };
  }
  if (next.marriage) {
    const m = next.marriage;
    if (patch.결혼비용 !== undefined || patch.축의금 !== undefined || patch.양가증여 !== undefined) {
      next = {
        ...next,
        marriage: {
          ...m,
          비용: patch.결혼비용 ?? m.비용,
          축의금: patch.축의금 ?? m.축의금,
          양가증여: patch.양가증여 ?? m.양가증여,
        },
      };
    }
  }

  // --- 자산 ---
  const 자산매핑: { key: keyof PersonaInput; kind: import('./types').AssetKind; owner: 'm1' | 'm2' }[] = [
    { key: '남편예금', kind: '예금', owner: 'm1' },
    { key: '남편투자자산', kind: '투자', owner: 'm1' },
    { key: '남편청약저축', kind: '청약저축', owner: 'm1' },
    { key: '아내예금', kind: '예금', owner: 'm2' },
    { key: '아내공제회', kind: '공제회', owner: 'm2' },
  ];
  for (const { key, kind, owner } of 자산매핑) {
    const v = patch[key];
    if (v === undefined || typeof v !== 'number') continue;
    const 대상 = next.assets.find(a => a.kind === kind && (a.ownerId ?? 'm1') === owner);
    next = 대상
      ? { ...next, assets: next.assets.map(a => (a === 대상 ? { ...a, balance: v } : a)) }
      : {
          ...next,
          assets: [
            ...next.assets,
            {
              assetId: `a-${kind}-${owner}`,
              label: kind,
              kind,
              balance: v,
              ownerId: owner,
              지분: 1,
              주거투입가능: kind === '예금' || kind === '투자',
              금융자산: true,
            },
          ],
        };
  }

  // --- 설계 시작 연도 ---
  if (patch.시작연도 !== undefined) {
    next = { ...next, 설계시작연도: patch.시작연도 };
  }

  return next;
}
