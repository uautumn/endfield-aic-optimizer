// 서버 전용: 관리자 확인
// - 관리자는 모든 공략을 수정·삭제할 수 있음 (스팸 정리, 비밀번호 없는 옛 익명 글 관리)
// - 환경 변수 ADMIN_EMAILS에 쉼표로 여러 개 지정 가능 (예: "a@gmail.com,b@gmail.com")
//   설정하지 않으면 사이트 운영자 이메일이 기본 관리자
// - 이메일은 Supabase가 Google 로그인으로 확인한 값만 사용 (위조 불가)

const DEFAULT_ADMIN = "kjwxg7518@gmail.com";

export function isAdmin(user) {
  if (!user?.email) return false;
  const list = (process.env.ADMIN_EMAILS || DEFAULT_ADMIN)
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(user.email.toLowerCase());
}
