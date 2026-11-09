import { describe, expect, it } from 'vitest';

import {
  기본배분설정,
  배분보기만들기,
  적용만들기,
  type 배분보기,
} from '../allocation/allocation';
import { 노후연결만들기, 리포트배분만들기, 실행항목만들기 } from '../allocation/link';
import { 자산가정 } from '../allocation/portfolio';
import { defaultInput } from '../data/persona';
import { sampleClient } from '../plan';
import { calculatePlan, defaultSettings } from '../plan';

const 오늘 = new Date('2026-11-09T00:00:00Z');
const 고객 = sampleClient();
/**
 * 기본 추천 상태와, 항목 금액을 직접 조정한 상태를 나눠 쓴다.
 * (내 집 마련 목표의 시점이 미확정이라 추천 상태에서도 일반 투자금이 남는다.)
 */
const 보기 = (): 배분보기 =>
  배분보기만들기(defaultInput, '반전세', 고객.goals, 기본배분설정(), 오늘);

const 일반투자있는보기 = (): 배분보기 =>
  배분보기만들기(
    defaultInput, '반전세', 고객.goals,
    { ...기본배분설정(), 월금액: { 비상자금: 200_000, 연금: 300_000, 주택: 300_000, 일반투자: 600_000 } },
    오늘,
  );

describe('노후연결만들기', () => {
  it('일반 투자금 기준 가중 기대수익률을 낸다 — 안전은 예금성, 투자는 포트폴리오', () => {
    const v = 일반투자있는보기();
    const 연결 = 노후연결만들기(v, 0.03);
    const 기대 =
      (v.안전금액 / v.금액.일반투자) * 자산가정.예금성.기대수익률 +
      (v.투자금액 / v.금액.일반투자) * v.포트폴리오.지표.기대수익률;
    expect(연결.기대수익률).toBe(Math.round(기대 * 10) / 10);
    expect(연결.현재가정).toBe(3);
    expect(연결.차이).toBe(Math.round((연결.기대수익률 - 3) * 10) / 10);
    expect(연결.해당).toBe(true);
  });

  it('연금 적립을 노후 자산에 새로 더하지 않는다고 분명히 적는다', () => {
    const 글 = 노후연결만들기(일반투자있는보기(), 0.03).주의.join(' ');
    expect(글).toContain('새 돈을 더하지 않습니다');
    expect(글).toContain('이미 월 잉여금 안에');
  });

  it('명목 기준임을 밝힌다', () => {
    expect(노후연결만들기(일반투자있는보기(), 0.03).주의.join(' ')).toContain('명목');
  });

  it('일반 투자금이 0 이면 비교하지 않는다', () => {
    const v = 배분보기만들기(
      defaultInput, '반전세', 고객.goals,
      { ...기본배분설정(), 월금액: { 일반투자: 0 } }, 오늘,
    );
    expect(v.금액.일반투자).toBe(0);
    const 연결 = 노후연결만들기(v, 0.03);
    expect(연결.해당).toBe(false);
    expect(연결.주의[0]).toContain('0원');
  });
});

describe('실행항목만들기', () => {
  it('적용하기 전에는 실행 항목이 없다', () => {
    expect(실행항목만들기(null)).toEqual([]);
  });

  it('적용한 금액만 실행 항목이 된다 — 0원 항목은 넣지 않는다', () => {
    const v = 보기();
    const 적용 = 적용만들기(v, 오늘);
    const 항목 = 실행항목만들기(적용);
    expect(항목.length).toBeGreaterThan(0);
    항목.forEach((it) => {
      expect(it.월금액).toBeGreaterThan(0);
      expect(it.id.startsWith('AL-')).toBe(true);
      expect(it.설명.length).toBeGreaterThan(0);
    });
    const 금액합 = 항목.reduce((s, it) => s + it.월금액, 0);
    const 적용합 = Object.values(적용.월금액).reduce((s, v2) => s + v2, 0);
    expect(금액합).toBe(적용합);
  });

  it('비상자금 항목은 투자하지 말라고 적는다', () => {
    const 적용 = 적용만들기(
      배분보기만들기(defaultInput, '반전세', 고객.goals, { ...기본배분설정(), 월금액: { 비상자금: 100_000 } }, 오늘),
      오늘,
    );
    const 비상 = 실행항목만들기(적용).find((i) => i.id === 'AL-비상자금');
    expect(비상?.설명).toContain('투자하지 않습니다');
  });
});

describe('리포트배분만들기', () => {
  it('적용 전에는 적용됨이 false 이고 추천안을 보여준다', () => {
    const r = 리포트배분만들기(보기());
    expect(r.적용됨).toBe(false);
    expect(r.적용시각).toBeNull();
    r.항목.forEach((it) => expect(it.최종).toBe(it.추천));
  });

  it('적용하면 최종 조정안이 스냅샷 금액이다', () => {
    const v = 배분보기만들기(
      defaultInput, '반전세', 고객.goals,
      { ...기본배분설정(), 월금액: { 연금: 111_111 } }, 오늘,
    );
    const 적용된 = { ...v, 적용: 적용만들기(v, 오늘) };
    const r = 리포트배분만들기(적용된);
    expect(r.적용됨).toBe(true);
    expect(r.항목.find((it) => it.키 === '연금')!.최종).toBe(111_111);
    expect(r.항목.find((it) => it.키 === '연금')!.추천).not.toBe(111_111);
  });

  it('추천안·최종안·목표별 금액·일반 투자금 비중·포트폴리오·미충족·가정을 모두 담는다', () => {
    const r = 리포트배분만들기(일반투자있는보기());
    expect(r.항목.length).toBe(4);
    expect(r.일반투자.안전금액 + r.일반투자.투자금액).toBe(r.일반투자.금액);
    expect(r.포트폴리오.length).toBeGreaterThan(0);
    expect(r.지표.기대수익률).toBeGreaterThan(0);
    expect(Array.isArray(r.미충족)).toBe(true);
    expect(r.가정.join(' ')).toContain('가입 권유가 아닙니다');
    expect(r.가정.join(' ')).toContain('운용수익 0% 기준');
  });

  it('나이 기준을 적어 둔다 — 임의로 평균·남편 나이를 쓰지 않는다', () => {
    const 남편 = 리포트배분만들기(일반투자있는보기()).일반투자.나이기준;
    expect(남편).toContain('남편');
    const 아내보기 = 배분보기만들기(
      defaultInput, '반전세', 고객.goals,
      { ...기본배분설정(), 나이기준: '아내', 월금액: { 일반투자: 600_000, 주택: 0, 연금: 300_000, 비상자금: 200_000 } },
      오늘,
    );
    expect(리포트배분만들기(아내보기).일반투자.나이기준).toContain('아내');
  });

  it('원금보장 여부를 자산군마다 적는다', () => {
    리포트배분만들기(일반투자있는보기()).포트폴리오.forEach((x) => {
      expect(x.원금보장).toBe(x.자산군 === '예금성');
    });
  });
});

describe('기존 계산을 바꾸지 않는다 (A-5)', () => {
  it('배분 설정과 적용 스냅샷은 calculatePlan 결과에 영향을 주지 않는다', () => {
    const 기본 = calculatePlan(defaultInput, defaultSettings());
    const v = 일반투자있는보기();
    const 적용 = 적용만들기(v, 오늘);
    void 적용; // 스냅샷을 만들어도 설계 설정은 그대로다
    const 다시 = calculatePlan(defaultInput, defaultSettings());
    expect(JSON.stringify(다시)).toBe(JSON.stringify(기본));
  });
});
