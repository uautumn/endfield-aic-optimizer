-- ─────────────────────────────────────────────────────────────
-- 신고 · 이용 제한(제재) — Supabase 설정 SQL
-- Supabase 대시보드 → SQL Editor → 붙여넣고 Run (여러 번 실행해도 안전)
-- 두 테이블 모두 서버(service role)만 접근 — 브라우저에서 직접 읽고 쓸 수 없음
-- ─────────────────────────────────────────────────────────────

-- 1. 익명 글 작성자 식별용 IP 해시 (IP 원문은 저장하지 않음, 새 글부터 채워짐)
alter table public.guides
  add column if not exists author_ip_hash text;

-- 2. 신고
create table if not exists public.guide_reports (
  id               bigint generated always as identity primary key,
  guide_id         text not null,              -- 공략 id (글이 지워져도 신고 기록은 남김)
  guide_title      text,                       -- 신고 당시 제목 스냅샷
  reason           text not null check (reason in ('spam','abuse','wrong_info','copyright','privacy','other')),
  detail           text check (char_length(detail) <= 500),
  reporter_user_id uuid references auth.users(id) on delete set null,
  reporter_ip_hash text,                       -- 로그인 안 한 신고자 식별용 (IP 해시)
  reporter_key     text not null,              -- 같은 사람이 같은 글을 두 번 신고하지 못하게
  status           text not null default 'pending' check (status in ('pending','resolved','dismissed')),
  admin_note       text,
  created_at       timestamptz not null default now(),
  handled_at       timestamptz,
  handled_by       uuid references auth.users(id) on delete set null
);
create unique index if not exists guide_reports_once_idx on public.guide_reports (guide_id, reporter_key);
create index if not exists guide_reports_status_idx on public.guide_reports (status, created_at desc);
alter table public.guide_reports enable row level security;

-- 3. 이용 제한 (계정 또는 익명 IP 해시 단위)
create table if not exists public.user_bans (
  id               bigint generated always as identity primary key,
  user_id          uuid references auth.users(id) on delete cascade,
  ip_hash          text,
  scope            text not null check (scope in ('post','report','all')),  -- 글 작성 / 신고 / 둘 다
  reason           text,
  target_label     text,                       -- 관리자 화면 표시용 (예: "글 작성자", "신고자")
  source_report_id bigint references public.guide_reports(id) on delete set null,
  created_at       timestamptz not null default now(),
  created_by       uuid references auth.users(id) on delete set null,
  expires_at       timestamptz,                -- 비어 있으면 영구
  revoked_at       timestamptz,
  check (user_id is not null or ip_hash is not null)
);
create index if not exists user_bans_user_idx on public.user_bans (user_id);
create index if not exists user_bans_ip_idx on public.user_bans (ip_hash);
alter table public.user_bans enable row level security;

-- 확인: 세 테이블 모두 RLS가 켜져 있어야 함 (relrowsecurity = true)
select relname, relrowsecurity
from pg_class
where oid in ('public.guides'::regclass, 'public.guide_reports'::regclass, 'public.user_bans'::regclass);
