"use client";

// 브라우저 전용 Supabase 클라이언트 (로그인·내 진행 상황 저장용)
// - 공개 키(anon/publishable key)만 사용. 모든 권한을 가진 SUPABASE_SERVICE_ROLE_KEY는 절대 여기서 쓰면 안 됨
// - 데이터 보호는 Supabase RLS(본인 행만 접근)로 함 → supabase/login-setup.sql
// - 환경 변수가 없거나 잘못됐으면 null → 로그인 기능만 꺼지고 사이트는 지금처럼 동작
//   (예: .env.local에 "여기에_..._입력" 같은 템플릿 문구가 남아 있어도 페이지가 멈추지 않게)

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function makeClient() {
  if (!url || !anonKey) return null;
  if (!isHttpUrl(url)) {
    console.warn("[로그인 비활성화] NEXT_PUBLIC_SUPABASE_URL이 올바른 주소가 아니에요. .env.local 또는 Vercel 환경 변수를 확인하세요.");
    return null;
  }
  try {
    return createClient(url, anonKey, {
      auth: {
        flowType: "pkce",          // 구글 로그인 후 ?code= 로 돌아오면 자동으로 세션 교환
        persistSession: true,      // 새로고침해도 로그인 유지
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: "aic-auth",
      },
    });
  } catch (e) {
    console.warn("[로그인 비활성화] Supabase 클라이언트를 만들지 못했어요:", e.message);
    return null;
  }
}

export const supabaseBrowser = makeClient();
