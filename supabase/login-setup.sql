-- ─────────────────────────────────────────────────────────────
-- Google 로그인 + 진행 상황 저장 + 내 공략 — Supabase 설정 SQL
-- Supabase 대시보드 → SQL Editor → 이 파일 내용을 붙여넣고 Run
-- 여러 번 실행해도 안전하게 작성됨
-- ─────────────────────────────────────────────────────────────

-- 1. 계정별 진행 상황 (체크리스트 + 건설 레벨)
create table if not exists public.user_progress (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,   -- { checks: {...}, levels: {...} }
  updated_at timestamptz not null default now()
);

-- 본인 행만 읽고/쓰기 가능 (브라우저에서 공개 키로 직접 접근하므로 반드시 필요)
alter table public.user_progress enable row level security;

drop policy if exists "user_progress_select_own" on public.user_progress;
create policy "user_progress_select_own" on public.user_progress
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "user_progress_insert_own" on public.user_progress;
create policy "user_progress_insert_own" on public.user_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "user_progress_update_own" on public.user_progress;
create policy "user_progress_update_own" on public.user_progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. 공략 작성자 계정 연결 (로그인한 상태로 쓴 공략만 채워짐, 기존 공략은 비어 있음)
alter table public.guides
  add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists guides_user_id_idx on public.guides(user_id);

-- 3. 보안: 브라우저에 공개 키가 생기므로, 서버에서만 쓰는 테이블은 RLS를 켜서 외부 접근 차단
--    (서버 API는 service role 키를 써서 RLS를 우회하므로 기존 기능은 그대로 동작)
alter table public.guides enable row level security;
alter table public.crawl_queue enable row level security;

-- 확인용: RLS가 꺼진 public 테이블이 남아 있는지 (결과가 0행이어야 안전)
select tablename from pg_tables
where schemaname = 'public' and rowsecurity = false;
