// 서버 전용: 관리자 API 공통 입구 — 관리자 로그인이 아니면 401/403
import { getRequestUser } from "@/lib/authUser";
import { isAdmin } from "@/lib/admin";
import { supabase } from "@/lib/supabase";

export async function requireAdmin(req) {
  const me = await getRequestUser(req);
  if (!me) return { error: Response.json({ error: "관리자 계정으로 로그인해 주세요." }, { status: 401 }) };
  if (!isAdmin(me)) return { error: Response.json({ error: "관리자만 할 수 있어요." }, { status: 403 }) };
  return { me };
}

// 계정 id → 화면 표시용 이름 (관리자 화면 전용). 여러 개를 한 번에, 실패하면 짧은 id로
export async function describeUsers(ids) {
  const out = {};
  await Promise.all([...new Set(ids.filter(Boolean))].map(async (id) => {
    try {
      const { data } = await supabase.auth.admin.getUserById(id);
      const u = data?.user;
      out[id] = u ? `${u.user_metadata?.full_name || u.user_metadata?.name || "이름 없음"} (${u.email})` : `계정 #${id.slice(0, 6)}`;
    } catch {
      out[id] = `계정 #${id.slice(0, 6)}`;
    }
  }));
  return out;
}

export const anonLabel = (ipHash) => (ipHash ? `익명 #${ipHash.slice(0, 6)}` : "익명 (식별 정보 없음)");
