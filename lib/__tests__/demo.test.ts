/**
 * 공개 예시 경로(`/demo`) 규약.
 *
 * 화면 렌더는 브라우저가 필요해 여기서 다루지 않는다. 대신 경로·초기값·단계 파라미터가
 * 어긋나지 않는지를 고정한다.
 */

import { describe, expect, it } from 'vitest';

import { DEMO_BADGE, DEMO_CLIENT_ID, DEMO_NOTE, DEMO_PATH } from '../demo';
import { EXAMPLE_CLIENT_ID } from '../client-migrate';
import { defaultSettings, sampleClient } from '../plan';
import { selectedGoals } from '../goals';
import { stepFromParam } from '../steps';
import { steps } from '../../components/screens/previewData';

describe('공개 예시 경로', () => {
  it('`/clients/*` 밖에 있다 — 로그인 게이트(app/clients/layout.tsx)를 타지 않는다', () => {
    expect(DEMO_PATH).toBe('/demo');
    expect(DEMO_PATH.startsWith('/clients')).toBe(false);
  });

  it('예시 고객 코드는 저장소 마이그레이션과 같은 값을 쓴다', () => {
    expect(DEMO_CLIENT_ID).toBe('LP-2026-0004');
    expect(DEMO_CLIENT_ID).toBe(EXAMPLE_CLIENT_ID);
  });

  it('상단 표시에 「예시 고객」과 「읽기 전용」이 함께 들어간다', () => {
    expect(DEMO_BADGE).toContain('예시 고객');
    expect(DEMO_BADGE).toContain('읽기 전용');
  });

  it('저장하지 않는다는 사실을 안내 문구로 알린다', () => {
    expect(DEMO_NOTE).toContain('저장되지 않습니다');
    expect(DEMO_NOTE).toContain('새로고침');
  });
});

describe('예시 고객 초기값 — 새로고침하면 돌아오는 값', () => {
  it('sampleClient() 는 호출마다 같은 입력값·설정을 만든다', () => {
    const a = sampleClient();
    const b = sampleClient();
    expect(a.id).toBe(DEMO_CLIENT_ID);
    expect(a.input).toEqual(b.input);
    expect(a.settings).toEqual(defaultSettings());
    expect(a.settings).toEqual(b.settings);
  });

  it('입력값을 바꿔도 다음 sampleClient() 는 영향을 받지 않는다 (공유 참조 없음)', () => {
    const 변경 = sampleClient();
    변경.input.희망매매가 = 1;
    변경.settings.selected = '월세';
    const 새로 = sampleClient();
    expect(새로.input.희망매매가).toBe(1_400_000_000);
    expect(새로.settings.selected).toBe('반전세');
  });

  it('재무목표가 선택된 상태로 들어 있어 2·6단계에 표시된다', () => {
    expect(selectedGoals(sampleClient().goals).length).toBeGreaterThan(0);
  });

  it('체크리스트는 비어 있다 — 저장된 상태가 섞이지 않는다', () => {
    expect(sampleClient().checklist).toEqual({});
    expect(sampleClient().informationChecks).toEqual({});
  });
});

describe('단계 파라미터 — `?step=`', () => {
  it('옛 6화면 + 3차에서 더한 자산배분 화면이 모두 유효한 값이다', () => {
    // 3차에서 「자산배분」이 실행·점검과 내 리포트 사이에 들어갔다. `?step=` 번호는
    // 옛 순서를 지키므로 자산배분은 뒤 번호(6)다 — lib/steps.ts 의 레거시순서 참고.
    expect(steps).toHaveLength(7);
    for (let i = 0; i < steps.length; i += 1) {
      expect(stepFromParam(String(i))).toBeGreaterThanOrEqual(0);
      expect(stepFromParam(String(i))).toBeLessThan(steps.length);
    }
    expect(steps[stepFromParam('5')]!.키).toBe('report');
    expect(steps[stepFromParam('6')]!.키).toBe('allocation');
  });

  it('없거나 범위를 벗어나면 첫 화면', () => {
    expect(stepFromParam(null)).toBe(0);
    expect(stepFromParam('')).toBe(0);
    expect(stepFromParam('7')).toBe(0);
    expect(stepFromParam('-1')).toBe(0);
    expect(stepFromParam('1.5')).toBe(0);
    expect(stepFromParam('두번째')).toBe(0);
  });

  it('`?step=1` 은 전과 같이 2단계(재무정보) 화면이다 — ClientEditor 가 쓰는 규약', () => {
    expect(stepFromParam('1')).toBe(1);
    expect(steps[stepFromParam('1')]!.단계).toBe(2);
  });
});
