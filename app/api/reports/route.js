// 공략 신고 접수
// - 로그인 안 해도 신고 가능 (익명은 IP 해시로 구분)
// - 같은 사람이 같은 글은 한 번만, 1시간에 최대 10건
// - 신고 금지 제재 중이면 막음
import { supabase } from "@/lib/supabase";
import { getRequestUser } from "@/lib/authUser";
import { ipHash } from "@/lib/clientIp";
import { findActiveBan, banResponse, isMissingTable } from "@/lib/bans";
import { REPORT_REASONS } from "@/lib/reportReasons";

const HOURLY_LIMIT = 10;

export async function POST(req) {
  try {
    const { guide_id, reason, detail } = await req.json();
    if (!guide_id) return Response.json({ error: "신고할 공략을 찾을 수 없어요." }, { status: 400 });
    if (!REPORT_REASONS[reason]) return Response.json({ error: "신고 사유를 골라 주세요." }, { status: 400 });
    const text = typeof detail === "string" ? detail.trim().slice(0, 500) : "";
    if (reason === "other" && !text) return Response.json({ error: "기타를 골랐다면 내용을 적어 주세요." }, { status: 400 });

    const me = await getRequestUser(req);
    const ip = ipHash(req);

    const banned = banResponse(await findActiveBan({ userId: me?.id, ipHash: me ? null : ip }, "report"), "report");
    if (banned) return banned;

    // 공략이 실제로 있는지 + 내 글인지 확인
    const { data: guide, error: gErr } = await supabase
      .from("guides").select("id, title, user_id").eq("id", guide_id).maybeSingle();
    if (gErr && !isMissingTable(gErr)) throw new Error(gErr.message);
    if (!guide) return Response.json({ error: "신고할 공략을 찾을 수 없어요." }, { status: 404 });
    if (me && guide.user_id && guide.user_id === me.id) {
      return Response.json({ error: "내가 쓴 글은 신고할 수 없어요." }, { status: 400 });
    }

    const reporterKey = me ? `u:${me.id}` : `ip:${ip}`;

    // 짧은 시간에 너무 많이 신고하는 것 막기
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: recent, error: rErr } = await supabase
      .from("guide_reports").select("id").eq("reporter_key", reporterKey).gt("created_at", since);
    if (rErr) {
      if (isMissingTable(rErr)) return Response.json({ error: "신고 기능을 준비 중이에요." }, { status: 503 });
      throw new Error(rErr.message);
    }
    if ((recent?.length || 0) >= HOURLY_LIMIT) {
      return Response.json({ error: "신고가 너무 많아요. 잠시 후 다시 시도해 주세요." }, { status: 429 });
    }

    const { error } = await supabase.from("guide_reports").insert({
      guide_id: String(guide.id),
      guide_title: guide.title,
      reason,
      detail: text || null,
      reporter_user_id: me?.id ?? null,
      reporter_ip_hash: me ? null : ip,
      reporter_key: reporterKey,
    });
    if (error) {
      if (error.code === "23505") return Response.json({ error: "이미 신고한 글이에요." }, { status: 409 });
      if (isMissingTable(error)) return Response.json({ error: "신고 기능을 준비 중이에요." }, { status: 503 });
      throw new Error(error.message);
    }
    return Response.json({ success: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
