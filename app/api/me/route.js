// 지금 로그인한 사용자가 관리자인지 알려줌 (마이페이지 관리자 버튼, 관리자 페이지 입장 확인용)
// - 판단은 서버에서만 (관리자 이메일 목록이 브라우저에 노출되지 않게)
import { getRequestUser } from "@/lib/authUser";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const me = await getRequestUser(req);
    return Response.json({ logged_in: !!me, is_admin: isAdmin(me) });
  } catch (e) {
    return Response.json({ logged_in: false, is_admin: false, error: e.message }, { status: 500 });
  }
}
