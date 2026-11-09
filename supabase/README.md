# Supabase 적용 절차

이 폴더의 SQL 은 **사용자가 직접 적용**합니다. 앱은 DB 환경변수가 없으면
기존 `localStorage` 방식으로 그대로 동작하므로, 적용 전에도 모든 기능이 됩니다.

## 1. 마이그레이션 (스키마)

Supabase 대시보드 → **SQL Editor** → New query → `migrations/0001_init.sql` 전체를
붙여넣고 **Run**.

반복 실행해도 안전합니다(`if not exists`). 만드는 것

| 테이블 | 내용 |
|---|---|
| `users` | 로그인 계정 (`username` unique, `password_hash`) |
| `clients` | 고객 자료 (`owner_user_id` + `id` 복합 PK, `record jsonb`) |
| `advisor_usage` | AI 자유 질문 하루 호출 수 |

**세 테이블 모두 RLS 를 켜고 정책을 만들지 않습니다.** 그러면 공개 anon 키로는
어떤 행도 읽거나 쓸 수 없고, `service_role` 키를 쓰는 서버만 접근합니다.

## 2. 시드 (데모 계정·고객)

`seed.sql` 을 같은 방법으로 실행합니다. 넣는 것

- 데모 계정 `1234` / 비밀번호 `1234` (scrypt 해시로 저장)
- 데모 고객 `LP-2026-0004` (김OO 부부) 를 그 계정 소유로

**반복 실행해도 중복되지 않습니다** (`on conflict do nothing` / `do update`).

> 비밀번호 해시는 앱이 쓰는 것과 같은 형식(`scrypt$N$r$p$salt$hash`)입니다.
> 다른 비밀번호로 바꾸려면 아래로 해시를 만들어 `seed.sql` 의 값을 바꾸세요.
>
> ```bash
> node -e "import('./lib/db/password.mjs')" # 또는
> npx tsx -e "import {해시만들기} from './lib/db/password';해시만들기('새비밀번호').then(console.log)"
> ```

## 3. 환경변수

Vercel → Settings → Environment Variables (Production·Preview 양쪽)

| 이름 | 어디서 | 쓰는 곳 |
|---|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL | 서버 |
| `SUPABASE_SERVICE_ROLE_KEY` | 같은 화면의 `service_role` 키 | **서버만.** 절대 클라이언트에 넣지 않습니다 |

Vercel 의 Supabase 연동(Integrations)을 쓰면 `POSTGRES_URL` 등이 함께 들어옵니다.
앱은 위 두 개만 봅니다.

로컬은 `npx vercel env pull` 로 받되, 기존 `.env.local` 의
`MOLIT_REAL_ESTATE_API_KEY`·`REB_API_KEY`·`LIFEPLAN_SESSION_SECRET`·`GEMINI_API_KEY`
를 **지우지 말고 합치세요**.

## 4. 적용 확인

1. `/login` 에서 `1234` / `1234` 로 로그인 → `/clients` 에 김OO 부부가 보입니다.
2. 고객을 하나 등록하고 **다른 브라우저**(또는 시크릿 창)에서 같은 계정으로
   로그인하면 그 고객이 보입니다 → DB 를 쓰고 있다는 뜻입니다.
3. 전에 쓰던 브라우저에 고객이 남아 있으면 `/clients` 에
   「이 브라우저의 고객 N명을 계정으로 가져오기」 버튼이 보입니다. 한 번만 눌러
   이전합니다(자동 덮어쓰기는 하지 않습니다).

환경변수를 지우면 앱은 다시 `localStorage` 로 동작합니다.
