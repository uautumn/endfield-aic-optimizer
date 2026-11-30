"use client";
// 관리자: 신고 관리 탭 — 신고 목록, 신고된 글 보기, 처리(글 삭제·유지)·기각, 작성자/신고자 제재

import { useEffect, useState } from "react";
import { C, CP8, btn, chip, fmt, adminFetch, BanDialog } from "./adminUi";
import { REPORT_REASONS } from "@/lib/reportReasons";

const STATUS = [
  ["pending", "대기 중", C.danger],
  ["resolved", "처리됨", C.ok],
  ["dismissed", "기각", C.sub],
  ["all", "전체", C.mint],
];
const STATUS_LABEL = { pending: "대기 중", resolved: "처리됨", dismissed: "기각" };

export default function ReportsTab({ onChanged }) {
  const [status, setStatus] = useState("pending");
  const [data, setData] = useState({ reports: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [ban, setBan] = useState(null); // { target, reportId, subject }
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true); setErr(null);
    try { setData(await adminFetch(`/api/admin/reports?status=${status}`)); }
    catch (e) { setErr(e.message); }
    setLoading(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [status]);

  const act = async (r, next, deleteGuide = false) => {
    if (deleteGuide && !window.confirm(`"${r.guide_title}" 글을 삭제하고 이 글에 대한 신고를 모두 처리할까요?`)) return;
    setBusy(true);
    try {
      await adminFetch("/api/admin/reports", { method: "PATCH", body: { ids: [r.id], status: next, delete_guide: deleteGuide } });
      await load(); onChanged && onChanged();
    } catch (e) { window.alert(e.message); }
    setBusy(false);
  };

  return (
    <div>
      <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginBottom: "12px" }}>
        {STATUS.map(([k, label, color]) => (
          <button key={k} onClick={() => setStatus(k)} style={chip(status === k, color)}>
            {label} {data.counts?.[k] ?? ""}
          </button>
        ))}
      </div>

      {data.setup_needed && (
        <div style={{ fontSize: "10px", color: C.warn, padding: "10px 12px", border: `1px solid ${C.warn}55`, marginBottom: "10px" }}>
          신고 기능을 쓰려면 Supabase에서 supabase/reports-bans.sql을 먼저 실행해 주세요.
        </div>
      )}
      {err && <div style={{ fontSize: "11px", color: C.danger, padding: "10px 0" }}>!! {err}</div>}
      {loading ? (
        <div style={{ textAlign: "center", padding: "30px", fontSize: "11px", color: C.sub }}>LOADING...</div>
      ) : data.reports.length === 0 ? (
        <div style={{ textAlign: "center", padding: "30px", fontSize: "11px", color: C.sub, border: `1px dashed ${C.mintBd}` }}>
          {status === "pending" ? "처리할 신고가 없어요 ✓" : "신고가 없어요"}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {data.reports.map((r) => {
            const isOpen = openId === r.id;
            return (
              <div key={r.id} style={{ background: C.bg2, border: `1px solid ${r.status === "pending" ? C.danger + "55" : C.mintBd}`, clipPath: CP8, padding: "10px 12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" }}>
                  <span style={{ fontSize: "9px", padding: "1px 7px", background: C.danger + "22", color: C.danger }}>{REPORT_REASONS[r.reason] || r.reason}</span>
                  <span style={{ fontSize: "8px", color: r.status === "pending" ? C.danger : r.status === "resolved" ? C.ok : C.sub }}>{STATUS_LABEL[r.status]}</span>
                  {r.same_guide_pending > 1 && <span style={{ fontSize: "8px", color: C.warn }}>· 같은 글 신고 {r.same_guide_pending}건</span>}
                  <span style={{ fontSize: "9px", color: C.sub, marginLeft: "auto" }}>{fmt(r.created_at)}</span>
                </div>

                <div onClick={() => setOpenId(isOpen ? null : r.id)} style={{ cursor: "pointer", marginBottom: "6px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: r.guide ? C.text : C.sub }}>
                    {r.guide_title || "(제목 없음)"} {!r.guide && <span style={{ fontSize: "9px", fontWeight: "normal" }}>(삭제된 글)</span>} <span style={{ fontSize: "9px", color: C.sub }}>{isOpen ? "▲" : "▼ 글 보기"}</span>
                  </div>
                  {r.guide && <div style={{ fontSize: "9px", color: C.sub }}>작성: {r.guide.author || "익명"} · {r.guide.writer}</div>}
                </div>
                {isOpen && r.guide && (
                  <p style={{ margin: "0 0 8px", padding: "8px 10px", background: C.bg, fontSize: "11px", lineHeight: 1.8, whiteSpace: "pre-wrap", maxHeight: "220px", overflowY: "auto", color: C.text }}>
                    {r.guide.content}
                  </p>
                )}

                <div style={{ fontSize: "10px", color: C.text, padding: "6px 10px", borderLeft: `2px solid ${C.danger}66`, marginBottom: "8px", lineHeight: 1.7 }}>
                  <div style={{ fontSize: "9px", color: C.sub }}>신고자: {r.reporter}</div>
                  {r.detail || <span style={{ color: C.sub }}>(상세 내용 없음)</span>}
                </div>

                {r.status !== "pending" && (
                  <div style={{ fontSize: "9px", color: C.sub, marginBottom: "8px" }}>
                    {STATUS_LABEL[r.status]} · {fmt(r.handled_at)}{r.handled_by ? ` · ${r.handled_by}` : ""}{r.admin_note ? ` · ${r.admin_note}` : ""}
                  </div>
                )}

                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  {r.status === "pending" ? (<>
                    {r.guide && <button disabled={busy} onClick={() => act(r, "resolved", true)} style={btn(C.danger, { solid: true })}>글 삭제하고 처리</button>}
                    <button disabled={busy} onClick={() => act(r, "resolved")} style={btn(C.ok)}>처리 완료 (글 유지)</button>
                    <button disabled={busy} onClick={() => act(r, "dismissed")} style={btn(C.sub)}>기각</button>
                  </>) : (
                    <button disabled={busy} onClick={() => act(r, "pending")} style={btn(C.sub)}>대기로 되돌리기</button>
                  )}
                  <span style={{ flex: 1 }} />
                  {r.guide?.can_ban_author && (
                    <button onClick={() => setBan({ target: "author", reportId: r.id, subject: r.guide.writer })} style={btn(C.warn)}>작성자 제재</button>
                  )}
                  {r.can_ban_reporter && (
                    <button onClick={() => setBan({ target: "reporter", reportId: r.id, subject: r.reporter })} style={btn(C.warn)}>신고자 제재</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BanDialog key={ban ? `${ban.target}-${ban.reportId}` : "none"} open={!!ban} target={ban?.target} subject={ban?.subject} reportId={ban?.reportId}
        onClose={() => setBan(null)} onDone={() => { window.alert("이용 제한을 걸었어요. 제재 관리 탭에서 확인할 수 있어요."); onChanged && onChanged(); }} />
    </div>
  );
}
