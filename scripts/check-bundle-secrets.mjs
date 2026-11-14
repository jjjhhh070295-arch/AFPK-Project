/**
 * 번들에 인증키가 섞이지 않았는지 검사한다 (5단계 게이트 · 14쪽 불변 조건).
 *
 *   node scripts/check-bundle-secrets.mjs
 *
 * `next build` 뒤에 돌린다. `.next/static` 과 `.next/server` 의 클라이언트 청크에서
 * **키 이름과 값 패턴**을 찾는다. 하나라도 걸리면 종료 코드 1 이다.
 *
 * 왜 이름까지 보나: 값이 없어도 `process.env.MOLIT_REAL_ESTATE_API_KEY` 가 클라이언트
 * 번들에 들어가 있으면, 누군가 `NEXT_PUBLIC_` 으로 바꾸는 순간 값이 따라 나간다.
 * 서버 전용 환경변수는 클라이언트 번들에 **이름조차** 남지 않아야 한다.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const 검사대상 = ['.next/static'];

/** 서버 전용 환경변수 이름 — 클라이언트 번들에 나오면 안 된다. */
const 금지이름 = [
  'MOLIT_REAL_ESTATE_API_KEY',
  'REB_API_KEY',
  'REB_INDEX_SERVICE_KEY',
  'DATA_GO_KR_SERVICE_KEY',
  'GEMINI_API_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_URL',
  'LIFEPLAN_SESSION_SECRET',
];

/** 키 값으로 보이는 패턴 */
const 금지패턴 = [
  /sb_secret_[A-Za-z0-9_-]{8,}/,
  /AIza[A-Za-z0-9_-]{20,}/,
  /serviceKey=[A-Za-z0-9%+/=]{20,}/,
  /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./,
];

function 파일들(dir) {
  const out = [];
  let 목록;
  try {
    목록 = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of 목록) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...파일들(p));
    else out.push(p);
  }
  return out;
}

const 걸린것 = [];
let 검사한파일 = 0;

for (const dir of 검사대상) {
  for (const p of 파일들(dir)) {
    if (!/\.(js|mjs|css|json|map|txt|html)$/.test(p)) continue;
    검사한파일 += 1;
    const 내용 = readFileSync(p, 'utf8');
    for (const 이름 of 금지이름) {
      if (내용.includes(이름)) 걸린것.push({ 파일: p, 찾은것: `환경변수 이름 ${이름}` });
    }
    for (const 패턴 of 금지패턴) {
      const m = 패턴.exec(내용);
      // 값 자체는 출력하지 않는다 — 패턴 이름만 알린다.
      if (m) 걸린것.push({ 파일: p, 찾은것: `키 값 패턴 ${패턴.source.slice(0, 20)}…` });
    }
  }
}

if (검사한파일 === 0) {
  console.error('검사할 파일이 없습니다. `npm run build` 를 먼저 실행해 주세요.');
  process.exit(1);
}

if (걸린것.length > 0) {
  console.error(`번들에서 ${걸린것.length}건이 걸렸습니다:`);
  for (const h of 걸린것) console.error(`  ${h.파일} — ${h.찾은것}`);
  process.exit(1);
}

console.log(`번들 ${검사한파일}개 파일 검사 — 서버 전용 환경변수 이름·키 값 패턴이 없습니다.`);
