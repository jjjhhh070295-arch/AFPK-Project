/**
 * 수명 있는 캐시와 장애 대비 폴백 테스트.
 *
 * 시간을 인자로 넘길 수 있게 만들었으므로 타이머를 가짜로 바꾸지 않는다.
 */

import { describe, expect, it } from 'vitest';

import {
  TTL캐시,
  경과표기,
  유효한가,
  캐시수명,
  폴백메타만들기,
  폴백안내,
  폴백쓸수있나,
  type 폴백항목,
} from '../market-cache';

const 분 = 60_000;
const 시간 = 60 * 분;

describe('TTL 캐시 — 같은 월 응답 재사용', () => {
  it('수명 안에서는 꺼내 쓴다 (API 를 다시 부르지 않는다)', () => {
    const c = new TTL캐시<number>(10 * 분);
    c.set('11710:202609', 322, 0);
    expect(c.get('11710:202609', 0)).toBe(322);
    expect(c.get('11710:202609', 9 * 분)).toBe(322);
  });

  it('수명이 지나면 없는 것으로 본다', () => {
    const c = new TTL캐시<number>(10 * 분);
    c.set('k', 1, 0);
    expect(c.get('k', 11 * 분)).toBeUndefined();
  });

  it('만료된 항목은 꺼낼 때 버린다 — 메모리가 늘지 않게', () => {
    const c = new TTL캐시<number>(10 * 분);
    c.set('k', 1, 0);
    expect(c.size).toBe(1);
    c.get('k', 11 * 분);
    expect(c.size).toBe(0);
  });

  it('없는 키는 undefined', () => {
    expect(new TTL캐시<number>(1000).get('없음')).toBeUndefined();
  });

  it('다시 넣으면 수명이 새로 시작한다', () => {
    const c = new TTL캐시<number>(10 * 분);
    c.set('k', 1, 0);
    c.set('k', 2, 9 * 분);
    expect(c.get('k', 18 * 분)).toBe(2);
  });

  it('월 캐시 수명은 10분, 지수는 6시간, 폴백은 24시간', () => {
    expect(캐시수명.월).toBe(10 * 분);
    expect(캐시수명.지수).toBe(6 * 시간);
    expect(캐시수명.폴백).toBe(24 * 시간);
  });

  it('유효한가 는 경계에서 만료로 본다', () => {
    expect(유효한가(100, 99)).toBe(true);
    expect(유효한가(100, 100)).toBe(false);
    expect(유효한가(100, 101)).toBe(false);
  });
});

describe('경과 표기', () => {
  it('1분 미만은 방금', () => {
    expect(경과표기(0)).toBe('방금');
    expect(경과표기(20_000)).toBe('방금');
    expect(경과표기(-5_000)).toBe('방금');
  });

  it('분·시간·일 단위로 바꾼다', () => {
    expect(경과표기(5 * 분)).toBe('5분 전');
    expect(경과표기(59 * 분)).toBe('59분 전');
    expect(경과표기(3 * 시간)).toBe('3시간 전');
    expect(경과표기(23 * 시간)).toBe('23시간 전');
    expect(경과표기(48 * 시간)).toBe('2일 전');
  });
});

describe('폴백 — API 실패 시 마지막 성공 결과', () => {
  const 항목: 폴백항목<{ 값: number }> = { 본문: { 값: 1 }, 조회시각: 0 };

  it('수명 안이면 쓴다', () => {
    expect(폴백쓸수있나(항목, 3 * 시간)).toBe(true);
    expect(폴백쓸수있나(항목, 23 * 시간)).toBe(true);
  });

  it('하루가 지나면 쓰지 않는다 — 그때는 수동 입력으로 안내한다', () => {
    expect(폴백쓸수있나(항목, 25 * 시간)).toBe(false);
  });

  it('없으면 쓰지 않는다', () => {
    expect(폴백쓸수있나(undefined)).toBe(false);
  });

  it('메타에 조회 시각과 경과를 담는다', () => {
    const m = 폴백메타만들기(항목, 3 * 시간);
    expect(m.사용).toBe(true);
    expect(m.경과).toBe('3시간 전');
    expect(m.조회시각).toBe(new Date(0).toISOString());
  });

  it('안내 문구에 최신이 아니라는 사실을 담는다', () => {
    const 문구 = 폴백안내('3시간 전');
    expect(문구).toContain('3시간 전');
    expect(문구).toContain('조회에 실패');
    expect(문구).toContain('최신 자료가 아닐 수 있습니다');
  });

  it('메타 안내는 폴백안내 와 같은 문구다', () => {
    const m = 폴백메타만들기(항목, 2 * 시간);
    expect(m.안내).toBe(폴백안내(m.경과));
  });
});
