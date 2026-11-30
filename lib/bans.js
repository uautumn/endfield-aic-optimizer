// 서버 전용: 이용 제한(제재) 확인
// scope: "post"(글 작성·수정 금지) / "report"(신고 금지) / "all"(둘 다)

import { supabase } from "@/lib/supabase";

// SQL을 아직 실행 안 해서 테이블·컬럼이 없을 때 감지 → 기능만 꺼지고 사이트는 동작
export const isMissingTable = (error) =>
  !!error &&
  (error.code === "42P01" || error.code === "PGRST205" || error.code === "42703" || error.code === "PGRST204" ||
    /does not exist|could not find the table|could not find/i.test(error.message || ""));

export const SCOPE_LABEL = { post: "글 작성", report: "신고", all: "글 작성·신고" };

// 지금 유효한 제재 하나를 찾아서 돌려줌 (없으면 null)
//   action: "post" 또는 "report"
export async function findActiveBan({ userId, ipHash }, action) {
  const filters = [];
  if (userId) filters.push(`user_id.eq.${userId}`);
  if (ipHash) filters.push(`ip_hash.eq.${ipHash}`);
  if (!filters.length) return null;

  const { data, error } = await supabase
    .from("user_bans")
    .select("id, scope, reason, expires_at, revoked_at")
    .or(filters.join(","));
  if (error) {
    if (isMissingTable(error)) return null;
    throw new Error(error.message);
  }
  const now = Date.now();
  return (data || []).find((b) =>
    !b.revoked_at &&
    (!b.expires_at || new Date(b.expires_at).getTime() > now) &&
    (b.scope === "all" || b.scope === action)
  ) || null;
}

// 제재 중일 때 돌려줄 응답 (괜찮으면 null)
export function banResponse(ban, action) {
  if (!ban) return null;
  const until = ban.expires_at
    ? `${new Date(ban.expires_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}까지`
    : "영구적으로";
  const what = action === "report" ? "신고" : "공략 작성·수정";
  return Response.json(
    { error: `${what} 기능이 ${until} 제한된 상태예요.${ban.reason ? ` (사유: ${ban.reason})` : ""} 문의는 마이페이지의 문의하기로 보내 주세요.`, banned: true },
    { status: 403 }
  );
}
