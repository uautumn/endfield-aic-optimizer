// 관리자: 공략 전체 관리 (목록·필터·검색, 여러 개 삭제)
// 수정은 기존 PUT /api/guides 사용 (관리자는 모든 글 수정 가능)
import { supabase } from "@/lib/supabase";
import { requireAdmin, describeUsers, anonLabel } from "@/lib/requireAdmin";
import { selectWithFallback } from "@/lib/guidePermissions";
import { isMissingTable } from "@/lib/bans";

export const dynamic = "force-dynamic";

const kindOf = (g) =>
  (g.author || "").startsWith("[자동수집]") ? "crawled"
    : g.user_id ? "account"
    : g.edit_password_hash ? "anon"
    : "legacy";

async function pendingReportCounts() {
  const { data, error } = await supabase.from("guide_reports").select("guide_id").eq("status", "pending");
  if (error) { if (isMissingTable(error)) return {}; throw new Error(error.message); }
  const counts = {};
  (data || []).forEach((r) => { counts[r.guide_id] = (counts[r.guide_id] || 0) + 1; });
  return counts;
}

export async function GET(req) {
  try {
    const { error: denied } = await requireAdmin(req);
    if (denied) return denied;
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get("kind") || "all";
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const { data, error } = await selectWithFallback((cols) =>
      supabase.from("guides").select(cols).order("created_at", { ascending: false }).limit(1000)
    );
    if (error) throw new Error(error.message);
    const reports = await pendingReportCounts();
    const names = await describeUsers((data || []).map((g) => g.user_id));

    const all = (data || []).map((g) => ({
      id: g.id, title: g.title, region: g.region, author: g.author, created_at: g.created_at,
      content: g.content, image_url: g.image_url, source_url: g.source_url,
      kind: kindOf(g),
      writer: g.user_id ? names[g.user_id] : kindOf(g) === "crawled" ? "자동 수집" : anonLabel(g.author_ip_hash),
      report_count: reports[String(g.id)] || 0,
      can_ban_author: !!(g.user_id || g.author_ip_hash),
    }));
    const counts = { all: all.length, account: 0, anon: 0, legacy: 0, crawled: 0, reported: 0 };
    all.forEach((g) => { counts[g.kind]++; if (g.report_count) counts.reported++; });

    const guides = all.filter((g) =>
      (kind === "all" || (kind === "reported" ? g.report_count > 0 : g.kind === kind)) &&
      (!q || `${g.title}\n${g.content}\n${g.author}`.toLowerCase().includes(q))
    );
    return Response.json({ guides, counts });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { me, error: denied } = await requireAdmin(req);
    if (denied) return denied;
    const { action, ids } = await req.json();
    if (action !== "delete" || !Array.isArray(ids) || !ids.length) {
      return Response.json({ error: "삭제할 공략을 골라 주세요." }, { status: 400 });
    }
    const { error } = await supabase.from("guides").delete().in("id", ids);
    if (error) throw new Error(error.message);

    // 지운 글에 걸려 있던 대기 중 신고는 "처리됨"으로
    const { error: rErr } = await supabase.from("guide_reports")
      .update({ status: "resolved", admin_note: "관리자가 글 삭제", handled_at: new Date().toISOString(), handled_by: me.id })
      .in("guide_id", ids.map(String)).eq("status", "pending");
    if (rErr && !isMissingTable(rErr)) throw new Error(rErr.message);

    return Response.json({ success: true, deleted: ids.length });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
