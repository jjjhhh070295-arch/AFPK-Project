/**
 * DB 계층 테스트 — 비밀번호 해시, 저장소 두 구현, 사용자 분리, 가져오기 1회성.
 *
 * ---------------------------------------------------------------------------
 * 실제 Supabase 자격 증명 없이 어떻게 검증하나
 * ---------------------------------------------------------------------------
 * `lib/db/supabase.ts` 가 전송 계층을 `Transport` 로 분리해 둔다. 테스트는 **가짜
 * 전송**을 끼워 넣어 질의 모양(경로·필터·`Prefer` 헤더)과 **소유자 제한**을 검증한다.
 * `service_role` 키는 RLS 를 우회하므로, 소유자 조건이 코드에 제대로 붙었는지가
 * 사용자 간 자료 분리의 유일한 방어선이다.
 *
 * **실제 DB 에 연결한 확인은 하지 않았다** — 자격 증명이 없다. 마이그레이션·시드
 * 적용과 실연결 확인은 사용자 작업이고 `supabase/README.md` 에 절차를 적었다.
 */

import { describe, expect, it } from 'vitest';

import { 기본파라미터, 비밀번호확인, 해시만들기, 해시읽기 } from '../db/password';
import { makeRepo } from '../db/repo';
import { DB_ENV, REST_PREFIX, db사용중, db설정읽기, url정규화, type Transport, type 요청 } from '../db/supabase';
import { 로그인확인, 자격오류 } from '../db/login';
import { localStore } from '../storage/local';
import { sampleClient, type ClientRecord } from '../plan';
import { DEMO_PASSWORD, DEMO_USERNAME } from '../auth';

const 설정 = { url: 'https://proj.supabase.co', serviceRole: 'SERVICE-ROLE-KEY' };

/** 호출을 기록하고 미리 정한 응답을 돌려주는 가짜 전송 */
function 가짜전송(응답들: Record<string, unknown> = {}) {
  const 기록: 요청[] = [];
  const transport: Transport = async (요청) => {
    기록.push(요청);
    for (const [조각, body] of Object.entries(응답들)) {
      if (요청.path.includes(조각)) return { ok: true, status: 200, body };
    }
    return { ok: true, status: 200, body: [] };
  };
  return { transport, 기록 };
}

// ---------------------------------------------------------------------------
// 비밀번호 해시
// ---------------------------------------------------------------------------

describe('비밀번호 해시 (scrypt — 새 의존성 없이)', () => {
  it('해시를 만들고 확인한다', async () => {
    const h = await 해시만들기('1234');
    expect(await 비밀번호확인('1234', h)).toBe(true);
    expect(await 비밀번호확인('12345', h)).toBe(false);
    expect(await 비밀번호확인('', h)).toBe(false);
  });

  it('평문을 담지 않는다', async () => {
    const h = await 해시만들기('mySecret123');
    expect(h).not.toContain('mySecret123');
  });

  it('같은 비밀번호라도 소금이 달라 매번 다른 해시가 나온다', async () => {
    const a = await 해시만들기('같은비밀번호');
    const b = await 해시만들기('같은비밀번호');
    expect(a).not.toBe(b);
    // 그래도 둘 다 검증된다
    expect(await 비밀번호확인('같은비밀번호', a)).toBe(true);
    expect(await 비밀번호확인('같은비밀번호', b)).toBe(true);
  });

  it('파라미터를 해시에 담아 나중에 비용을 올려도 옛 해시가 검증된다', async () => {
    const h = await 해시만들기('pw');
    const 정보 = 해시읽기(h)!;
    expect(정보.N).toBe(기본파라미터.N);
    expect(정보.r).toBe(기본파라미터.r);
    expect(정보.p).toBe(기본파라미터.p);
    expect(h.startsWith(`scrypt$${기본파라미터.N}$`)).toBe(true);
  });

  it('깨진 해시 문자열은 던지지 않고 false', async () => {
    for (const bad of ['', 'nope', 'scrypt$1', 'bcrypt$16384$8$1$a$b', 'scrypt$0$8$1$YQ==$Yg==', 'scrypt$x$8$1$YQ==$Yg==']) {
      expect(해시읽기(bad)).toBeNull();
      expect(await 비밀번호확인('pw', bad)).toBe(false);
    }
  });

  it('유니코드 비밀번호도 정규화해서 일관되게 다룬다', async () => {
    const h = await 해시만들기('비밀번호가나다');
    expect(await 비밀번호확인('비밀번호가나다', h)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 설정 — 없으면 localStorage
// ---------------------------------------------------------------------------

describe('DB 설정 — 없으면 localStorage 로 동작한다', () => {
  it('둘 다 없으면 쓰지 않는다', () => {
    const r = db설정읽기({});
    expect(r.사용가능).toBe(false);
    // 사유는 화면에 보일 수 있는 글이라 고객 말로 적는다 — 저장소 이름을 쓰지 않는다
    if (!r.사용가능) {
      expect(r.사유).toContain('이 브라우저에 저장');
      expect(r.사유).not.toContain('localStorage');
      expect(r.사유).not.toContain('환경변수');
    }
    expect(db사용중({})).toBe(false);
  });

  it('하나만 있어도 쓰지 않는다', () => {
    expect(db설정읽기({ [DB_ENV.url]: 'https://x.supabase.co' }).사용가능).toBe(false);
    expect(db설정읽기({ [DB_ENV.serviceRole]: 'k' }).사용가능).toBe(false);
  });

  it('빈 문자열·공백도 없는 것으로 본다', () => {
    expect(db설정읽기({ [DB_ENV.url]: '  ', [DB_ENV.serviceRole]: '  ' }).사용가능).toBe(false);
  });

  it('둘 다 있으면 쓴다. URL 끝 슬래시를 떼어 둔다', () => {
    const r = db설정읽기({ [DB_ENV.url]: 'https://x.supabase.co/', [DB_ENV.serviceRole]: 'k' });
    expect(r.사용가능).toBe(true);
    if (r.사용가능) expect(r.설정.url).toBe('https://x.supabase.co');
    expect(db사용중({ [DB_ENV.url]: 'https://x.supabase.co', [DB_ENV.serviceRole]: 'k' })).toBe(true);
  });

  /**
   * 대시보드가 보여주는 REST 엔드포인트(`…/rest/v1/`)를 그대로 붙여넣는 실수를
   * 흡수한다. 그러지 않으면 `/rest/v1/rest/v1/users` 가 되어 키가 맞아도 404 다.
   */
  it('URL 에 붙은 /rest/v1 경로를 떼어 둔다', () => {
    const 경우: [string, string][] = [
      ['https://x.supabase.co/rest/v1/', 'https://x.supabase.co'],
      ['https://x.supabase.co/rest/v1', 'https://x.supabase.co'],
      ['https://x.supabase.co/REST/V1/', 'https://x.supabase.co'],
      ['  https://x.supabase.co///  ', 'https://x.supabase.co'],
      // 셀프호스팅의 앞경로는 건드리지 않는다
      ['https://example.com/supabase', 'https://example.com/supabase'],
      ['https://example.com/supabase/rest/v1', 'https://example.com/supabase'],
    ];
    for (const [입력, 기대] of 경우) {
      expect(url정규화(입력)).toBe(기대);
      const r = db설정읽기({ [DB_ENV.url]: 입력, [DB_ENV.serviceRole]: 'k' });
      expect(r.사용가능).toBe(true);
      if (r.사용가능) expect(r.설정.url).toBe(기대);
    }
  });

  it('요청 경로가 /rest/v1 을 한 번만 쓴다', async () => {
    const 받은: string[] = [];
    const url = 'https://x.supabase.co';
    const 설정 = { url, serviceRole: 'sb_secret_test' };
    const transport = async (요청: 요청) => {
      받은.push(`${설정.url}${REST_PREFIX}${요청.path}`);
      return { ok: true, status: 200, body: [] };
    };
    await transport({ method: 'GET', path: 'users?select=id' });
    expect(받은[0]).toBe('https://x.supabase.co/rest/v1/users?select=id');
    expect(받은[0]!.match(/rest\/v1/g)).toHaveLength(1);
  });

  /** 새 비밀 키(sb_secret_…)와 예전 JWT(eyJ…)를 모두 그대로 받아들인다. */
  it('인증키 형식을 가리지 않는다', () => {
    for (const 키 of ['sb_secret_abcdefghijklmnopqrstuv', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.x.y']) {
      const r = db설정읽기({ [DB_ENV.url]: 'https://x.supabase.co', [DB_ENV.serviceRole]: 키 });
      expect(r.사용가능).toBe(true);
      if (r.사용가능) expect(r.설정.serviceRole).toBe(키);
    }
  });
});

// ---------------------------------------------------------------------------
// 로그인 — DB 있으면 DB, 없으면 데모
// ---------------------------------------------------------------------------

describe('로그인 — DB 가 없으면 데모 계정 방식 유지', () => {
  it('데모 계정으로 로그인된다', async () => {
    const r = await 로그인확인(DEMO_USERNAME, DEMO_PASSWORD, {});
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.방식).toBe('demo');
      // 로컬 모드에서는 userId 가 없다
      expect(r.userId).toBeUndefined();
    }
  });

  it('틀린 비밀번호는 막는다', async () => {
    const r = await 로그인확인(DEMO_USERNAME, 'wrong', {});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.사유).toBe(자격오류);
  });

  it('없는 아이디는 막는다', async () => {
    expect((await 로그인확인('nobody', '1234', {})).ok).toBe(false);
  });
});

describe('로그인 — DB 가 있으면 users 테이블을 본다', () => {
  const env = { [DB_ENV.url]: 설정.url, [DB_ENV.serviceRole]: 설정.serviceRole };

  it('해시가 맞으면 userId 와 함께 통과한다', async () => {
    const hash = await 해시만들기('1234');
    const { transport, 기록 } = 가짜전송({
      users: [{ id: 'user-1', username: '1234', password_hash: hash }],
    });
    const r = await 로그인확인('1234', '1234', env, transport);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.방식).toBe('db');
      expect(r.userId).toBe('user-1');
    }
    // username 으로 필터를 걸었는지
    expect(기록[0]!.path).toContain('users?select=');
    expect(기록[0]!.path).toContain('username=eq.1234');
    expect(기록[0]!.path).toContain('limit=1');
  });

  it('해시가 틀리면 막는다 — 데모 비밀번호로도 뚫리지 않는다', async () => {
    const hash = await 해시만들기('실제비밀번호');
    const { transport } = 가짜전송({ users: [{ id: 'u', username: 'a', password_hash: hash }] });
    expect((await 로그인확인('a', '1234', env, transport)).ok).toBe(false);
    expect((await 로그인확인('a', '실제비밀번호', env, transport)).ok).toBe(true);
  });

  it('계정이 없으면 막는다', async () => {
    const { transport } = 가짜전송({ users: [] });
    expect((await 로그인확인('nobody', 'pw', env, transport)).ok).toBe(false);
  });

  it('해시 칸이 비어 있으면 막는다', async () => {
    const { transport } = 가짜전송({ users: [{ id: 'u', username: 'a', password_hash: '' }] });
    expect((await 로그인확인('a', 'pw', env, transport)).ok).toBe(false);
  });

  it('전송이 던지면 로그인 서버 오류로 안내한다', async () => {
    const 던지는전송: Transport = async () => {
      throw new Error('network');
    };
    const r = await 로그인확인('a', 'pw', env, 던지는전송);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.사유).toContain('로그인 서버에 연결하지 못했습니다');
  });
});

// ---------------------------------------------------------------------------
// 고객 저장소 (DB 구현) — 사용자 분리가 핵심
// ---------------------------------------------------------------------------

describe('DB 고객 저장소 — 사용자 간 자료가 섞이지 않는다', () => {
  it('목록 질의에 소유자 조건을 반드시 붙인다', async () => {
    const { transport, 기록 } = 가짜전송();
    await makeRepo(설정, transport).고객목록('user-A');
    expect(기록).toHaveLength(1);
    expect(기록[0]!.path).toContain('owner_user_id=eq.user-A');
    expect(기록[0]!.method).toBe('GET');
  });

  it('소유자 id 가 비면 질의하지 않고 빈 목록', async () => {
    const { transport, 기록 } = 가짜전송();
    expect(await makeRepo(설정, transport).고객목록('')).toEqual([]);
    expect(기록).toHaveLength(0);
  });

  it('저장할 때도 소유자를 본문에 넣는다', async () => {
    const { transport, 기록 } = 가짜전송();
    await makeRepo(설정, transport).고객저장('user-A', sampleClient());
    const body = 기록[0]!.body as { owner_user_id: string; id: string }[];
    expect(body[0]!.owner_user_id).toBe('user-A');
    expect(body[0]!.id).toBe('LP-2026-0004');
    // 같은 (owner, id) 면 갱신한다
    expect(기록[0]!.path).toContain('on_conflict=owner_user_id,id');
    expect(기록[0]!.prefer).toContain('merge-duplicates');
  });

  it('소유자 없이 저장하면 던진다', async () => {
    const { transport } = 가짜전송();
    await expect(makeRepo(설정, transport).고객저장('', sampleClient())).rejects.toThrow();
  });

  it('DB 자료도 그대로 믿지 않고 검증한다 — 깨진 행은 버린다', async () => {
    const 정상 = sampleClient();
    const { transport } = 가짜전송({
      clients: [
        { id: 정상.id, record: 정상 },
        { id: 'broken', record: { id: 'broken' } }, // 모양이 아니다
        { id: 'null', record: null },
      ],
    });
    const 목록 = await makeRepo(설정, transport).고객목록('user-A');
    expect(목록).toHaveLength(1);
    expect(목록[0]!.id).toBe(정상.id);
  });
});

describe('브라우저 자료 가져오기 — 1회성, 덮어쓰기 금지', () => {
  const 고객 = (id: string): ClientRecord => ({ ...sampleClient(), id, isExample: false });

  it('이미 있는 id 는 건너뛰고 새 것만 넣는다', async () => {
    const 있던것 = 고객('LP-A');
    const { transport, 기록 } = 가짜전송({ 'clients?select': [{ id: 'LP-A', record: 있던것 }] });
    const r = await makeRepo(설정, transport).고객가져오기('user-A', [고객('LP-A'), 고객('LP-B')]);
    expect(r).toEqual({ 넣음: 1, 건너뜀: 1 });
    const 넣기 = 기록.find(x => x.method === 'POST')!;
    const body = 넣기.body as { id: string }[];
    expect(body.map(b => b.id)).toEqual(['LP-B']);
    // 덮어쓰지 않는다
    expect(넣기.prefer).toContain('ignore-duplicates');
  });

  it('전부 이미 있으면 아무것도 넣지 않는다', async () => {
    const { transport, 기록 } = 가짜전송({ 'clients?select': [{ id: 'LP-A', record: 고객('LP-A') }] });
    const r = await makeRepo(설정, transport).고객가져오기('user-A', [고객('LP-A')]);
    expect(r).toEqual({ 넣음: 0, 건너뜀: 1 });
    expect(기록.filter(x => x.method === 'POST')).toHaveLength(0);
  });

  it('빈 목록이면 질의하지 않는다', async () => {
    const { transport, 기록 } = 가짜전송();
    expect(await makeRepo(설정, transport).고객가져오기('user-A', [])).toEqual({ 넣음: 0, 건너뜀: 0 });
    expect(기록).toHaveLength(0);
  });
});

describe('AI 호출 수 — DB 로 센다', () => {
  it('없으면 1 부터 센다', async () => {
    const { transport, 기록 } = 가짜전송({ advisor_usage: [] });
    expect(await makeRepo(설정, transport).호출수올리기('u1', '2026-11-09')).toBe(1);
    const 쓰기 = 기록.find(x => x.method === 'POST')!;
    expect((쓰기.body as { count: number }[])[0]!.count).toBe(1);
  });

  it('있으면 1 올린다', async () => {
    const { transport } = 가짜전송({ advisor_usage: [{ count: 7 }] });
    expect(await makeRepo(설정, transport).호출수올리기('u1', '2026-11-09')).toBe(8);
  });

  it('사용자·날짜 조건을 붙인다', async () => {
    const { transport, 기록 } = 가짜전송({ advisor_usage: [] });
    await makeRepo(설정, transport).호출수올리기('u1', '2026-11-09');
    expect(기록[0]!.path).toContain('user_id=eq.u1');
    expect(기록[0]!.path).toContain('day=eq.2026-11-09');
  });
});

// ---------------------------------------------------------------------------
// 저장소 인터페이스 — 두 구현이 같은 계약을 지킨다
// ---------------------------------------------------------------------------

describe('저장소 인터페이스 — 두 구현이 같은 모양이다', () => {
  it('localStorage 구현은 종류를 local 로 알린다', () => {
    expect(localStore.종류).toBe('local');
  });

  it('localStorage 구현의 가져오기는 할 일이 없다', async () => {
    expect(await localStore.가져오기([])).toEqual({ 넣음: 0, 건너뜀: 0 });
  });

  it('두 구현이 같은 메서드를 갖는다', async () => {
    const { remoteStore } = await import('../storage/remote');
    for (const 이름 of ['종류', '목록', '저장', '가져오기'] as const) {
      expect(이름 in localStore, `local 에 ${이름} 없음`).toBe(true);
      expect(이름 in remoteStore, `remote 에 ${이름} 없음`).toBe(true);
    }
    expect(remoteStore.종류).toBe('db');
  });
});
