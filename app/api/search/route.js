import { supabase } from "@/lib/supabase";
import { attachGuideExtras } from "@/lib/guideSources";

// 벡터 유사도 검색
export async function POST(req) {
  try {
    const { query, region, limit = 3 } = await req.json();

    if (!query) {
      return Response.json({ error: "검색어가 필요해요." }, { status: 400 });
    }

    // 1. 검색어 임베딩 생성
    const embedRes = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "text-embedding-3-small",
        input: query,
      }),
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

    // search_guides가 행 전체를 돌려주더라도 민감한 값은 브라우저로 내보내지 않음
    // + 이미지·출처 URL·출처 링크 본문을 채워서 공장 분석에서 이미지 표시와 링크 참고가 되게 함
    const results = (await attachGuideExtras(data || []))
      .map(({ user_id, edit_password_hash, author_ip_hash, embedding, ...safe }) => safe);
    return Response.json({ results });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
