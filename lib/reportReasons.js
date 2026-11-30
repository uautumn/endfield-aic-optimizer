// 신고 사유 (서버·화면 공용)
export const REPORT_REASONS = {
  spam: "스팸·광고",
  abuse: "욕설·비방",
  wrong_info: "잘못된 정보",
  copyright: "저작권 침해",
  privacy: "개인정보 노출",
  other: "기타",
};

// 제재 범위·기간 (관리자 화면 공용)
export const BAN_SCOPES = { post: "글 작성 금지", report: "신고 금지", all: "글 작성·신고 금지" };
export const BAN_DURATIONS = [
  { days: 1, label: "1일" },
  { days: 7, label: "7일" },
  { days: 30, label: "30일" },
  { days: null, label: "영구" },
];
