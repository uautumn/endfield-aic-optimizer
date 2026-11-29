// 서버 전용: 요청의 Authorization 헤더(Bearer 토큰)로 로그인한 사용자를 확인
// - 토큰은 Supabase가 직접 검증하므로 위조된 토큰은 null
// - 로그인하지 않은 요청도 null (공략 목록 보기처럼 로그인 없이 되는 기능은 그대로 동작)

import { supabase } from "@/lib/supabase";

export async function getRequestUser(req) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}
