"use client";
// 관리자: 제재 관리 탭 — 이용 제한 목록, 해제

import { useEffect, useState } from "react";
import { C, CP8, btn, chip, fmt, adminFetch } from "./adminUi";
import { BAN_SCOPES } from "@/lib/reportReasons";

export default function BansTab({ onChanged }) {
  const [filter, setFilter] = useState("active");
  const [data, setData] = useState({ bans: [] });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  const load = async () => {
    setLoading(true); setErr(null);
    try { setData(await adminFetch("/api/admin/bans")); }
    catch (e) { setErr(e.message); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const revoke = async (b) => {
    if (!window.confirm(`${b.subject}의 이용 제한을 해제할까요?`)) return;
    try { await adminFetch("/api/admin/bans", { method: "PATCH", body: { id: b.id } }); await load(); onChanged && onChanged(); }
    catch (e) { window.alert(e.message); }
  };

  const list = data.bans.filter((b) => filter === "all" || b.active);
  const activeCount = data.bans.filter((b) => b.active).length;

  return (
    <div>
      <div style={{ display: "flex", gap: "4px", marginBottom: "12px" }}>
        <button onClick={() => setFilter("active")} style={chip(filter === "active", C.warn)}>제한 중 {activeCount}</button>
        <button onClick={() => setFilter("all")} style={chip(filter === "all")}>전체 기록 {data.bans.length}</button>
      </div>
      {data.setup_needed && (
        <div style={{ fontSize: "10px", color: C.warn, padding: "10px 12px", border: `1px solid ${C.warn}55`, marginBottom: "10px" }}>
          제재 기능을 쓰려면 Supabase에서 supabase/reports-bans.sql을 먼저 실행해 주세요.
        </div>
      )}
      {err && <div style={{ fontSize: "11px", color: C.danger, padding: "10px 0" }}>!! {err}</div>}
      {loading ? (
        <div style={{ textAlign: "center", padding: "30px", fontSize: "11px", color: C.sub }}>LOADING...</div>
      ) : list.length === 0 ? (
        <div style={{ textAlign: "center", padding: "30px", fontSize: "11px", color: C.sub, border: `1px dashed ${C.mintBd}` }}>
          {filter === "active" ? "지금 제한 중인 사용자가 없어요" : "제재 기록이 없어요"}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {list.map((b) => {
            const state = b.active ? ["제한 중", C.warn] : b.revoked_at ? ["해제됨", C.sub] : ["기간 만료", C.sub];
            return (
              <div key={b.id} style={{ background: C.bg2, border: `1px solid ${b.active ? C.warn + "55" : C.mintBd}`, clipPath: CP8, padding: "10px 12px", display: "flex", gap: "10px", alignItems: "center" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap", marginBottom: "4px" }}>
                    <span style={{ fontSize: "8px", padding: "1px 6px", border: `1px solid ${state[1]}66`, color: state[1] }}>{state[0]}</span>
                    <span style={{ fontSize: "9px", color: C.warn }}>{BAN_SCOPES[b.scope] || b.scope}</span>
                    <span style={{ fontSize: "12px", fontWeight: 600, color: C.text }}>{b.subject}</span>
                    {b.target_label && <span style={{ fontSize: "8px", color: C.sub }}>({b.target_label})</span>}
                  </div>
                  <div style={{ fontSize: "9px", color: C.sub, lineHeight: 1.7 }}>
                    {b.reason ? `사유: ${b.reason} · ` : ""}
                    {fmt(b.created_at)} ~ {b.expires_at ? fmt(b.expires_at) : "영구"}
                    {b.revoked_at ? ` · 해제 ${fmt(b.revoked_at)}` : ""}
                    {b.source_report_id ? ` · 신고 #${b.source_report_id}` : ""}
                    {!b.is_account ? " · 익명은 네트워크를 바꾸면 피할 수 있어요" : ""}
                  </div>
                </div>
                {b.active && <button onClick={() => revoke(b)} style={btn(C.mint)}>제한 해제</button>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
