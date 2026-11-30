"use client";
// 관리자 페이지 공용: 색, 버튼 스타일, 관리자 API 호출, 제재 대화상자

import { useState } from "react";
import { authHeader } from "@/lib/useSession";
import { BAN_SCOPES, BAN_DURATIONS } from "@/lib/reportReasons";

export const C = {
  mint: "#1ec8a0", mintBd: "#1ec8a044",
  bg: "#03080f", bg2: "#071220",
  line: "#1ec8a028", text: "#c8e8e0",
  sub: "#4a7a6e", dim: "#1a3830",
  warn: "#FF8A3D", danger: "#ff6666", ok: "#4ecb80", yellow: "#E8D800",
};
export const CP8 = "polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,8px 100%,0 calc(100% - 8px))";

export const btn = (color = C.mint, { solid = false, small = true } = {}) => ({
  fontSize: small ? "9px" : "10px",
  padding: small ? "4px 9px" : "8px 12px",
  border: `1px solid ${color}66`,
  background: solid ? `${color}1f` : "transparent",
  color,
  cursor: "pointer",
  fontFamily: "monospace",
  letterSpacing: "0.04em",
  whiteSpace: "nowrap",
});

export const chip = (active, color = C.mint) => ({
  padding: "4px 10px",
  border: `1px solid ${active ? color + "aa" : C.mintBd}`,
  background: active ? color + "18" : "transparent",
  color: active ? color : C.sub,
  fontSize: "10px",
  cursor: "pointer",
  fontFamily: "monospace",
  clipPath: CP8,
});

export const inputStyle = {
  width: "100%", background: C.bg, border: `1px solid ${C.mintBd}`, color: C.text,
  fontSize: "11px", padding: "8px 10px", fontFamily: "monospace", outline: "none",
};

export const fmt = (iso) => (iso ? new Date(iso).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }) : "-");

// 관리자 API 호출 (로그인 토큰 자동 첨부, 실패하면 오류 메시지로 throw)
export async function adminFetch(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(await authHeader()) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data;
}

// 제재 대화상자 — target: "author" | "reporter", 대상 이름은 표시용
export function BanDialog({ open, target, subject, reportId, guideId, onClose, onDone }) {
  const [scope, setScope] = useState(target === "reporter" ? "report" : "post");
  const [days, setDays] = useState(7);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (!open) return null;

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      await adminFetch("/api/admin/bans", {
        method: "POST",
        body: { target, report_id: reportId ?? null, guide_id: guideId ?? null, scope, days, reason },
      });
      onDone && onDone();
      onClose();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="이용 제한"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 9500, background: "rgba(2,4,8,0.7)", display: "grid", placeItems: "center", padding: "16px" }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ width: "min(420px, 100%)", background: C.bg2, border: `1px solid ${C.warn}66`, padding: "18px", fontFamily: "monospace", color: C.text }}>
        <div style={{ fontSize: "9px", color: C.warn, letterSpacing: "0.16em", marginBottom: "6px" }}>// SANCTION</div>
        <div style={{ fontSize: "14px", fontWeight: "bold", marginBottom: "4px" }}>
          {target === "author" ? "글 작성자" : "신고자"} 이용 제한
        </div>
        <div style={{ fontSize: "10px", color: C.sub, marginBottom: "14px" }}>대상: {subject || "-"}</div>

        <div style={{ fontSize: "9px", color: C.sub, marginBottom: "6px" }}>제한할 기능</div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "12px" }}>
          {Object.entries(BAN_SCOPES).map(([k, label]) => (
            <button key={k} onClick={() => setScope(k)} style={chip(scope === k, C.warn)}>{label}</button>
          ))}
        </div>
        <div style={{ fontSize: "9px", color: C.sub, marginBottom: "6px" }}>기간</div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "12px" }}>
          {BAN_DURATIONS.map((d) => (
            <button key={d.label} onClick={() => setDays(d.days)} style={chip(days === d.days, C.warn)}>{d.label}</button>
          ))}
        </div>
        <div style={{ fontSize: "9px", color: C.sub, marginBottom: "6px" }}>사유 (제한된 사용자에게 보여요)</div>
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={100}
          placeholder="예: 허위 신고 반복, 광고 글 게시" style={{ ...inputStyle, marginBottom: "12px" }} />
        {err && <div style={{ fontSize: "10px", color: C.danger, marginBottom: "10px" }}>!! {err}</div>}
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button onClick={onClose} style={btn(C.sub, { small: false })}>취소</button>
          <button onClick={submit} disabled={busy} style={btn(C.warn, { solid: true, small: false })}>
            {busy ? "처리 중..." : "제한하기"}
          </button>
        </div>
      </div>
    </div>
  );
}
