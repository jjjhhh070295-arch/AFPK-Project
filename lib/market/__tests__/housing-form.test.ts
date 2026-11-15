/**
 * 실거래 조회 폼 — 지역 복원, 직접 입력, 후보 교체, 목표 전환.
 *
 * 화면은 이 함수의 결과만 API 에 보낸다. 자동완성 후보가 없어도
 * 시군구와 입력한 단지명이 있으면 조회 쿼리를 만든다.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { 단계일치 } from '../housing-fallback';
import type { 실거래 } from '../housing';
import {
  단지글바꾸기,
  시군구선택,
  실거래조회가능,
  실거래조회쿼리,
  자동완성쿼리,
  시도만선택,
  빈주택조회폼,
  폼복원,
  후보고르기,
} from '../housing-form';

function 쿼리(폼: Parameters<typeof 실거래조회쿼리>[0], 개월 = 12) {
  return new URLSearchParams(실거래조회쿼리(폼, 개월, false));
}

function 거래(patch: Partial<실거래>): 실거래 {
  return {
    단지: '한남더힐',
    법정동: '한남동',
    지번: '410',
    전용면적: 84.93,
    층: 10,
    건축연도: 2011,
    거래금액: 1,
    거래일: '2026-10-01',
    거래유형: '중개거래',
    해제됨: false,
    해제일: '',
    ...patch,
  };
}

describe('저장된 지역 복원', () => {
  it('서울특별시만 있으면 서울을 고른 상태이고 시군구는 비어 있다', () => {
    const 폼 = 폼복원({ 지역: '서울특별시', 단지: '한남더힐', 전용면적: null });
    expect(폼.시도).toBe('서울특별시');
    expect(폼.시군구코드).toBe('');
    expect(폼.단지).toBe('한남더힐');
    expect(실거래조회가능(폼)).toBe(false);
  });

  it('서울 용산구와 서울특별시 용산구는 같은 시군구로 복원된다', () => {
    const 약칭 = 폼복원({ 지역: '서울 용산구', 단지: '한남더힐' });
    const 정식 = 폼복원({ 지역: '서울특별시 용산구', 단지: '한남더힐' });
    expect(약칭.시군구코드).toBe('11170');
    expect(정식.시군구코드).toBe(약칭.시군구코드);
    expect(정식.시도).toBe('서울특별시');
  });

  it('중구는 시군구를 확정하지 않는다', () => {
    const 폼 = 폼복원({ 지역: '중구', 단지: '남산타운' });
    expect(폼.시군구코드).toBe('');
    expect(폼.모호한지역.length).toBeGreaterThan(1);
    expect(실거래조회가능(폼)).toBe(false);
  });
});

describe('단지명과 조회 쿼리', () => {
  const 용산 = 시군구선택(시도만선택(빈주택조회폼(), '서울특별시'), '11170');

  it('직접 입력한 최신 이름이 요청에 들어간다', () => {
    const 폼 = 단지글바꾸기(용산, '한남더힐');
    expect(쿼리(폼).get('aptNm')).toBe('한남더힐');
    expect(쿼리(폼).get('lawdCd')).toBe('11170');
    expect(쿼리(폼).get('months')).toBe('12');
  });

  it('후보를 고르지 않아도 시군구만 있으면 조회할 수 있다', () => {
    const 폼 = 단지글바꾸기(용산, '없는단지이름');
    expect(실거래조회가능(폼)).toBe(true);
    expect(쿼리(폼).get('aptNm')).toBe('없는단지이름');
  });

  it('후보 A 를 고른 뒤 B 를 입력하면 A 의 주소·면적이 남지 않는다', () => {
    const A = 후보고르기(단지글바꾸기(용산, '한남더힐'), {
      단지: '한남더힐', 주소: '한남동 410', 법정동: '한남동', 지번: '410', 면적: 201.14,
    });
    const B = 단지글바꾸기(A, '나인원한남');
    expect(B.단지).toBe('나인원한남');
    expect(B.주소).toBe('');
    expect(B.법정동).toBe('');
    expect(B.지번).toBe('');
    expect(B.전용면적).toBeNull();
    expect(쿼리(B).get('aptNm')).toBe('나인원한남');
    expect(쿼리(B).get('법정동')).toBeNull();
    expect(쿼리(B).get('areaMin')).toBeNull();
  });

  it('빈 검색어는 이전 단지명으로 돌아가지 않는다', () => {
    const A = 후보고르기(단지글바꾸기(용산, '한남더힐'), {
      단지: '한남더힐', 주소: '한남동 410', 법정동: '한남동', 지번: '410', 면적: 84,
    });
    const 빈값 = 단지글바꾸기(A, '');
    expect(빈값.단지).toBe('');
    expect(쿼리(빈값).has('aptNm')).toBe(false);
  });

  it('지역을 바꾸면 검색어는 남기고 선택·주소·면적은 비운다', () => {
    const A = 후보고르기(단지글바꾸기(용산, '한남더힐'), {
      단지: '한남더힐', 주소: '한남동 410', 법정동: '한남동', 지번: '410', 면적: 84,
    });
    const 강남 = 시군구선택(A, '11680');
    expect(강남.단지).toBe('한남더힐');
    expect(강남.시군구코드).toBe('11680');
    expect(강남.주소).toBe('');
    expect(강남.전용면적).toBeNull();
    expect(쿼리(강남).get('법정동')).toBeNull();
  });

  it('같은 이름의 다른 주소는 다른 요청이다', () => {
    const 하나 = 후보고르기(용산, { 단지: '한남더힐', 주소: '한남동 410', 법정동: '한남동', 지번: '410', 면적: null });
    const 둘 = 후보고르기(용산, { 단지: '한남더힐', 주소: '한남동 726', 법정동: '한남동', 지번: '726', 면적: null });
    expect(쿼리(하나).get('aptNm')).toBe('한남더힐');
    expect(쿼리(하나).get('지번')).toBe('410');
    expect(쿼리(둘).get('지번')).toBe('726');
    expect(실거래조회쿼리(하나, 12, false)).not.toBe(실거래조회쿼리(둘, 12, false));
  });

  it('자동완성과 본 조회가 같은 기간을 쓴다', () => {
    const 폼 = 단지글바꾸기(용산, '한남더힐');
    expect(new URLSearchParams(자동완성쿼리(폼, 24)).get('months')).toBe('24');
    expect(쿼리(폼, 24).get('months')).toBe('24');
  });

  it('다른 목표의 폼은 이전 단지를 가져오지 않는다', () => {
    const 이전 = 폼복원({ 지역: '서울 용산구', 단지: '한남더힐', 전용면적: 84, 법정동: '한남동', 지번: '410' });
    const 다음 = 폼복원({ 지역: '서울 송파구', 단지: '잠실엘스', 전용면적: null });
    expect(다음.단지).toBe('잠실엘스');
    expect(다음.단지).not.toBe(이전.단지);
    expect(다음.시군구코드).toBe('11710');
    expect(다음.법정동).toBe('');
  });
});

describe('고른 단지를 최종 판정에 유지', () => {
  it('같은 이름이어도 다른 지번은 T1 에서 빠진다', () => {
    const 조건 = {
      지역코드: '11170',
      개월수: 12,
      종료월: '202611',
      단지: '한남더힐',
      법정동: '한남동',
      지번: '410',
    };
    expect(단계일치(거래({ 지번: '410' }), 조건, 'T1', null, null)).toBe(true);
    expect(단계일치(거래({ 지번: '726' }), 조건, 'T1', null, null)).toBe(false);
  });
});

describe('설정이 없으면 데모 가격을 만들지 않는다', () => {
  it('주택 조회 라우트는 고정 표본으로 응답하지 않는다', () => {
    const 소스 = readFileSync(resolve(__dirname, '../../../app/api/market/housing/route.ts'), 'utf8');
    expect(소스).not.toContain('fixtureXml');
    expect(소스).toContain("'설정'");
  });

  it('단지 검색 라우트도 고정 표본으로 응답하지 않는다', () => {
    const 소스 = readFileSync(resolve(__dirname, '../../../app/api/market/apartments/route.ts'), 'utf8');
    expect(소스).not.toContain('fixtureXml');
    expect(소스).toContain('상한.개월수');
  });
});
