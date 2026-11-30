// 사이트 주소 한 곳에서 관리 (주소가 바뀌면 여기만, 또는 Vercel 환경변수 NEXT_PUBLIC_SITE_URL만 바꾸면 됨)
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://endfield-aic-optimizer.vercel.app").replace(/\/+$/, "");
