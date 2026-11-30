-- 공략 출처 URL에서 읽어 온 본문을 따로 저장하는 칸
-- 게시글에는 보이지 않고, AI 공장 분석·챗봇이 공략을 참고할 때만 씀
alter table public.guides add column if not exists source_text text;

-- 확인: source_text 컬럼이 보이면 성공
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'guides' and column_name = 'source_text';
