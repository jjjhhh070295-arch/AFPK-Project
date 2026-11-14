/**
 * 가구 모델 ↔ 엔진 입력 투영.
 *
 * 핵심 보장: 김OO 부부(= `defaultInput`)는 가구 모델로 올렸다가 다시 투영해도
 * **엔진 입력이 1원도 달라지지 않는다.** 기존 고객을 잃지 않는 전환(로드맵 6쪽)의
 * 근거이고, 마이그레이션이 값을 조용히 바꾸지 않는다는 증거다.
 */

import { describe, expect, it } from 'vitest';

import { defaultInput, type PersonaInput } from '../data/persona';
import { 생활비합계 } from '../data/tables';
import { householdFromPersona, personaFromHousehold, 개월차 } from '../household/project';
import {
  가구월생활비,
  구성원연실수령,
  금융자산합계,
  부채합계,
  순자산,
  솔로인가,
  만나이계산,
  총자산,
  월부채상환,
  배우자,
  본인,
  type HouseholdPlanInput,
} from '../household/types';
import { 현금흐름 } from '../calc/cashflow';
import { 결혼시점자기자금 } from '../calc/equity';

const 기준가구 = householdFromPersona(defaultInput, { 예시고객: true });

describe('김OO 부부 왕복', () => {
  it('엔진 입력이 그대로 돌아온다', () => {
    const 돌아온 = personaFromHousehold(기준가구);
    for (const key of Object.keys(defaultInput) as (keyof PersonaInput)[]) {
      expect(돌아온[key], `${key} 가 달라졌다`).toEqual(defaultInput[key]);
    }
  });

  it('구성원 2명으로 명시 변환한다 — 0원 가짜 배우자가 아니다', () => {
    expect(기준가구.members).toHaveLength(2);
    expect(기준가구.householdType).toBe('couple');
    expect(솔로인가(기준가구)).toBe(false);
    expect(본인(기준가구)?.임금곡선).not.toBeNull();
    expect(배우자(기준가구)?.교원상세).toEqual({ 호봉: 14, 임용연도: 2021, 담임여부: true, 담임수당: 200_000 });
    // 교원 상세가 아닌 구성원에게 교직 수당이 생기지 않는다
    expect(본인(기준가구)?.교원상세).toBeNull();
  });

  it('현금흐름·자기자금이 기존 값과 같다', () => {
    const p = personaFromHousehold(기준가구);
    expect(결혼시점자기자금(p).합계).toBe(결혼시점자기자금(defaultInput).합계);
    expect(현금흐름(p).시나리오.반전세.첫해월여유).toBe(현금흐름(defaultInput).시나리오.반전세.첫해월여유);
  });

  it('자산은 한 번만 합산한다', () => {
    // 예금 6,000 + 투자 4,000 + 청약 200 + 아내 예금 1,500 + 공제회 2,500 = 1억 4,200만
    expect(총자산(기준가구)).toBe(142_000_000);
    expect(금융자산합계(기준가구)).toBe(142_000_000);
    expect(부채합계(기준가구)).toBe(0);
    expect(순자산(기준가구)).toBe(142_000_000);
    expect(월부채상환(기준가구)).toBe(0);
  });

  it('생활비는 비목 합계를 따라간다', () => {
    expect(가구월생활비(기준가구)).toBe(생활비합계);
    expect(기준가구.월생활비직접).toBeNull();
  });

  it('정책 프로필을 달고 기준일을 고객 수정일과 분리한다', () => {
    expect(기준가구.policyProfileId).toBe('team-2026.1');
    expect(기준가구.asOfDate).toBe('2026-10-28');
    expect(기준가구.priceReferenceYear).toBe(2026);
  });
});

describe('솔로 가구', () => {
  const 솔로: HouseholdPlanInput = {
    ...기준가구,
    householdType: 'single',
    maritalStatus: 'single',
    members: [
      {
        ...본인(기준가구)!,
        표시명: '본인',
        만나이: 45,
        직업명: '프리랜서 디자이너',
        고용유형: '프리랜서',
        임금곡선: null,
        incomes: [
          { id: 'i1', kind: '프리랜서', label: '프리랜서 수입', net: 3_200_000, gross: 3_800_000, period: '월', 상여포함: false, 시작연도: null, 종료연도: null, 비례추정: false },
        ],
        은퇴나이: 65,
      },
    ],
    assets: 기준가구.assets.filter(a => a.ownerId !== 'm2'),
    children: [],
    marriage: null,
    월생활비직접: 2_100_000,
  };

  it('배우자 칸을 만들지 않는다', () => {
    const p = personaFromHousehold(솔로);
    expect(p.가구인원).toBe(1);
    expect(p.아내직접세후연액).toBe(0);
    expect(p.아내직접세전연액).toBe(0);
    expect(p.육아휴직적용).toBe(0);
  });

  it('배우자 소득이 0 이고 교직 수당이 생기지 않는다', () => {
    const p = personaFromHousehold(솔로);
    const cf = 현금흐름(p);
    for (const row of cf.공통) {
      expect(row.아내세후).toBe(0);
      expect(row.아내세전정상).toBe(0);
      expect(row.육아휴직개월).toBe(0);
    }
  });

  it('본인 소득을 직접 입력값으로 쓴다', () => {
    const p = personaFromHousehold(솔로);
    expect(p.남편소득모드).toBe('직접입력');
    expect(p.남편직접세후연액).toBe(3_200_000 * 12);
    expect(p.남편직접세전연액).toBe(3_800_000 * 12);
    expect(구성원연실수령(솔로.members[0]!, 2027)).toBe(3_200_000 * 12);
  });

  it('가구 생활비는 직접 입력값을 쓴다', () => {
    expect(가구월생활비(솔로)).toBe(2_100_000);
    expect(personaFromHousehold(솔로).월생활비).toBe(2_100_000);
  });

  it('자녀가 없으면 양육비·지원금이 0 이다', () => {
    const p = personaFromHousehold(솔로);
    expect(p.자녀수).toBe(0);
    const cf = 현금흐름(p);
    for (const row of cf.공통) {
      expect(row.양육비).toBe(0);
      expect(row.자녀지원금).toBe(0);
    }
  });

  it('현금흐름이 오류 없이 계산된다', () => {
    const cf = 현금흐름(personaFromHousehold(솔로));
    expect(Number.isFinite(cf.시나리오.반전세.최저월여유)).toBe(true);
  });
});

describe('빈칸과 0 을 구분한다', () => {
  it('소득을 한 줄도 입력하지 않으면 null 이다', () => {
    const m = { ...본인(기준가구)!, incomes: [] };
    expect(구성원연실수령(m, 2027)).toBeNull();
  });

  it('0 을 입력하면 0 이다 — 무소득이다', () => {
    const m = {
      ...본인(기준가구)!,
      incomes: [{ id: 'x', kind: '근로' as const, label: '무소득', net: 0, gross: 0, period: '연' as const, 상여포함: false, 시작연도: null, 종료연도: null, 비례추정: false }],
    };
    expect(구성원연실수령(m, 2027)).toBe(0);
  });

  it('생활비 비목이 모두 비어 있으면 null 이다', () => {
    expect(가구월생활비({ 월생활비직접: null, householdExpenses: [] })).toBeNull();
    expect(가구월생활비({ 월생활비직접: null, householdExpenses: [{ id: 'a', 비목: 'x', 세부: '', 월금액: null, 성격: '고정' }] })).toBeNull();
  });
});

describe('소득 기간 — 시작·종료가 있으면 그 기간만', () => {
  const m = {
    ...본인(기준가구)!,
    incomes: [
      { id: 'a', kind: '근로' as const, label: '현직', net: 3_000_000, gross: 3_600_000, period: '월' as const, 상여포함: false, 시작연도: null, 종료연도: 2030, 비례추정: false },
      { id: 'b', kind: '사업' as const, label: '개업 후', net: 4_000_000, gross: 5_000_000, period: '월' as const, 상여포함: false, 시작연도: 2031, 종료연도: null, 비례추정: false },
    ],
  };

  it('기간이 끝난 소득은 빠진다', () => {
    expect(구성원연실수령(m, 2029)).toBe(36_000_000);
    expect(구성원연실수령(m, 2031)).toBe(48_000_000);
  });
});

describe('만 나이', () => {
  it('생년월이 있으면 기준일로 계산한다', () => {
    expect(만나이계산({ birthDate: '1994-03', 만나이: null }, '2026-10-28')).toBe(32);
    // 생일이 아직 오지 않았으면 한 살 적다
    expect(만나이계산({ birthDate: '1994-12', 만나이: null }, '2026-10-28')).toBe(31);
  });

  it('생년월이 없으면 입력한 만 나이를 쓴다', () => {
    expect(만나이계산({ birthDate: null, 만나이: 45 }, '2026-10-28')).toBe(45);
  });

  it('둘 다 없으면 null 이다 — 입력 필요', () => {
    expect(만나이계산({ birthDate: null, 만나이: null }, '2026-10-28')).toBeNull();
  });
});

describe('결혼까지 남은 개월', () => {
  it('기준일과 예정 시점의 차이다', () => {
    expect(개월차('2026-10-28', 2027, 4)).toBe(6);
    expect(개월차('2026-10-28', 2026, 10)).toBe(0);
    // 지난 날짜는 0 으로 둔다 — 음수 기간을 만들지 않는다
    expect(개월차('2026-10-28', 2025, 1)).toBe(0);
    expect(개월차('2026-10-28', null, null)).toBeNull();
  });
});
