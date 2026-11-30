// 서버 전용: search_guides로 찾은 공략에 빠진 정보를 채워 줌
// search_guides 함수는 id·제목·지역·본문·작성자·유사도만 돌려주므로,
// 이미지(image_url)·출처 URL(source_url)·출처 링크 본문(source_text)을 id로 한 번 더 가져옴
// source_text 컬럼이 아직 없으면(SQL 미실행) 나머지 두 개만 채움

import { supabase } from "@/lib/supabase";

export async function attachGuideExtras(rows) {
  const ids = (rows || []).map((r) => r.id).filter((id) => id != null);
  if (!ids.length) return rows || [];
  let { data, error } = await supabase.from("guides").select("id, image_url, source_url, source_text").in("id", ids);
  if (error) ({ data, error } = await supabase.from("guides").select("id, image_url, source_url").in("id", ids));
  if (error || !data) return rows;
  const byId = Object.fromEntries(data.map((g) => [String(g.id), g]));
  return rows.map((r) => {
    const g = byId[String(r.id)] || {};
    return {
      ...r,
      image_url: r.image_url ?? g.image_url ?? null,
      source_url: r.source_url ?? g.source_url ?? null,
      source_text: g.source_text ?? null,
    };
  });
}

// AI 프롬프트에 넣을 한 공략분 텍스트 (본문 + 출처 링크 내용)
export function guideForPrompt(g, linkLimit = 2000) {
  const link = g.source_text
    ? `\n[출처 링크 내용${g.source_url ? ` - ${g.source_url}` : ""}]\n${g.source_text.slice(0, linkLimit)}`
    : "";
  return `${g.content || ""}${link}`;
}
