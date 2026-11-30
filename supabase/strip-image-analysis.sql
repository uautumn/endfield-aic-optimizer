-- 예전 공략 글 본문에 붙어 있던 "[AI 이미지 분석]" 부분 지우기 (작성자가 쓴 내용만 남김)
-- Supabase 대시보드 → SQL Editor → 붙여넣고 Run (여러 번 실행해도 안전)

-- 1. 미리 보기: 어떤 글이 바뀌는지 (지우기 전 본문 끝부분과 지운 뒤 본문 끝부분)
select id, title,
       right(content, 60) as before_tail,
       right(left(content, position(E'\n\n[AI 이미지 분석]' in content) - 1), 60) as after_tail
from public.guides
where position(E'\n\n[AI 이미지 분석]' in content) > 0;

-- 2. 실제로 지우기
update public.guides
set content = left(content, position(E'\n\n[AI 이미지 분석]' in content) - 1)
where position(E'\n\n[AI 이미지 분석]' in content) > 0;

-- 3. 확인: 0이 나오면 끝
select count(*) as remaining
from public.guides
where content like '%[AI 이미지 분석]%';
