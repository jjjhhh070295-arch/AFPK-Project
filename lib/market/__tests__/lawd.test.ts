/**
 * 시군구명 → 법정동코드 변환표와 분양가 provider 구조 테스트.
 *
 * 표본 10개는 실제 API 응답의 `sggCd` 와 대조해 확인했다 (VERIFICATION 10.4).
 * 여기서는 표의 모양과 검색 동작을 지킨다 — 네트워크를 타지 않는다.
 */

import { describe, expect, it } from 'vitest';

import { 시군구목록, 시군구이름, 시군구찾기, 지역해석, 전체이름 } from '../lawd';
import {
  PRESALE_ENV,
  manualProvider,
  presaleProviderNames,
  selectPresaleProvider,
  공식링크,
} from '../presale';

describe('법정동코드 표', () => {
  it('코드는 모두 5자리 숫자다', () => {
    for (const s of 시군구목록) expect(s.코드).toMatch(/^\d{5}$/);
  });

  it('코드가 중복되지 않는다', () => {
    const 코드들 = 시군구목록.map(s => s.코드);
    expect(new Set(코드들).size).toBe(코드들.length);
  });

  it('시도·이름이 비어 있지 않다', () => {
    for (const s of 시군구목록) {
      expect(s.시도.length).toBeGreaterThan(0);
      expect(s.이름.length).toBeGreaterThan(0);
    }
  });

  it('실제 응답으로 확인한 표본이 표와 같다', () => {
    // 2026-11-09 API 응답의 sggCd 와 대조 확인한 값들
    const 확인된 = [
      ['11110', '서울 종로구'],
      ['11680', '서울 강남구'],
      ['11710', '서울 송파구'],
      ['26350', '부산 해운대구'],
      ['27260', '대구 수성구'],
      ['28185', '인천 연수구'],
      ['30170', '대전 서구'],
      ['41135', '경기 성남시 분당구'],
      ['41117', '경기 수원시 영통구'],
      ['36110', '세종특별자치시'],
    ] as const;
    for (const [코드, 이름] of 확인된) {
      expect(시군구이름(코드), `${코드} 이름이 다르다`).toBe(이름);
    }
  });

  it('서울 25개 구가 모두 있다', () => {
    expect(시군구목록.filter(s => s.시도 === '서울특별시')).toHaveLength(25);
  });
});

describe('시군구 찾기', () => {
  it('전체 이름으로 찾는다', () => {
    expect(시군구찾기('서울 송파구').map(s => s.코드)).toEqual(['11710']);
  });

  it('공백을 무시한다', () => {
    expect(시군구찾기('서울송파구')[0]!.코드).toBe('11710');
    expect(시군구찾기('  서울 송파구  ')[0]!.코드).toBe('11710');
  });

  it('시도를 생략해도 찾는다', () => {
    expect(시군구찾기('송파구').map(s => s.코드)).toEqual(['11710']);
  });

  it('5자리 코드를 넣으면 그 지역을 돌려준다', () => {
    expect(시군구찾기('11710').map(s => s.코드)).toEqual(['11710']);
  });

  it('표에 없는 코드는 빈 결과', () => {
    expect(시군구찾기('99999')).toEqual([]);
  });

  it('여러 시도에 같은 이름이 있으면 여러 건을 돌려준다 — 임의로 고르지 않는다', () => {
    const 중구들 = 시군구찾기('중구');
    expect(중구들.length).toBeGreaterThan(1);
    expect(new Set(중구들.map(s => s.시도)).size).toBeGreaterThan(1);
  });

  it('부분 일치로도 찾는다', () => {
    const r = 시군구찾기('분당');
    expect(r).toHaveLength(1);
    expect(r[0]!.코드).toBe('41135');
  });

  it('빈 질의는 빈 결과', () => {
    expect(시군구찾기('')).toEqual([]);
    expect(시군구찾기('   ')).toEqual([]);
  });

  it('서울과 서울특별시는 같은 시도로 복원된다', () => {
    expect(지역해석('서울')).toEqual({ 종류: '시도', 시도: '서울특별시' });
    expect(지역해석('서울특별시')).toEqual({ 종류: '시도', 시도: '서울특별시' });
    expect(지역해석('서울 용산구')).toMatchObject({ 종류: '시군구', 항목: { 코드: '11170' } });
    expect(지역해석('서울특별시 용산구')).toMatchObject({ 종류: '시군구', 항목: { 코드: '11170' } });
  });

  it('중구는 여러 곳으로 돌려주고 하나를 고르지 않는다', () => {
    const 해석 = 지역해석('중구');
    expect(해석.종류).toBe('여러곳');
    if (해석.종류 !== '여러곳') return;
    expect(해석.항목들.length).toBeGreaterThan(1);
    expect(new Set(해석.항목들.map(s => s.시도)).size).toBeGreaterThan(1);
  });

  it('없는 이름은 빈 결과', () => {
    expect(시군구찾기('없는구없는동')).toEqual([]);
  });

  it('정식 시도명과 약칭은 같은 시군구다', () => {
    expect(시군구찾기('서울 용산구').map(s => s.코드)).toEqual(['11170']);
    expect(시군구찾기('서울특별시 용산구').map(s => s.코드)).toEqual(['11170']);
    expect(시군구찾기('서울특별시용산구').map(s => s.코드)).toEqual(['11170']);
    expect(시군구찾기('  서울시 용산구  ').map(s => s.코드)).toEqual(['11170']);
  });

  it('시도만 적으면 시군구를 임의로 고르지 않는다', () => {
    expect(시군구찾기('서울')).toEqual([]);
    expect(시군구찾기('서울특별시')).toEqual([]);
    expect(시군구찾기('서울시')).toEqual([]);
  });

  it('경기 광주시는 광주광역시와 섞지 않는다', () => {
    expect(시군구찾기('광주시').map(s => s.코드)).toEqual(['41610']);
    expect(시군구찾기('광주 동구').map(s => s.코드)).toEqual(['29110']);
  });

  it('표기용 이름은 시도 약칭을 쓴다', () => {
    const 송파 = 시군구목록.find(s => s.코드 === '11710')!;
    expect(전체이름(송파)).toBe('서울 송파구');
  });

  it('표에 없는 코드는 코드를 그대로 보여준다', () => {
    expect(시군구이름('99999')).toBe('99999');
  });
});

describe('분양가 provider 구조', () => {
  it('지금 등록된 provider 는 manual 하나다', () => {
    expect(presaleProviderNames()).toEqual(['manual']);
  });

  it('환경변수가 없으면 manual', () => {
    expect(selectPresaleProvider({}).name).toBe('manual');
  });

  it('모르는 이름이면 manual 로 떨어진다 — 오타로 화면이 죽지 않게', () => {
    expect(selectPresaleProvider({ [PRESALE_ENV]: 'nope' }).name).toBe('manual');
    expect(selectPresaleProvider({ [PRESALE_ENV]: '  ' }).name).toBe('manual');
  });

  it('manual 은 자동 조회가 아니고 항목을 만들지 않는다', async () => {
    expect(manualProvider.자동).toBe(false);
    const r = await manualProvider.search({ 지역코드: '11710' });
    expect(r.항목).toEqual([]);
    expect(r.provider).toBe('manual');
    expect(r.안내).toContain('청약홈');
    expect(r.조회시각).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('거래 0건일 때 안내할 공식 링크가 있다', () => {
    expect(공식링크.실거래가공개시스템.url).toContain('rt.molit.go.kr');
    expect(공식링크.청약홈.url).toContain('applyhome.co.kr');
    for (const l of Object.values(공식링크)) {
      expect(l.url.startsWith('https://')).toBe(true);
      expect(l.이름.length).toBeGreaterThan(0);
      expect(l.설명.length).toBeGreaterThan(0);
    }
  });
});
