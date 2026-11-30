// 서버 전용: 공략 수정·삭제 권한 규칙 (guides API와 비밀번호 확인 API가 함께 씀)
//
//   글 종류                          수정·삭제 가능
//   ─────────────────────────────   ──────────────────────────────
//   로그인해서 쓴 글 (user_id 있음)    그 계정 주인, 관리자
//   익명 글 + 글 비밀번호              비밀번호를 아는 사람, 관리자
//   옛 익명 글 (비밀번호 없음)          관리자만
//
// 응답에는 user_id·비밀번호 해시를 절대 내보내지 않고, 계산한 결과만 넘김

import { supabase } from "@/lib/supabase";
import { isAdmin } from "@/lib/admin";
import { verifyPassword } from "@/lib/guidePassword";

// supabase SQL을 아직 실행 안 해서 컬럼이 없는 경우 감지 → 기능을 줄여서라도 동작하게
export const isMissingColumn = (error) =>
  !!error &&
  (error.code === "42703" || error.code === "PGRST204" || /column/i.test(error.message || "")) &&
  /does not exist|could not find/i.test(error.message || "");

// 목록·단건 조회용 컬럼 (있는 컬럼까지만 단계적으로 시도)
export const BASE_COLS = "id, title, region, author, created_at, content, image_url, source_url";
const COL_STEPS = [", user_id, edit_password_hash, author_ip_hash", ", user_id, edit_password_hash", ", user_id", ""];

export async function selectWithFallback(build) {
  let last;
  for (const extra of COL_STEPS) {
    last = await build(BASE_COLS + extra);
    if (!isMissingColumn(last.error)) return last;
  }
  return last;
}

// 공략 DB 화면용 권한 — 관리자도 일반 사용자와 똑같이 계산 (관리는 관리자 페이지에서)
//   관리자의 "모든 글 수정·삭제" 권한은 서버(checkEditPermission)에 그대로 있음
export function permissionOf(guide, me) {
  const isMine = !!me && !!guide.user_id && guide.user_id === me.id;
  const hasPassword = !guide.user_id && !!guide.edit_password_hash;
  return {
    is_mine: isMine,
    is_anonymous: !guide.user_id,
    can_edit: isMine,                              // 내 계정 글 → 바로 수정·삭제
    needs_password: !isMine && hasPassword,        // 익명 글 → 글 비밀번호로 수정·삭제
  };
}

export function withPermissions(guide, me) {
  const { user_id, edit_password_hash, author_ip_hash, ...rest } = guide; // 민감한 값은 응답에서 제거
  return { ...rest, ...permissionOf({ user_id, edit_password_hash }, me) };
}

// 수정·삭제 전에 권한 확인 → 문제가 있으면 Response, 괜찮으면 null
export async function checkEditPermission(id, me, password) {
  const { data: guide, error } = await selectWithFallback((cols) =>
    supabase.from("guides").select(cols).eq("id", id).maybeSingle()
  );
  if (error) throw new Error(error.message);
  if (!guide) return Response.json({ error: "공략을 찾을 수 없어요." }, { status: 404 });

  if (isAdmin(me)) return null; // 관리자는 모든 글 (관리자 페이지에서 사용)
  const p = permissionOf(guide, me);
  if (p.can_edit) return null;

  if (guide.user_id) {
    return Response.json({ error: "작성자 본인만 수정·삭제할 수 있어요." }, { status: 403 });
  }
  if (p.needs_password) {
    if (!password) {
      return Response.json({ error: "글 비밀번호를 입력해 주세요.", needs_password: true }, { status: 401 });
    }
    if (await verifyPassword(password, guide.edit_password_hash)) return null;
    await new Promise((r) => setTimeout(r, 400)); // 비밀번호 무작위 대입을 느리게
    return Response.json({ error: "글 비밀번호가 맞지 않아요." }, { status: 403 });
  }
  return Response.json(
    { error: "이 글은 작성자를 확인할 수 없어서 관리자만 수정·삭제할 수 있어요." },
    { status: 403 }
  );
}
