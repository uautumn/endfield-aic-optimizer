// 관리자: 신고 목록 / 처리(처리 완료·기각, 글 삭제와 함께 처리)
import { supabase } from "@/lib/supabase";
import { requireAdmin, describeUsers, anonLabel } from "@/lib/requireAdmin";
import { isMissingTable } from "@/lib/bans";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const { error: denied } = await requireAdmin(req);
    if (denied) return denied;
    const status = new URL(req.url).searchParams.get("status") || "pending";

    const { data: rows, error } = await supabase.from("guide_reports").select("*")
      .order("created_at", { ascending: false }).limit(500);
    if (error) {
      if (isMissingTable(error)) return Response.json({ reports: [], counts: {}, setup_needed: true });
      throw new Error(error.message);
    }
    const counts = { pending: 0, resolved: 0, dismissed: 0, all: rows.length };
    rows.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
    const list = status === "all" ? rows : rows.filter((r) => r.status === status);

    // 신고된 글 (지워졌으면 null)
    const guideIds = [...new Set(list.map((r) => r.guide_id))];
    let guides = {};
    if (guideIds.length) {
      const { data: gs, error: gErr } = await supabase.from("guides")
        .select("id, title, content, region, author, created_at, user_id, author_ip_hash").in("id", guideIds);
      if (gErr && !isMissingTable(gErr)) throw new Error(gErr.message);
      (gs || []).forEach((g) => { guides[String(g.id)] = g; });
    }
    const names = await describeUsers([
      ...list.map((r) => r.reporter_user_id),
      ...Object.values(guides).map((g) => g.user_id),
      ...list.map((r) => r.handled_by),
    ]);
    const pendingPerGuide = {};
    rows.filter((r) => r.status === "pending").forEach((r) => { pendingPerGuide[r.guide_id] = (pendingPerGuide[r.guide_id] || 0) + 1; });

    const reports = list.map((r) => {
      const g = guides[r.guide_id];
      return {
        id: r.id, status: r.status, reason: r.reason, detail: r.detail, created_at: r.created_at,
        admin_note: r.admin_note, handled_at: r.handled_at, handled_by: r.handled_by ? names[r.handled_by] : null,
        reporter: r.reporter_user_id ? names[r.reporter_user_id] : anonLabel(r.reporter_ip_hash),
        can_ban_reporter: !!(r.reporter_user_id || r.reporter_ip_hash),
        guide_id: r.guide_id,
        guide: g ? {
          title: g.title, content: g.content, region: g.region, author: g.author, created_at: g.created_at,
          writer: g.user_id ? names[g.user_id] : (g.author || "").startsWith("[자동수집]") ? "자동 수집" : anonLabel(g.author_ip_hash),
          can_ban_author: !!(g.user_id || g.author_ip_hash),
        } : null,
        guide_title: g?.title || r.guide_title,
        same_guide_pending: pendingPerGuide[r.guide_id] || 0,
      };
    });
    return Response.json({ reports, counts });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const { me, error: denied } = await requireAdmin(req);
    if (denied) return denied;
    const { ids, status, note, delete_guide } = await req.json();
    if (!Array.isArray(ids) || !ids.length || !["resolved", "dismissed", "pending"].includes(status)) {
      return Response.json({ error: "처리할 신고와 상태를 확인해 주세요." }, { status: 400 });
    }
    const now = new Date().toISOString();
    const handled = status === "pending"
      ? { status, admin_note: null, handled_at: null, handled_by: null }
      : { status, admin_note: note || null, handled_at: now, handled_by: me.id };

    if (delete_guide) {
      const { data: rs, error: e1 } = await supabase.from("guide_reports").select("guide_id").in("id", ids);
      if (e1) throw new Error(e1.message);
      const gids = [...new Set((rs || []).map((r) => r.guide_id))];
      if (gids.length) {
        const { error: e2 } = await supabase.from("guides").delete().in("id", gids);
        if (e2) throw new Error(e2.message);
        // 같은 글에 대한 다른 대기 중 신고도 함께 처리
        const { error: e3 } = await supabase.from("guide_reports")
          .update({ status: "resolved", admin_note: note || "신고된 글 삭제", handled_at: now, handled_by: me.id })
          .in("guide_id", gids).eq("status", "pending");
        if (e3) throw new Error(e3.message);
      }
    }
    const { error } = await supabase.from("guide_reports").update(handled).in("id", ids);
    if (error) throw new Error(error.message);
    return Response.json({ success: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
