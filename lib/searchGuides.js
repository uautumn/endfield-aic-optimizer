// 서버 전용: 공략 DB 벡터 검색 (검색 API와 공장 분석이 같이 씀)
// 분석 API가 자기 사이트 주소로 HTTP 요청을 보내지 않고 바로 호출하도록 함수로 뺌
import { supabase } from "@/lib/supabase";
import { attachGuideExtras } from "@/lib/guideSources";

export async function searchGuides({ query, region = null, limit = 3 }) {
  // 1. 검색어 임베딩 생성
  const embedRes = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({ model: "text-embedding-3-small", input: query }),
  });
  const embedData = await embedRes.json();
  if (!embedRes.ok) throw new Error(embedData.error?.message || "임베딩 실패");
  const embedding = embedData.data[0].embedding;

  // 2. Supabase pgvector 유사도 검색
  const { data, error } = await supabase.rpc("search_guides", {
    query_embedding: embedding,
    match_region: region || null,
    match_count: limit,
  });
  if (error) throw new Error(error.message);

  // 이미지·출처 URL·출처 링크 본문을 채우고, 민감한 값은 빼서 돌려줌
  return (await attachGuideExtras(data || []))
    .map(({ user_id, edit_password_hash, author_ip_hash, embedding: _e, ...safe }) => safe);
}
