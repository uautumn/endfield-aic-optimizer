// 익명 글 비밀번호 확인 (수정 화면을 열기 전에 먼저 확인해서, 다 고친 뒤에 틀리는 일이 없게)
import { getRequestUser } from "@/lib/authUser";
import { checkEditPermission } from "@/lib/guidePermissions";

export async function POST(req) {
  try {
    const { id, password } = await req.json();
    if (!id) return Response.json({ error: "id가 필요해요." }, { status: 400 });
    const me = await getRequestUser(req);
    const denied = await checkEditPermission(id, me, password);
    if (denied) return denied;
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
