import { searchGuides } from "@/lib/searchGuides";

// 벡터 유사도 검색
export async function POST(req) {
  try {
    const { query, region, limit = 3 } = await req.json();
    if (!query) {
      return Response.json({ error: "검색어가 필요해요." }, { status: 400 });
    }
    const results = await searchGuides({ query, region, limit });
    return Response.json({ results });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
