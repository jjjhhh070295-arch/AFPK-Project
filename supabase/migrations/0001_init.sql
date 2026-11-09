-- 라이프플랜 AI — 초기 스키마
--
-- 적용: Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여넣고 실행.
--       (또는 supabase CLI: `supabase db push`)
--
-- 설계 원칙
--   - **서버만 접근한다.** 두 테이블 모두 RLS 를 켜고 anon·authenticated 정책을
--     만들지 않는다. 그러면 공개 anon 키로는 어떤 행도 읽거나 쓸 수 없다.
--     service_role 키는 RLS 를 우회하므로 서버 Route Handler 만 접근한다.
--   - Supabase Auth 를 쓰지 않는다. 세션은 기존 HMAC 서명 쿠키
--     (`LIFEPLAN_SESSION_SECRET`) 방식을 그대로 유지한다.
--   - 고객 자료는 `record jsonb` 한 칸에 `ClientRecord` 를 그대로 넣는다.
--     계산 엔진이 쓰는 모양을 쪼개지 않아야 마이그레이션이 단순해진다.
--
-- 반복 실행해도 안전하다 (IF NOT EXISTS).

-- ---------------------------------------------------------------------------
-- users — 로그인 계정
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id          uuid primary key default gen_random_uuid(),
  username    text not null unique,
  -- scrypt 해시. 형식: scrypt$N$r$p$<salt-base64>$<hash-base64>
  -- 평문 비밀번호를 저장하지 않는다.
  password_hash text not null,
  created_at  timestamptz not null default now()
);

comment on table public.users is '로그인 계정. 서버(service_role)만 접근한다.';
comment on column public.users.password_hash is 'scrypt$N$r$p$salt$hash (Node crypto.scrypt)';

-- ---------------------------------------------------------------------------
-- clients — 고객 재무설계 자료
-- ---------------------------------------------------------------------------
create table if not exists public.clients (
  -- 앱이 만드는 고객 코드 (예: LP-2026-0004). 사용자별로 유일하다.
  id            text not null,
  owner_user_id uuid not null references public.users(id) on delete cascade,
  -- ClientRecord 전체 (input·initialInput·settings·goals·checklist 등)
  record        jsonb not null,
  updated_at    timestamptz not null default now(),
  primary key (owner_user_id, id)
);

comment on table public.clients is '고객 재무설계 자료. 소유 계정만 볼 수 있게 서버에서 제한한다.';

create index if not exists clients_owner_idx on public.clients (owner_user_id);

-- ---------------------------------------------------------------------------
-- advisor_usage — 「직접 질문하기」 하루 호출 제한
-- ---------------------------------------------------------------------------
-- 3단계는 서버 메모리로 셌다. 람다가 여러 개면 제한이 느슨해지므로 DB 로 옮긴다.
create table if not exists public.advisor_usage (
  user_id uuid not null references public.users(id) on delete cascade,
  -- 'YYYY-MM-DD' (한국 시간 기준). 앱이 계산해서 넣는다.
  day     text not null,
  count   integer not null default 0,
  primary key (user_id, day)
);

comment on table public.advisor_usage is 'AI 자유 질문 하루 호출 수. 한국 시간 날짜 기준.';

-- ---------------------------------------------------------------------------
-- RLS — anon·authenticated 에게 아무 정책도 주지 않는다
-- ---------------------------------------------------------------------------
alter table public.users         enable row level security;
alter table public.clients       enable row level security;
alter table public.advisor_usage enable row level security;

-- 정책을 만들지 않는다. RLS 가 켜져 있고 정책이 없으면 anon·authenticated 는
-- 어떤 행도 읽거나 쓸 수 없다. service_role 키만 RLS 를 우회한다.
--
-- 혹시 전에 만들어 둔 공개 정책이 있으면 지운다 (반복 실행 안전).
drop policy if exists "public read users"         on public.users;
drop policy if exists "public read clients"       on public.clients;
drop policy if exists "public read advisor_usage" on public.advisor_usage;

-- ---------------------------------------------------------------------------
-- updated_at 자동 갱신
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists clients_touch_updated_at on public.clients;
create trigger clients_touch_updated_at
  before update on public.clients
  for each row execute function public.touch_updated_at();
