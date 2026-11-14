/**
 * Supabase 접근 — REST(PostgREST)로만 부른다.
 *
 * `@supabase/supabase-js` 를 넣지 않는다. 우리가 쓰는 질의가 몇 개뿐이라
 * **새 의존성을 넣을 이유가 없다** (CLAUDE.md). 대신 전송 계층을
 * `Transport` 로 분리해서 **테스트가 가짜 전송을 끼워 넣을 수 있게** 한다 —
 * 실제 DB 자격 증명 없이도 질의 모양과 소유자 제한을 검증할 수 있다.
 *
 * `service_role` 키는 RLS 를 우회한다. 그래서
 *   - 이 파일은 **서버에서만** 쓴다. 클라이언트 번들에 들어가면 안 된다.
 *   - 모든 질의에 **소유자 조건을 코드에서 직접 붙인다.** DB 정책에 기대지 않는다.
 */

export const DB_ENV = {
  url: 'SUPABASE_URL',
  serviceRole: 'SUPABASE_SERVICE_ROLE_KEY',
} as const;

export type DB설정 = { url: string; serviceRole: string };

export type DB상태 =
  | { 사용가능: true; 설정: DB설정 }
  | { 사용가능: false; 사유: string };

/**
 * Project URL 정규화.
 *
 * Supabase 대시보드는 **두 가지 주소**를 보여준다 — Project URL
 * (`https://<ref>.supabase.co`)과 REST 엔드포인트
 * (`https://<ref>.supabase.co/rest/v1/`). 뒤쪽을 그대로 넣으면 이 코드가
 * `REST_PREFIX` 를 다시 붙여 `/rest/v1/rest/v1/users` 가 되고, 키가 맞아도
 * **404** 가 돌아온다. 흔한 붙여넣기 실수라서 여기서 잘라낸다.
 *
 * 끝의 슬래시와 `/rest/v1` 만 떼고, 그 밖의 경로는 건드리지 않는다 —
 * 셀프호스팅에서 `https://example.com/supabase` 처럼 앞경로를 쓸 수 있다.
 */
export function url정규화(raw: string): string {
  let url = raw.trim();
  while (url.endsWith('/')) url = url.slice(0, -1);
  if (url.toLowerCase().endsWith('/rest/v1')) url = url.slice(0, -'/rest/v1'.length);
  while (url.endsWith('/')) url = url.slice(0, -1);
  return url;
}

/**
 * 환경변수에서 DB 설정을 읽는다.
 *
 * 둘 중 하나라도 없으면 **DB 를 쓰지 않는다** — 앱은 기존 `localStorage` 로
 * 동작한다. 이것이 「설정되면 켜지는」 방식의 전제다.
 *
 * 인증키는 형식을 가리지 않는다 — 예전 JWT(`eyJ…`)와 새 비밀 키(`sb_secret_…`)
 * 모두 `apikey` + `Authorization: Bearer` 헤더로 그대로 보낸다.
 */
export function db설정읽기(env: Record<string, string | undefined> = process.env): DB상태 {
  const url = url정규화(env[DB_ENV.url] ?? '');
  const key = (env[DB_ENV.serviceRole] ?? '').trim();
  if (url === '' || key === '') {
    return {
      사용가능: false,
      // 어떤 환경변수가 필요한지는 .env.example 과 supabase/README.md 에 있다.
      사유: '고객 자료를 이 브라우저에 저장합니다. 계정에 저장하려면 관리자에게 문의해 주세요.',
    };
  }
  return { 사용가능: true, 설정: { url, serviceRole: key } };
}

/** DB 를 쓰는 중인지 — 화면에 저장 위치를 알릴 때 쓴다. */
export function db사용중(env: Record<string, string | undefined> = process.env): boolean {
  return db설정읽기(env).사용가능;
}

// ---------------------------------------------------------------------------
// 전송 계층
// ---------------------------------------------------------------------------

export type 요청 = {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  /** `/rest/v1/` 뒤에 붙는 경로와 쿼리 (예: `clients?owner_user_id=eq.…`) */
  path: string;
  body?: unknown;
  /** PostgREST `Prefer` 헤더 (upsert 등) */
  prefer?: string;
};

export type 응답 = { ok: boolean; status: number; body: unknown };

export type Transport = (요청: 요청, 설정: DB설정) => Promise<응답>;

export const REST_PREFIX = '/rest/v1/';

/** 실제 전송. 인증키는 헤더로만 보내고 로그에 남기지 않는다. */
export const fetchTransport: Transport = async (요청, 설정) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${설정.url}${REST_PREFIX}${요청.path}`, {
      method: 요청.method,
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        apikey: 설정.serviceRole,
        Authorization: `Bearer ${설정.serviceRole}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(요청.prefer ? { Prefer: 요청.prefer } : {}),
      },
      ...(요청.body === undefined ? {} : { body: JSON.stringify(요청.body) }),
    });
    const text = await res.text();
    let body: unknown = null;
    if (text !== '') {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    return { ok: res.ok, status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
};

/** PostgREST 값 이스케이프 — 쉼표·따옴표가 필터를 깨지 않게. */
export function eq(값: string): string {
  return `eq.${encodeURIComponent(값)}`;
}
