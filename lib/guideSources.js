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

// 공장 분석 때 공략 이미지를 Claude에게 직접 보여 주기 위한 이미지 블록 만들기
// - 우리 Supabase Storage에 올라간 이미지만 (다른 주소는 가져오지 않음)
// - 최대 max장, 장당 3.5MB 이하, 5초 안에 못 받으면 건너뜀 (실패해도 분석은 계속)
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const MAX_IMAGE_BYTES = 3_500_000;

export async function loadGuideImageBlocks(guides, max = 3) {
  let storageHost = null;
  try { storageHost = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host; } catch { return []; }
  const targets = (guides || [])
    .filter((g) => {
      try { return g.image_url && new URL(g.image_url).host === storageHost; } catch { return false; }
    })
    .slice(0, max);

  const loaded = await Promise.all(targets.map(async (g) => {
    try {
      const res = await fetch(g.image_url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!IMAGE_TYPES.includes(type)) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_IMAGE_BYTES) return null;
      return [
        { type: "text", text: `[참고 공략 이미지] ${g.title}` },
        { type: "image", source: { type: "base64", media_type: type, data: buf.toString("base64") } },
      ];
    } catch {
      return null;
    }
  }));
  return loaded.filter(Boolean).flat();
}
