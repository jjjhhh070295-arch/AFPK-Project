/**
 * 화면·FAQ·AI·리포트가 **같은 실행가능성 판정**을 읽는지 (지시서 9절 마지막 문단).
 *
 * 화면이 자기 기준으로 다시 판정하면 같은 고객이 화면마다 다른 답을 받는다.
 * 그래서 ① 각 화면이 `plan.feasibility` 를 읽고 ② 불가 판정에서 확정 버튼이 막히고
 * ③ 옛 「조달 시나리오 판정」 문구가 화면에 남아 있지 않은 것을 소스에서 고정한다.
 *
 * DOM 렌더러가 없는 테스트 환경이라 소스를 검사한다 — `screen-wording.test.ts` 와
 * 같은 방식이고, 그 이유는 `helpers/screen-text.ts` 머리말에 적어 두었다.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { 루트, 주석뗀소스 } from './helpers/screen-text';
import { 판정라벨 } from '../household/feasibility';

const 읽기 = (rel: string) => 주석뗀소스(readFileSync(resolve(루트, rel), 'utf8'));

describe('화면이 공통 판정을 읽는다', () => {
  const 화면들: [string, string][] = [
    ['주거 비교', 'components/screens/Compare.tsx'],
    ['실행·점검', 'components/screens/Execution.tsx'],
    ['자산배분', 'components/screens/Allocation.tsx'],
    ['리포트', 'components/screens/Report.tsx'],
  ];

  for (const [이름, 경로] of 화면들) {
    it(`${이름} 화면이 plan.feasibility 를 읽는다`, () => {
      const 소스 = 읽기(경로);
      expect(소스).toContain('plan.feasibility');
      expect(소스).toContain('판정라벨');
    });
  }

  it('주거 비교에서 불가 판정은 확정 버튼이 막힌다', () => {
    const 소스 = 읽기('components/screens/Compare.tsx');
    expect(소스).toContain('!v.실행가능');
    expect(소스).toContain('확정 불가');
    // 매수안도 이 화면에서 확정하지 않는다
    expect(소스).toContain('비교 전용 — 확정 불가');
  });

  it('주거 비교가 「현재 선택안 재검토 필요」를 보여 준다', () => {
    const 소스 = 읽기('components/screens/Compare.tsx');
    expect(소스).toContain('현재 선택안 재검토 필요');
    expect(소스).toContain('plan.feasibility.재검토필요');
  });

  it('조달만 보던 옛 판정 문구는 화면에서 사라졌다', () => {
    const 소스 = 읽기('components/screens/Compare.tsx');
    expect(소스).not.toContain('조달 시나리오 판정');
    // 「가능 — 부채 없음」처럼 조달만 보던 라벨을 화면에 직접 쓰지 않는다
    expect(소스).not.toContain('h.판정');
  });

  it('9절이 요구한 항목이 카드에 모두 있다', () => {
    const 소스 = 읽기('components/screens/Compare.tsx');
    for (const 항목 of [
      '초기 필요자금',
      '확보 가능자금',
      '초기자금 부족액',
      '추정 대출액',
      '생활·양육비 반영 후 잔액',
      '목표 적립 반영 후 월 잔액',
      '노후 부족 월 적립액',
      '주요 적자 시점',
      '만기에 돌려줘야 하는 대출 원금',
      // 판정 이유와 같은 값을 쓰는 줄
      '10년 중 최저 누적 여유',
      '10년 끝 누적 여유',
    ]) {
      expect(소스, 항목).toContain(항목);
    }
  });

  it('네 가지 판정 라벨이 지시서 문구와 같다', () => {
    expect(판정라벨.자금부족).toBe('자금 부족');
    expect(판정라벨.예산초과).toBe('생활·목표 예산 초과');
    expect(판정라벨.대출확인필요).toBe('대출 조건 확인 필요');
    expect(판정라벨.유지가능).toBe('입력한 조건에서 유지 가능');
  });

  it('매수 카드는 돌려받는 보증금을 금액으로 적지 않는다', () => {
    const 소스 = 읽기('components/screens/Compare.tsx');
    expect(소스).toContain('해당 없음 (매수)');
    // 매수 총필요액을 보증금처럼 쓰던 자리를 되돌리지 않는다
    expect(소스).not.toContain('h.key === "월세" ? formatKRW(h.필요액) : formatKRW(h.필요액)');
  });

  it('8절 — 추정 임대료를 공식 시세처럼 쓰지 않는다는 설명이 화면에 있다', () => {
    const 소스 = 읽기('components/screens/Compare.tsx');
    expect(소스).toContain('가정 기반 추정치');
    expect(소스).toContain('실제 전세 실거래가가 아니고');
    const 수정화면 = 읽기('components/portal/HouseholdForm.tsx');
    expect(수정화면).toContain('전세보증금 (확인한 조건)');
    expect(수정화면).toContain('월세 (확인한 조건)');
  });
});
