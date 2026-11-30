// 서버 전용: 로그인 안 한 사용자를 구분하기 위한 IP 해시
// - IP 원문은 어디에도 저장하지 않고, 되돌릴 수 없는 해시로만 씀
// - 같은 IP는 항상 같은 값 → 익명 신고 중복 방지, 익명 사용자 이용 제한에 사용
// - 한계: 네트워크를 바꾸면(와이파이 ↔ LTE 등) 다른 사람으로 보임
// - 솔트: 환경 변수 IP_HASH_SALT (권장), 없으면 서버 비밀키로 대신함

import { createHash } from "crypto";

export function getClientIp(req) {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

export function ipHash(req) {
  const salt = process.env.IP_HASH_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || "aic-optimizer";
  return createHash("sha256").update(`${salt}:${getClientIp(req)}`).digest("hex").slice(0, 32);
}
