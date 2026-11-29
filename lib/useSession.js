"use client";

// 로그인 상태 훅 + 로그인/로그아웃/인증 헤더 헬퍼

import { useEffect, useState } from "react";
import { supabaseBrowser as sb } from "./supabaseBrowser";

// 구글 로그인에서 돌아온 주소의 ?code= 를 지워서 주소창을 깔끔하게
function cleanAuthParams() {
  const u = new URL(window.location.href);
  if (!u.searchParams.has("code")) return;
  u.searchParams.delete("code");
  window.history.replaceState(null, "", u.pathname + u.search + u.hash);
}

export function useSession() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!sb); // 로그인 기능이 꺼져 있으면 바로 준비 완료

  useEffect(() => {
    if (!sb) return;
    let alive = true;
    // getSession은 ?code= 교환이 끝날 때까지 기다려 줌
    sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setReady(true);
      cleanAuthParams();
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { session, user: session?.user ?? null, ready, enabled: !!sb };
}

export async function signInWithGoogle() {
  if (!sb) return;
  await sb.auth.signInWithOAuth({
    provider: "google",
    // 로그인 후 지금 보던 페이지로 돌아옴 (Supabase Redirect URLs에 등록돼 있어야 함)
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
}

export async function signOut() {
  if (!sb) return;
  await sb.auth.signOut();
}

// 서버 API에 "누가 요청했는지" 알려주는 헤더 (로그인 안 했으면 빈 객체)
export async function authHeader() {
  if (!sb) return {};
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
