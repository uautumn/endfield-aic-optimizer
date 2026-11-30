// 관리자: 이용 제한(제재) 목록 / 걸기 / 풀기
// 제재 대상은 서버가 신고·공략 기록에서 찾음 → 관리자 화면에 IP 같은 식별 정보는 내보내지 않음
import { supabase } from "@/lib/supabase";
import { requireAdmin, describeUsers, anonLabel } from "@/lib/requireAdmin";
import { isMissingTable } from "@/lib/bans";
import { BAN_SCOPES } from "@/lib/reportReasons";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const { error: denied } = await requireAdmin(req);
    if (denied) return denied;
    const { data, error } = await supabase.from("user_bans").select("*")
      .order("created_at", { ascending: false }).limit(500);
    if (error) {
      if (isMissingTable(error)) return Response.json({ bans: [], setup_needed: true });
      throw new Error(error.message);
    }
    const names = await describeUsers([...data.map((b) => b.user_id), ...data.map((b) => b.created_by)]);
    const now = Date.now();
    const bans = data.map((b) => ({
      id: b.id, scope: b.scope, reason: b.reason, target_label: b.target_label,
      subject: b.user_id ? names[b.user_id] : anonLabel(b.ip_hash),
      is_account: !!b.user_id,
      created_at: b.created_at, created_by: b.created_by ? names[b.created_by] : null,
      expires_at: b.expires_at, revoked_at: b.revoked_at, source_report_id: b.source_report_id,
      active: !b.revoked_at && (!b.expires_at || new Date(b.expires_at).getTime() > now),
    }));
    return Response.json({ bans });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { me, error: denied } = await requireAdmin(req);
    if (denied) return denied;
    const { target, report_id, guide_id, scope, days, reason } = await req.json();
    if (!BAN_SCOPES[scope]) return Response.json({ error: "제한할 기능을 골라 주세요." }, { status: 400 });
    if (!["author", "reporter"].includes(target)) return Response.json({ error: "제재 대상을 골라 주세요." }, { status: 400 });

    let report = null;
    if (report_id) {
      const { data, error } = await supabase.from("guide_reports").select("*").eq("id", report_id).maybeSingle();
      if (error) throw new Error(error.message);
      report = data;
      if (!report) return Response.json({ error: "신고를 찾을 수 없어요." }, { status: 404 });
    }

    let subject = null;
    if (target === "reporter") {
      if (!report) return Response.json({ error: "신고자를 찾을 수 없어요." }, { status: 400 });
      subject = { user_id: report.reporter_user_id, ip_hash: report.reporter_user_id ? null : report.reporter_ip_hash };
    } else {
      const gid = guide_id ?? report?.guide_id;
      const { data: g, error } = await supabase.from("guides").select("id, user_id, author_ip_hash").eq("id", gid).maybeSingle();
      if (error && !isMissingTable(error)) throw new Error(error.message);
      if (!g) return Response.json({ error: "글이 이미 지워져서 작성자를 찾을 수 없어요." }, { status: 404 });
      subject = { user_id: g.user_id, ip_hash: g.user_id ? null : g.author_ip_hash };
    }
    if (!subject.user_id && !subject.ip_hash) {
      return Response.json({ error: "식별 정보가 없어서 제재할 수 없어요. (예전 익명 글이거나 자동 수집 글)" }, { status: 400 });
    }
    if (subject.user_id && subject.user_id === me.id) {
      return Response.json({ error: "내 계정은 제재할 수 없어요." }, { status: 400 });
    }

    const expires_at = days ? new Date(Date.now() + Number(days) * 24 * 60 * 60 * 1000).toISOString() : null;
    const { error } = await supabase.from("user_bans").insert({
      ...subject, scope, reason: reason?.trim() || null,
      target_label: target === "author" ? "글 작성자" : "신고자",
      source_report_id: report?.id ?? null, created_by: me.id, expires_at,
    });
    if (error) {
      if (isMissingTable(error)) return Response.json({ error: "제재 기능을 쓰려면 reports-bans.sql을 먼저 실행해 주세요." }, { status: 503 });
      throw new Error(error.message);
    }
    return Response.json({ success: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const { error: denied } = await requireAdmin(req);
    if (denied) return denied;
    const { id } = await req.json();
    if (!id) return Response.json({ error: "풀 제재를 골라 주세요." }, { status: 400 });
    const { error } = await supabase.from("user_bans").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    if (error) throw new Error(error.message);
    return Response.json({ success: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
