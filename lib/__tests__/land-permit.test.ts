/**
 * 토지거래허가구역(토허제) 판정 테스트.
 *
 * 지키는 것
 *   1. 해당 지역 / 비해당 지역
 *   2. 만료일 경과 → 「지정 연장 여부 확인 필요」
 *   3. 임차(전세·반전세·월세) → 「해당 없음」
 *   4. 판정이 금액·매수 판정을 바꾸지 않는다 (안내만 한다)
 */

import { describe, expect, it } from 'vitest';

import {
  LAND_USE_ENV,
  landUseProviderNames,
  manualLandUseProvider,
  selectLandUseProvider,
  만료임박일수,
  구역찾기,
  배지문구,
  지정상태판정,
  취득거래인가,
  토허제판정,
  시도전역지정,
  시도알아내기,
} from '../land-permit';
import { sampleGoals } from '../goals';
import { defaultInput } from '../data/persona';
import { 실거주의무년, 허가구역목록, 대상제외 } from '../data/land-permit-zones';

/** 지정 기간 한가운데 — 2026-01-15 */
const 기간중 = new Date('2026-01-15T00:00:00+09:00');
/** 만료 임박 — 2026-11-09 (오늘) */
const 오늘 = new Date('2026-11-09T00:00:00+09:00');
/** 만료 경과 — 2027-03-01 */
const 만료후 = new Date('2027-03-01T00:00:00+09:00');
/** 지정 전 — 2025-09-01 */
const 지정전 = new Date('2025-09-01T00:00:00+09:00');

describe('규정표', () => {
  it('서울 25개 자치구 + 경기 12개 지역 = 37곳', () => {
    expect(허가구역목록.filter(z => z.시도 === '서울특별시')).toHaveLength(25);
    expect(허가구역목록.filter(z => z.시도 === '경기도')).toHaveLength(12);
    expect(허가구역목록).toHaveLength(37);
  });

  it('지역코드가 5자리이고 중복이 없다', () => {
    for (const z of 허가구역목록) expect(z.지역코드).toMatch(/^\d{5}$/);
    const 코드들 = 허가구역목록.map(z => z.지역코드);
    expect(new Set(코드들).size).toBe(코드들.length);
  });

  it('모든 항목이 1차 출처 미확인으로 표시된다', () => {
    // 1차 출처(국토부·서울시 고시)에 자동 조회로 닿지 못했다 — VERIFICATION 13절.
    for (const z of 허가구역목록) {
      expect(z.확인필요).toBe(true);
      expect(z.확인일).toBe('2026-11-09');
      expect(z.근거).toContain('1차 출처 미확인');
    }
  });

  it('대상은 아파트와 동일 단지 내 연립·다세대이고 오피스텔은 제외다', () => {
    for (const z of 허가구역목록) {
      expect(z.대상).toContain('아파트');
      expect(z.대상).toContain('연립·다세대(동일 단지 내)');
    }
    expect(대상제외).toContain('오피스텔');
  });

  it('실거주 의무는 2년이다', () => {
    expect(실거주의무년).toBe(2);
  });
});

describe('해당 지역 판정', () => {
  it('서울 송파구 매수 → 허가 필요', () => {
    const r = 토허제판정('11710', '매매', 기간중);
    expect(r.해당).toBe(true);
    expect(r.상태).toBe('지정');
    expect(r.구역?.시군구).toBe('송파구');
    expect(r.요약).toContain('토지거래허가구역');
  });

  it('안내에 허가·실거주·전세 낀 매수 불가가 모두 들어간다', () => {
    const r = 토허제판정('11710', '매매', 기간중);
    const 전체 = r.안내.join(' ');
    expect(전체).toContain('허가');
    expect(전체).toContain('2년 실거주');
    expect(전체).toContain('전세를 낀 매수');
    expect(전체).toContain('토지이음');
  });

  it('경기 성남시 분당구도 해당된다', () => {
    expect(토허제판정('41135', '매매', 기간중).해당).toBe(true);
  });

  it('경기 12곳에 과천·광명·수원 3구·안양 동안·용인 수지·의왕·하남이 들어간다', () => {
    const 경기 = 허가구역목록.filter(z => z.시도 === '경기도').map(z => z.시군구);
    for (const 이름 of ['과천시', '광명시', '성남시 분당구', '성남시 수정구', '성남시 중원구',
      '수원시 영통구', '수원시 장안구', '수원시 팔달구', '안양시 동안구',
      '용인시 수지구', '의왕시', '하남시']) {
      expect(경기, `${이름} 누락`).toContain(이름);
    }
  });

  it('지정 안 된 지역은 해당 없음 — 다만 필지 확인 안내는 남긴다', () => {
    // 부산 해운대구 (26350) 는 10·15 대책 지정에 없다
    const r = 토허제판정('26350', '매매', 기간중);
    expect(r.해당).toBe(false);
    expect(r.구역).toBeNull();
    expect(r.확인필요).toBe(true);
    expect(r.안내.join(' ')).toContain('토지이음');
  });

  it('지역을 비우면 입력을 요청한다 — 지어내지 않는다', () => {
    for (const 값 of [null, undefined, '', '  ', '117', '1171a']) {
      const r = 토허제판정(값, '매매', 기간중);
      expect(r.해당).toBe(false);
      expect(r.요약).toContain('지역을 입력하면');
    }
  });
});

describe('임차는 해당 없음', () => {
  it('전세·반전세·월세는 허가 대상이 아니다', () => {
    for (const 유형 of ['전세', '반전세', '월세'] as const) {
      const r = 토허제판정('11710', 유형, 기간중);
      expect(r.해당).toBe(false);
      expect(r.요약).toContain('토지거래허가 대상이 아닙니다');
      expect(r.안내).toHaveLength(0);
      // 임차는 확인할 것이 없다 — '확인 필요'를 띄우지 않는다
      expect(r.확인필요).toBe(false);
      expect(배지문구(r)).toBe('토허제 해당 없음');
    }
  });

  it('소유권이 넘어가는 거래만 대상이다', () => {
    expect(취득거래인가('매매')).toBe(true);
    expect(취득거래인가('전세')).toBe(false);
    expect(취득거래인가('반전세')).toBe(false);
    expect(취득거래인가('월세')).toBe(false);
  });
});

describe('지정 기간', () => {
  const 송파 = 구역찾기('11710')!;

  it('지정일 전은 지정전', () => {
    expect(지정상태판정(송파, 지정전)).toBe('지정전');
    const r = 토허제판정('11710', '매매', 지정전);
    expect(r.해당).toBe(false);
    expect(r.요약).toContain('2025-10-20부터 지정');
  });

  it('기간 한가운데는 지정', () => {
    expect(지정상태판정(송파, 기간중)).toBe('지정');
  });

  it('만료 90일 안쪽은 만료임박 — 연장 여부를 확인하라고 한다', () => {
    expect(만료임박일수).toBe(90);
    expect(지정상태판정(송파, 오늘)).toBe('만료임박');
    const r = 토허제판정('11710', '매매', 오늘);
    // 임박이어도 아직 지정 중이므로 허가는 필요하다
    expect(r.해당).toBe(true);
    expect(r.안내.join(' ')).toContain('지정 연장 여부를 확인');
    expect(배지문구(r)).toBe('토허제 · 연장 확인 필요');
  });

  it('만료일이 지나면 「지정 연장 여부 확인 필요」', () => {
    expect(지정상태판정(송파, 만료후)).toBe('만료');
    const r = 토허제판정('11710', '매매', 만료후);
    expect(r.해당).toBe(false);
    expect(r.상태).toBe('만료');
    expect(r.요약).toContain('지정 연장 여부 확인 필요');
    expect(r.확인필요).toBe(true);
  });

  it('만료일 당일은 아직 지정으로 본다', () => {
    expect(지정상태판정(송파, new Date('2026-12-31T00:00:00+09:00'))).toBe('만료임박');
  });
});

describe('배지 문구', () => {
  it('지정 중이면 「토지거래허가구역」', () => {
    expect(배지문구(토허제판정('11710', '매매', 기간중))).toBe('토지거래허가구역');
  });
  it('비해당 지역은 배지를 띄우지 않는다', () => {
    expect(배지문구(토허제판정('26350', '매매', 기간중))).toBeNull();
  });
});

describe('필지 단위 조회 provider — 인터페이스만', () => {
  it('지금 등록된 provider 는 manual 하나다', () => {
    expect(landUseProviderNames()).toEqual(['manual']);
    expect(selectLandUseProvider({}).name).toBe('manual');
    expect(selectLandUseProvider({ [LAND_USE_ENV]: 'nope' }).name).toBe('manual');
  });

  it('manual 은 자동 조회가 아니고 지정 여부를 단정하지 않는다', async () => {
    expect(manualLandUseProvider.자동).toBe(false);
    const r = await manualLandUseProvider.lookup({ 주소: '서울 송파구 잠실동 1' });
    expect(r?.허가구역).toBeNull();
    expect(r?.확인필요).toBe(true);
    expect(r?.출처).toContain('토지이음');
  });
});

describe('시도 전역 지정 — 자치구를 몰라도 판정된다', () => {
  it('서울은 25개 자치구가 모두 지정되어 「서울」만 알아도 해당된다', () => {
    expect(시도전역지정('서울특별시')).not.toBeNull();
    const r = 토허제판정(null, '매매', 기간중, '서울특별시');
    expect(r.해당).toBe(true);
    expect(r.요약).toContain('서울특별시 전역');
  });

  it('「서울」 약칭도 받는다', () => {
    expect(시도알아내기('서울')).toBe('서울특별시');
    expect(시도알아내기('서울특별시 성동구')).toBe('서울특별시');
    expect(토허제판정(null, '매매', 기간중, '서울 어딘가').해당).toBe(true);
  });

  it('경기는 12곳만 지정이라 시도만으로는 판정하지 않는다', () => {
    expect(시도전역지정('경기도')).toBeNull();
    const r = 토허제판정(null, '매매', 기간중, '경기도');
    expect(r.해당).toBe(false);
    expect(r.요약).toContain('지역을 입력하면');
  });

  it('모르는 시도는 판정하지 않는다', () => {
    expect(시도알아내기('부산광역시')).toBeNull();
    expect(시도알아내기('')).toBeNull();
    expect(토허제판정(null, '매매', 기간중, '부산 해운대구').해당).toBe(false);
  });

  it('서울 전역 판정도 임차에는 적용되지 않는다', () => {
    expect(토허제판정(null, '전세', 기간중, '서울특별시').해당).toBe(false);
  });
});

describe('예시 고객(김OO 부부)', () => {
  it('희망 지역이 서울이라 매수안에 토허제 안내가 붙는다', () => {
    const 주택 = sampleGoals(defaultInput).find(g => g.type === 'housing')!;
    expect(주택.type === 'housing' && 주택.details.지역).toBe('서울특별시');
    const r = 토허제판정(null, '매매', 오늘, '서울특별시');
    expect(r.해당).toBe(true);
  });

  it('판정 결과에 금액이나 매수 가능·불가 판정이 없다 — 안내만 한다', () => {
    const r = 토허제판정('11710', '매매', 오늘);
    // 돌려주는 모양이 안내용 필드뿐이다. 금액·판정 필드가 아예 없다.
    expect(Object.keys(r).sort()).toEqual(['구역', '링크', '상태', '안내', '요약', '확인필요', '해당'].sort());
    // 주거조달의 판정 문구('가능 — …', '불가 — …')를 만들지 않는다.
    expect(r.요약).not.toMatch(/^(가능|불가)/);
    for (const 문장 of r.안내) expect(문장).not.toMatch(/^(가능|불가)/);
    // 금액을 담지 않는다 (원 단위 숫자 필드가 없다).
    expect(JSON.stringify(r)).not.toMatch(/\d{9,}/);
  });
});
