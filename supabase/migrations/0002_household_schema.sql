-- 라이프플랜 AI — 가구 모델(schemaVersion 4) 전환
--
-- 적용: Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여넣고 실행.
--       **이 파일은 코드가 자동으로 실행하지 않는다.** 운영자가 직접 실행한다.
--
-- 무엇을 하는가
--   1. 변환 전 `clients` 전체를 `clients_backup_v3` 로 복사한다 (되돌릴 수 있게).
--   2. 제출 사례(팀 결정 D1 = 가상 김OO 부부 `LP-2026-0004`)를 한 명만 지정한다.
--   3. 조회에 쓰는 보조 인덱스를 추가한다.
--
-- 무엇을 하지 않는가
--   - `record` jsonb 안의 가구 모델(`household`)을 SQL 로 만들지 않는다.
--     앱이 레코드를 읽을 때 `normalizeClient` 가 기존 `input` 에서 구성원 1~2명으로
--     변환하고, 다음 저장에서 그 결과가 기록된다. 같은 변환 코드를 두 곳에 두면
--     두 결과가 어긋난다.
--   - RLS 설정을 바꾸지 않는다. 세 테이블 모두 RLS on · 정책 0개를 유지한다.
--
-- 반복 실행해도 안전하다.

-- ---------------------------------------------------------------------------
-- 1. 백업
-- ---------------------------------------------------------------------------
create table if not exists public.clients_backup_v3 (
  id            text not null,
  owner_user_id uuid not null,
  record        jsonb not null,
  updated_at    timestamptz not null,
  backed_up_at  timestamptz not null default now(),
  primary key (owner_user_id, id)
);

comment on table public.clients_backup_v3 is
  'schemaVersion 4 전환 전 고객 자료 스냅샷. 되돌릴 때 쓴다.';

alter table public.clients_backup_v3 enable row level security;
-- 정책을 만들지 않는다 → 공개 anon 키로는 한 행도 읽히지 않는다.

insert into public.clients_backup_v3 (id, owner_user_id, record, updated_at)
select c.id, c.owner_user_id, c.record, c.updated_at
  from public.clients c
on conflict (owner_user_id, id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. 제출 사례 지정 (팀 결정 D1)
-- ---------------------------------------------------------------------------
-- 계정마다 한 명만 지정한다. 이미 지정한 고객이 있으면 건드리지 않는다.
-- 자동으로 다른 고객을 제출 사례로 만들지 않는다.
update public.clients c
   set record = jsonb_set(c.record, '{submissionCase}', 'true'::jsonb, true)
 where c.id = 'LP-2026-0004'
   and coalesce((c.record -> 'submissionCase')::boolean, false) = false
   and not exists (
     select 1 from public.clients o
      where o.owner_user_id = c.owner_user_id
        and coalesce((o.record -> 'submissionCase')::boolean, false) = true
   );

-- 혹시 한 계정에 둘 이상 지정돼 있으면 가장 먼저 만든 하나만 남긴다.
with 중복 as (
  select owner_user_id, id,
         row_number() over (partition by owner_user_id order by (record ->> 'createdAt'), id) as 순서
    from public.clients
   where coalesce((record -> 'submissionCase')::boolean, false) = true
)
update public.clients c
   set record = jsonb_set(c.record, '{submissionCase}', 'false'::jsonb, true)
  from 중복 d
 where c.owner_user_id = d.owner_user_id
   and c.id = d.id
   and d.순서 > 1;

-- ---------------------------------------------------------------------------
-- 3. 조회용 인덱스
-- ---------------------------------------------------------------------------
-- 고객 목록은 상담일·수정일로 정렬한다. 상담일은 record 안에 있다.
create index if not exists clients_last_consulted_idx
  on public.clients ((record ->> 'lastConsultedAt'));

-- 제출 사례 고정 카드를 한 번에 찾는다.
create index if not exists clients_submission_case_idx
  on public.clients (owner_user_id)
  where coalesce((record -> 'submissionCase')::boolean, false) = true;

-- ---------------------------------------------------------------------------
-- 확인용 질의 (실행 후 눈으로 보는 용도)
-- ---------------------------------------------------------------------------
-- select count(*) as 백업건수 from public.clients_backup_v3;
-- select owner_user_id, id, record ->> 'schemaVersion' as 버전,
--        record -> 'submissionCase' as 제출사례,
--        (record -> 'household') is not null as 가구모델있음
--   from public.clients order by owner_user_id, id;
--
-- RLS 상태 확인:
-- select c.relname, c.relrowsecurity,
--        (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as 정책수
--   from pg_class c join pg_namespace n on n.oid=c.relnamespace
--  where n.nspname='public'
--    and c.relname in ('users','clients','advisor_usage','clients_backup_v3');
