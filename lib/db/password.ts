/**
 * 비밀번호 해시 — Node 내장 `crypto.scrypt`.
 *
 * bcrypt 를 쓰지 않는다. **새 의존성을 넣지 않으려는 선택**이다
 * (CLAUDE.md: 새 의존성은 꼭 필요할 때만). scrypt 는 Node 표준 라이브러리에 있고
 * 메모리 하드 함수라 비밀번호 해시 용도로 적합하다.
 *
 * 저장 형식
 *   `scrypt$N$r$p$<salt-base64>$<hash-base64>`
 *
 * 파라미터를 해시 문자열에 함께 담으므로, 나중에 비용을 올려도 **옛 해시가 그대로
 * 검증된다.** 평문 비밀번호는 어디에도 저장·로그하지 않는다.
 */

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/** scrypt 비용 파라미터. 올리면 새 해시만 영향받는다. */
export const 기본파라미터 = { N: 16384, r: 8, p: 1, keylen: 64 } as const;

const 라벨 = 'scrypt';

function 해싱(비밀번호: string, salt: Buffer, N: number, r: number, p: number, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // maxmem 기본값(32MB)은 N=16384·r=8 에 모자랄 수 있어 넉넉히 준다.
    scrypt(비밀번호.normalize('NFKC'), salt, keylen, { N, r, p, maxmem: 256 * 1024 * 1024 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

/** 새 해시를 만든다. 같은 비밀번호라도 소금이 달라 매번 다른 문자열이 나온다. */
export async function 해시만들기(비밀번호: string): Promise<string> {
  const { N, r, p, keylen } = 기본파라미터;
  const salt = randomBytes(16);
  const hash = await 해싱(비밀번호, salt, N, r, p, keylen);
  return [라벨, N, r, p, salt.toString('base64'), hash.toString('base64')].join('$');
}

export type 해시정보 = { N: number; r: number; p: number; salt: Buffer; hash: Buffer };

/** 저장된 해시 문자열을 뜯는다. 모양이 아니면 null — 던지지 않는다. */
export function 해시읽기(저장값: string): 해시정보 | null {
  const 조각 = (저장값 ?? '').split('$');
  if (조각.length !== 6 || 조각[0] !== 라벨) return null;
  const [, N, r, p, salt, hash] = 조각;
  const 수 = (v: string | undefined) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const nN = 수(N);
  const nr = 수(r);
  const np = 수(p);
  if (nN === null || nr === null || np === null) return null;
  try {
    const s = Buffer.from(salt!, 'base64');
    const h = Buffer.from(hash!, 'base64');
    if (s.length === 0 || h.length === 0) return null;
    return { N: nN, r: nr, p: np, salt: s, hash: h };
  } catch {
    return null;
  }
}

/**
 * 비밀번호를 확인한다.
 *
 * 비교는 `timingSafeEqual` 로 한다 — 길이가 다르면 바로 false 지만, 같은 길이면
 * 내용에 따라 시간이 달라지지 않는다.
 */
export async function 비밀번호확인(비밀번호: string, 저장값: string): Promise<boolean> {
  const 정보 = 해시읽기(저장값);
  if (!정보) return false;
  try {
    const 계산 = await 해싱(비밀번호, 정보.salt, 정보.N, 정보.r, 정보.p, 정보.hash.length);
    if (계산.length !== 정보.hash.length) return false;
    return timingSafeEqual(계산, 정보.hash);
  } catch {
    return false;
  }
}
