"use client";
// 관리자: 공략 관리 탭 — 전체 글 목록, 종류 필터, 검색, 펼쳐 보기, 수정, 삭제, 여러 개 삭제, 작성자 제재

import { useEffect, useState } from "react";
import { C, CP8, btn, chip, inputStyle, fmt, adminFetch, BanDialog } from "./adminUi";

const KINDS = [
  ["all", "전체"],
  ["account", "계정 글"],
  ["anon", "익명 글"],
  ["legacy", "예전 익명"],
  ["crawled", "자동 수집"],
  ["reported", "신고됨"],
];
const KIND_BADGE = {
  account: ["계정", C.yellow],
  anon: ["익명·비밀번호", C.mint],
  legacy: ["예전 익명", C.sub],
  crawled: ["자동 수집", "#7aa7ff"],
};
const REGIONS = ["공통", "4번 협곡", "무릉"];

export default function GuidesTab({ onChanged }) {
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [data, setData] = useState({ guides: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [openId, setOpenId] = useState(null);
  const [edit, setEdit] = useState(null); // { id, title, region, author, content, source_url }
  const [ban, setBan] = useState(null);   // { guideId, subject }
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true); setErr(null);
    try {
      const qs = new URLSearchParams({ kind, ...(query ? { q: query } : {}) });
      setData(await adminFetch(`/api/admin/guides?${qs}`));
      setSelected(new Set());
    } catch (e) { setErr(e.message); }
    setLoading(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [kind, query]);

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allChecked = data.guides.length > 0 && data.guides.every((g) => selected.has(g.id));

  const remove = async (ids) => {
    if (!ids.length || !window.confirm(`공략 ${ids.length}개를 삭제할까요? 되돌릴 수 없어요.`)) return;
    setBusy(true);
    try { await adminFetch("/api/admin/guides", { method: "POST", body: { action: "delete", ids } }); await load(); onChanged && onChanged(); }
    catch (e) { window.alert(e.message); }
    setBusy(false);
  };

  const saveEdit = async () => {
    if (!edit.title.trim() || !edit.content.trim()) { window.alert("제목과 내용은 비울 수 없어요."); return; }
    setBusy(true);
    try {
      await adminFetch("/api/guides", {
        method: "PUT",
        body: { id: edit.id, title: edit.title, region: edit.region, author: edit.author, content: edit.content, sourceUrl: edit.source_url || null },
      });
      setEdit(null); await load();
    } catch (e) { window.alert(e.message); }
    setBusy(false);
  };

  return (
    <div>
      {/* 필터 */}
      <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginBottom: "10px" }}>
        {KINDS.map(([k, label]) => (
          <button key={k} onClick={() => setKind(k)} style={chip(kind === k, k === "reported" ? C.danger : C.mint)}>
            {label} {data.counts?.[k] ?? ""}
          </button>
        ))}
      </div>
      {/* 검색 */}
      <div style={{ display: "flex", gap: "6px", marginBottom: "10px" }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && setQuery(q.trim())}
          placeholder="제목·내용·닉네임 검색" aria-label="공략 검색" style={inputStyle} />
        <button onClick={() => setQuery(q.trim())} style={btn(C.mint, { small: false })}>검색</button>
        {query && <button onClick={() => { setQ(""); setQuery(""); }} style={btn(C.sub, { small: false })}>초기화</button>}
      </div>
      {/* 선택 삭제 */}
      <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "6px 2px", marginBottom: "6px", fontSize: "10px", color: C.sub }}>
        <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
          <input type="checkbox" checked={allChecked}
            onChange={() => setSelected(allChecked ? new Set() : new Set(data.guides.map((g) => g.id)))} />
          전체 선택
        </label>
        <span>{data.guides.length}개 표시</span>
        <button disabled={!selected.size || busy} onClick={() => remove([...selected])}
          style={{ ...btn(C.danger, { solid: !!selected.size }), marginLeft: "auto", opacity: selected.size ? 1 : 0.4 }}>
          선택 {selected.size}개 삭제
        </button>
      </div>

      {err && <div style={{ fontSize: "11px", color: C.danger, padding: "10px 0" }}>!! {err}</div>}
      {loading ? (
        <div style={{ textAlign: "center", padding: "30px", fontSize: "11px", color: C.sub }}>LOADING...</div>
      ) : data.guides.length === 0 ? (
        <div style={{ textAlign: "center", padding: "30px", fontSize: "11px", color: C.sub, border: `1px dashed ${C.mintBd}` }}>해당하는 공략이 없어요</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          {data.guides.map((g) => {
            const [kindLabel, kindColor] = KIND_BADGE[g.kind] || ["?", C.sub];
            const isOpen = openId === g.id;
            const isEditing = edit?.id === g.id;
            return (
              <div key={g.id} style={{ background: C.bg2, border: `1px solid ${g.report_count ? C.danger + "55" : C.mintBd}`, clipPath: CP8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "9px 12px" }}>
                  <input type="checkbox" checked={selected.has(g.id)} onChange={() => toggle(g.id)} aria-label={`${g.title} 선택`} />
                  <div onClick={() => setOpenId(isOpen ? null : g.id)} style={{ flex: 1, minWidth: 0, cursor: "pointer" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "3px" }}>
                      <span style={{ fontSize: "8px", padding: "1px 6px", border: `1px solid ${kindColor}66`, color: kindColor }}>{kindLabel}</span>
                      <span style={{ fontSize: "8px", color: C.sub }}>{g.region}</span>
                      {g.report_count > 0 && <span style={{ fontSize: "8px", padding: "1px 6px", background: C.danger + "22", color: C.danger }}>신고 {g.report_count}</span>}
                      <span style={{ fontSize: "12px", fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.title}</span>
                    </div>
                    <div style={{ fontSize: "9px", color: C.sub }}>
                      {g.author || "익명"} · {g.writer} · {fmt(g.created_at)}
                    </div>
                  </div>
                  <span onClick={() => setOpenId(isOpen ? null : g.id)} style={{ fontSize: "10px", color: C.sub, cursor: "pointer" }}>{isOpen ? "▲" : "▼"}</span>
                </div>

                {isOpen && (
                  <div style={{ borderTop: `1px solid ${C.dim}`, padding: "10px 12px" }}>
                    {isEditing ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} aria-label="제목" style={inputStyle} />
                        <div style={{ display: "flex", gap: "6px" }}>
                          {REGIONS.map((r) => <button key={r} onClick={() => setEdit({ ...edit, region: r })} style={chip(edit.region === r)}>{r}</button>)}
                          <input value={edit.author || ""} onChange={(e) => setEdit({ ...edit, author: e.target.value })} placeholder="닉네임" aria-label="닉네임" style={{ ...inputStyle, flex: 1 }} />
                        </div>
                        <textarea value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} rows={8} aria-label="내용" style={{ ...inputStyle, resize: "vertical" }} />
                        <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                          <button onClick={() => setEdit(null)} style={btn(C.sub, { small: false })}>취소</button>
                          <button onClick={saveEdit} disabled={busy} style={btn(C.mint, { solid: true, small: false })}>{busy ? "저장 중..." : "저장"}</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {g.image_url && <img src={g.image_url} alt="" style={{ maxWidth: "100%", maxHeight: "220px", objectFit: "contain", border: `1px solid ${C.mintBd}`, marginBottom: "8px" }} />}
                        <p style={{ margin: "0 0 8px", fontSize: "11px", lineHeight: 1.8, whiteSpace: "pre-wrap", color: C.text, maxHeight: "260px", overflowY: "auto" }}>{g.content}</p>
                        {g.source_url && <div style={{ fontSize: "10px", marginBottom: "8px" }}><a href={g.source_url} target="_blank" rel="noopener noreferrer" style={{ color: C.mint }}>🔗 {g.source_url}</a></div>}
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                          <button onClick={() => setEdit({ id: g.id, title: g.title, region: g.region, author: g.author, content: g.content, source_url: g.source_url })} style={btn(C.mint)}>수정</button>
                          <button onClick={() => remove([g.id])} disabled={busy} style={btn(C.danger)}>삭제</button>
                          {g.can_ban_author
                            ? <button onClick={() => setBan({ guideId: g.id, subject: g.writer })} style={btn(C.warn)}>작성자 제재</button>
                            : <span style={{ fontSize: "9px", color: C.sub, alignSelf: "center" }}>작성자 식별 정보 없음 (제재 불가)</span>}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <BanDialog key={ban ? `g-${ban.guideId}` : "none"} open={!!ban} target="author" subject={ban?.subject} guideId={ban?.guideId}
        onClose={() => setBan(null)} onDone={() => { window.alert("이용 제한을 걸었어요. 제재 관리 탭에서 확인할 수 있어요."); onChanged && onChanged(); }} />
    </div>
  );
}
