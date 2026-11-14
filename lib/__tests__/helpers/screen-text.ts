/**
 * 화면에 **보이는 글만** 뽑아내는 도우미 — 개발자용 문구 재발 방지 테스트용.
 *
 * 왜 소스에서 뽑나: 이 저장소의 테스트 환경은 `node` 이고 DOM·React 렌더러가 없다
 * (`vitest.config.ts`). 화면을 실제로 렌더하려면 jsdom·testing-library 를 새로
 * 받아야 해서, 대신 **화면을 이루는 파일들을 import 를 따라 모으고** 그 안의
 * JSX 글자와 문자열 리터럴을 뽑아 검사한다. 주석은 제외한다 — 개발 정보는 주석과
 * docs 로 옮기는 것이 이 규칙의 목적이기 때문이다.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/** 저장소 루트 — 이 파일은 <root>/lib/__tests__/helpers/ 에 있다. */
export const 루트 = resolve(__dirname, '..', '..', '..');

const 확장자 = ['.tsx', '.ts'];

function 파일인가(경로: string): boolean {
  try {
    return existsSync(경로) && statSync(경로).isFile();
  } catch {
    return false;
  }
}

function 파일찾기(경로: string): string | null {
  const 후보 = [경로, ...확장자.map(e => 경로 + e), ...확장자.map(e => `${경로}/index${e}`)];
  for (const p of 후보) if (파일인가(p)) return p;
  return null;
}

/**
 * 주석을 지운다. 문자열·템플릿 안의 `//`(URL 등)는 남긴다.
 *
 * 블록 주석을 먼저 지우고, 줄 주석은 **줄 단위**로 따옴표 상태를 다시 세며 지운다.
 * 줄마다 상태를 초기화하는 쪽이 정규식 리터럴(`/['"]/`)에 휘둘리지 않아 안전하다.
 */
export function 주석뗀소스(소스: string): string {
  const 블록없음 = 소스.replace(/\/\*[\s\S]*?\*\//g, '');
  return 블록없음
    .split('\n')
    .map(줄 => {
      let 따옴표: string | null = null;
      for (let i = 0; i < 줄.length; i += 1) {
        const c = 줄[i];
        if (따옴표) {
          if (c === '\\') i += 1;
          else if (c === 따옴표) 따옴표 = null;
          continue;
        }
        if (c === '"' || c === "'" || c === '`') {
          따옴표 = c;
          continue;
        }
        if (c === '/' && 줄[i + 1] === '/') return 줄.slice(0, i);
      }
      return 줄;
    })
    .join('\n');
}

/** `from '...'` · `import('...')` 의 상대·`@/` 경로를 따라 파일을 모은다. */
export function 모듈모으기(시작들: string[]): string[] {
  const 본것 = new Set<string>();
  const 큐 = 시작들.map(p => resolve(루트, p));
  while (큐.length) {
    const 경로 = 큐.pop();
    if (경로 === undefined) break;
    const 실제 = 파일찾기(경로);
    if (!실제 || 본것.has(실제)) continue;
    본것.add(실제);
    const 소스 = 주석뗀소스(readFileSync(실제, 'utf8'));
    for (const m of 소스.matchAll(/from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]/g)) {
      const 명 = m[1] ?? m[2];
      if (명 === undefined) continue;
      if (명.startsWith('@/')) 큐.push(resolve(루트, 명.slice(2)));
      else if (명.startsWith('.')) 큐.push(resolve(dirname(실제), 명));
    }
  }
  return [...본것].filter(p => 확장자.some(e => p.endsWith(e)));
}

export type 화면글 = { 파일: string; 글: string };

/**
 * 템플릿 리터럴의 `${…}` 를 「…」으로 바꾼다 — 끼워 넣는 **식**은 화면에 보이지
 * 않고 그 **값**이 보인다. 중괄호 짝을 세어 중첩도 처리한다.
 */
export function 끼움뗀글(글: string): string {
  let 결과 = '';
  let i = 0;
  while (i < 글.length) {
    if (글[i] === '$' && 글[i + 1] === '{') {
      let 깊이 = 1;
      i += 2;
      while (i < 글.length && 깊이 > 0) {
        if (글[i] === '{') 깊이 += 1;
        else if (글[i] === '}') 깊이 -= 1;
        i += 1;
      }
      결과 += '…';
      continue;
    }
    결과 += 글[i];
    i += 1;
  }
  return 결과;
}

/** 코드로 보이는 조각 — URL·경로·코드 토막은 「화면에 보이는 글」이 아니다. */
function 코드인가(글: string): boolean {
  const t = 글.trim();
  if (t === '') return true;
  if (/^(https?:|mailto:|\/|\.{1,2}\/|@\/)/.test(t)) return true; // URL·모듈 경로
  if (/;|=>|\)\s*\{|\bconst\b|\breturn\b|\bfunction\b/.test(t)) return true; // 코드 토막
  return false;
}

/**
 * 화면에 보일 수 있는 글 조각 — ① 문자열·템플릿 리터럴 ② JSX 사이의 글자.
 * 한글이 한 자라도 있는 조각만 본다 — 식별자·CSS 클래스·URL 은 검사 대상이 아니다.
 */
export function 화면글뽑기(파일들: string[]): 화면글[] {
  const 결과: 화면글[] = [];
  const 리터럴 = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  const JSX글 = />([^<>{}]*[가-힣][^<>{}]*)</g;
  for (const 경로 of 파일들) {
    // `throw new Error(…)` 와 `console.*(…)` 는 **개발자용**이고 화면에 뜨지 않는다.
    // 이 저장소의 화면 오류 문구는 모두 상태·반환값으로 내려오므로 검사에서 뺀다.
    const 소스 = 주석뗀소스(readFileSync(경로, 'utf8'))
      .replace(/throw new [A-Za-z]*Error\([\s\S]*?\);/g, ';')
      .replace(/console\.[a-z]+\([\s\S]*?\);/g, ';');
    const 상대 = 경로.slice(루트.length + 1).split('\\').join('/');
    const 담기 = (원글: string) => {
      const 글 = 끼움뗀글(원글);
      if (!/[가-힣]/.test(글) || 코드인가(글)) return;
      결과.push({ 파일: 상대, 글 });
    };
    for (const m of 소스.matchAll(리터럴)) 담기(m[1] ?? m[2] ?? m[3] ?? '');
    // JSX 글자는 `.tsx` 에서만 본다 — `.ts` 의 `<`·`>` 는 비교·제네릭이다
    if (경로.endsWith('.tsx')) for (const m of 소스.matchAll(JSX글)) 담기(m[1] ?? '');
  }
  return 결과;
}
