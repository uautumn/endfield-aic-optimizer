// 서버 전용: 검색된 공략에 출처 링크 본문(source_text)을 붙여 줌
// search_guides 함수는 source_text를 돌려주지 않으므로 id로 한 번 더 가져옴
// source_text 컬럼이 아직 없으면(SQL 미실행) 그냥 원래 결과를 돌려줌

import { supabase } from "@/lib/supabase";

export async function attachSourceText(rows) {
  const ids = (rows || []).map((r) => r.id).filter((id) => id != null);
  if (!ids.length) return rows || [];
  const { data, error } = await supabase.from("guides").select("id, source_text").in("id", ids);
  if (error || !data) return rows;
  const byId = Object.fromEntries(data.map((g) => [String(g.id), g.source_text]));
  return rows.map((r) => ({ ...r, source_text: byId[String(r.id)] || null }));
}

// AI 프롬프트에 넣을 한 공략분 텍스트 (본문 + 출처 링크 내용)
export function guideForPrompt(g, linkLimit = 2000) {
  const link = g.source_text
    ? `\n[출처 링크 내용${g.source_url ? ` - ${g.source_url}` : ""}]\n${g.source_text.slice(0, linkLimit)}`
    : "";
  return `${g.content || ""}${link}`;
}
