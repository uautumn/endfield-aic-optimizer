// 서버 전용: 익명 공략 글 비밀번호 해시/검증
// - 원문은 저장하지 않고 scrypt 해시만 저장 → DB가 유출돼도 비밀번호 원문은 알 수 없음
// - 저장 형식: "scrypt$<salt hex>$<hash hex>"

import { scrypt, randomBytes, timingSafeEqual } from "crypto";

const KEYLEN = 32;
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 64;

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEYLEN, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export function validatePassword(password) {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) {
    return `글 비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`;
  }
  if (password.length > PASSWORD_MAX) {
    return `글 비밀번호는 ${PASSWORD_MAX}자 이하로 정해 주세요.`;
  }
  return null;
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || !password || typeof stored !== "string") return false;
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const key = await scryptAsync(password, Buffer.from(saltHex, "hex"));
  return key.length === expected.length && timingSafeEqual(key, expected); // 시간차 공격 방지
}
