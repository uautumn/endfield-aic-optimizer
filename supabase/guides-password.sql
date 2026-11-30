-- ─────────────────────────────────────────────────────────────
-- 익명 공략 보호 — 글 비밀번호 컬럼 추가
-- Supabase 대시보드 → SQL Editor → 붙여넣고 Run (여러 번 실행해도 안전)
-- ─────────────────────────────────────────────────────────────

-- 익명 글의 비밀번호 해시 (scrypt). 원문은 저장하지 않음
alter table public.guides
  add column if not exists edit_password_hash text;

-- 확인: guides 테이블의 RLS가 켜져 있어야 함 (브라우저에서 직접 읽지 못하게) → true 여야 안전
select relname, relrowsecurity
from pg_class
where oid = 'public.guides'::regclass;
