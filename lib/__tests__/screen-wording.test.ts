/**
 * 화면에 **개발자용 문구가 보이지 않는다** — 재발 방지.
 *
 * 내장 브라우저 점검(2026-11-14)에서 실거래가 조회 안내에 ``docs/VERIFICATION.md`` ·
 * 「공동주택 단지 목록 API」 · 「인증키」가 그대로 보였다. 상담 화면에는 계산 결과
 * 해시가, 실행 화면에는 `localStorage` 가 적혀 있었다.
 *
 * 검사 대상은 `/demo` 7개 화면과 고객 수정 화면을 이루는 파일 전부(import 를 따라
 * 모은다)의 **문자열·JSX 글자**다. 주석은 제외한다 — 개발 정보는 주석·docs 로
 * 옮기는 것이 이 규칙이다.
 *
 * 테스트 환경에 DOM 이 없어 실제 렌더 대신 소스에서 글을 뽑는다. 자세한 이유는
 * `helpers/screen-text.ts` 머리말에 적었다.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { 루트, 모듈모으기, 주석뗀소스, 화면글뽑기, type 화면글 } from './helpers/screen-text';

/** `/demo` 7개 화면 + 고객 수정 화면의 진입 파일 */
const 진입 = [
  'components/portal/DemoWorkspace.tsx', // /demo → PersonaPreview → 7개 화면 전부
  'components/preview/PersonaPreview.tsx',
  'components/screens/Information.tsx',
  'components/screens/Dashboard.tsx',
  'components/screens/Compare.tsx',
  'components/screens/IncomeAdjust.tsx',
  'components/screens/Execution.tsx',
  'components/screens/Allocation.tsx',
  'components/screens/Report.tsx',
  'components/screens/Chat.tsx',
  'components/portal/ClientEditor.tsx', // 고객 수정 화면
  'components/portal/HouseholdForm.tsx',
  'components/portal/HousingLookup.tsx',
  'components/portal/VehicleLookup.tsx',
  'components/portal/GoalPicker.tsx',
];

const 파일들 = 모듈모으기(진입);
const 글들 = 화면글뽑기(파일들);

/**
 * 검사 규칙 — 이름, 찾을 패턴, 허용 예외.
 * 예외는 **고객이 읽는 말**일 때만 둔다(예: 「4.4㎡」는 섹션 번호가 아니다).
 */
const 규칙: { 이름: string; 패턴: RegExp; 허용?: RegExp }[] = [
  { 이름: '파일 경로(docs/ · lib/ · app/ · components/)', 패턴: /\b(docs|lib|app|components|scripts|supabase)\//i },
  { 이름: '소스 파일 확장자(.md · .ts · .tsx · .mjs)', 패턴: /\.(md|tsx?|mjs|json)\b/i },
  { 이름: '백틱', 패턴: /`/ },
  { 이름: '인증키', 패턴: /인증\s?키/ },
  { 이름: 'API 키', 패턴: /API\s?키/i },
  { 이름: '환경변수', 패턴: /환경\s?변수/ },
  { 이름: '엔드포인트', 패턴: /엔드\s?포인트/ },
  { 이름: '섹션 번호(§ · 19.9절)', 패턴: /§|\d+\.\d+\s*(절|항)\b/ },
  { 이름: '브라우저 저장소 이름', 패턴: /localStorage|sessionStorage|IndexedDB/i },
  { 이름: '환경변수 이름(대문자_스네이크)', 패턴: /\b[A-Z][A-Z0-9]{2,}_[A-Z0-9_]{2,}\b/ },
  {
    이름: '함수 호출 꼴',
    패턴: /[A-Za-z_$][A-Za-z0-9_$]*\(\)/,
  },
  {
    이름: 'camelCase 식별자',
    패턴: /\b[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*\b/,
    // 고객에게도 그 이름으로 보이는 제품·단위 표기만 허용한다
    허용: /^(?:iPhone|iPad|macOS|eGPU)$/,
  },
  { 이름: '점 찍은 속성 접근(plan.xxx)', 패턴: /\b[a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9]{2,}\b/ },
];

function 걸린것(패턴: RegExp, 허용?: RegExp): 화면글[] {
  return 글들.filter(({ 글 }) => {
    const m = 글.match(패턴);
    if (!m) return false;
    if (허용 && 허용.test(m[0])) return false;
    return true;
  });
}

function 보고(걸림: 화면글[]): string {
  return 걸림.map(({ 파일, 글 }) => `  ${파일}: ${글.trim().slice(0, 120)}`).join('\n');
}

describe('화면 문구 — 개발자용 표현이 보이지 않는다', () => {
  it('검사할 화면 파일을 모았다', () => {
    // 진입 15개에서 import 를 따라가면 화면·계산 모듈 수십 개가 모인다
    expect(파일들.length).toBeGreaterThan(30);
    expect(글들.length).toBeGreaterThan(300);
    expect(파일들.some(p => p.includes('PersonaPreview'))).toBe(true);
    expect(파일들.some(p => p.includes('HousingLookup'))).toBe(true);
  });

  for (const r of 규칙) {
    it(`${r.이름} 가 화면 글에 없다`, () => {
      const 걸림 = 걸린것(r.패턴, r.허용);
      expect(걸림.length, `\n${r.이름} 패턴이 걸렸다:\n${보고(걸림)}\n`).toBe(0);
    });
  }
});

describe('룰 자기 점검 — 나쁜 문구를 정말 잡는가', () => {
  const 걸린규칙 = (글: string) =>
    규칙
      .filter(r => {
        const m = 글.match(r.패턴);
        return m !== null && !(r.허용?.test(m[0]) ?? false);
      })
      .map(r => r.이름);

  it('개발자용 예시는 모두 규칙 하나에는 걸린다', () => {
    const 나쁜예 = [
      '인증키를 등록해 주세요',
      'API 키가 없습니다',
      '배포 환경변수를 확인해 주세요',
      '엔드포인트 상태를 확인하세요',
      'docs/VERIFICATION.md 참고',
      '자세한 내용은 `계산 결과` 에 있어요',
      'localStorage 를 씁니다',
      'MOLIT_REAL_ESTATE_API_KEY 를 등록하세요',
      '조회하기 전에 calculatePlan() 을 부릅니다',
      '검사 기준은 §4 에 있습니다',
      '값은 plan.inputVersion 입니다',
    ];
    for (const 글 of 나쁜예) expect(걸린규칙(글), 글).not.toEqual([]);
  });

  it('멀쩡한 고객용 문구는 걸리지 않는다', () => {
    const 괜찮은예 = [
      '먼저 지역(시·군·구)을 선택하면 단지명을 검색할 수 있어요.',
      '매달 79.8만 원을 저축할 수 있습니다.',
      '전용면적 84.93㎡ 기준 ±3% (82.38~87.48㎡)',
      '2026년 생활비는 물가 2.0% 가정을 씁니다.',
      '금액을 직접 입력하면 설계를 이어갈 수 있습니다. 조회 설정은 관리자에게 문의해 주세요.',
      '체크 상태는 이 브라우저에 저장됩니다.',
    ];
    for (const 글 of 괜찮은예) expect(걸린규칙(글), 글).toEqual([]);
  });
});

describe('실거래가 조회 — 지역 미선택 안내', () => {
  const 소스 = 주석뗀소스(readFileSync(resolve(루트, 'components/portal/HousingLookup.tsx'), 'utf8'));

  it('시도만 정해지면 시군구를 고르라고 안내한다', () => {
    expect(소스).toContain('시·군·구를 선택해 주세요.');
  });

  it('안내 문구는 보조 문구 스타일로 보여 준다', () => {
    const 줄 = 소스.split('\n').find(l => l.includes('sourceNote}>{안내}'));
    expect(줄).toBeDefined();
    expect(줄).not.toContain('g.muted');
  });

  it('단지명 입력은 지역 선택 전에도 막지 않는다', () => {
    expect(소스).not.toContain('먼저 지역을 골라 주세요');
    expect(소스).toContain('단지명은 미리 입력할 수 있습니다.');
  });

  it('예전 개발자용 안내가 남아 있지 않다', () => {
    expect(소스).not.toContain('활용신청');
    expect(소스).not.toContain('VERIFICATION');
    expect(소스).not.toContain('코드 5자리');
  });
});

describe('상단 장식 제목', () => {
  const 소스 = 주석뗀소스(readFileSync(resolve(루트, 'components/preview/PersonaPreview.tsx'), 'utf8'));

  it('사용자 영역에 단계 제목을 반복해서 그리지 않는다', () => {
    expect(소스).not.toContain('{meta.제목}');
    expect(소스).not.toContain('고객과의 관계 정립');
  });

  it('화면 제목은 메뉴 이름을 쓴다', () => {
    expect(소스).toContain('<h1>{meta.이름}</h1>');
  });
});
