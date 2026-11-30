"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import MyPage from "../components/MyPage";
import { useSession, authHeader } from "@/lib/useSession";
import { REPORT_REASONS } from "@/lib/reportReasons";

const C = {
  mint: "#1ec8a0", mintBd: "#1ec8a044",
  bg: "#03080f", bg2: "#071220",
  line: "#1ec8a028", text: "#c8e8e0",
  sub: "#4a7a6e", dim: "#1a3830",
};

const REGIONS = ["공통", "4번 협곡", "무릉"];
const CP8  = "polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,8px 100%,0 calc(100% - 8px))";
const CP16 = "polygon(0 0,calc(100% - 16px) 0,100% 16px,100% 100%,16px 100%,0 calc(100% - 16px))";

const inputStyle = {
  width: "100%",
  background: "#071220",
  border: "1px solid #1ec8a044",
  color: "#c8e8e0",
  fontSize: "12px",
  padding: "10px 12px",
  fontFamily: "monospace",
  letterSpacing: "0.02em",
  outline: "none",
};

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: "14px" }}>
      <div style={{ fontSize: "8px", color: C.sub, letterSpacing: "0.15em", marginBottom: "6px" }}>
        // {label.toUpperCase()}
      </div>
      {children}
    </div>
  );
}

function GuideCard({ guide, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  // 익명 글: 수정·삭제 전에 글 비밀번호 확인
  const [pwMode, setPwMode] = useState(null); // null | "edit" | "delete"
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);

  const closePw = () => { setPwMode(null); setPw(""); setPwError(null); };
  const confirmPw = async () => {
    if (!pw) { setPwError("글 비밀번호를 입력해 주세요."); return; }
    setPwBusy(true); setPwError(null);
    try {
      const res = await fetch("/api/guides/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({ id: guide.id, password: pw }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "확인하지 못했어요.");
      const mode = pwMode, password = pw;
      closePw();
      if (mode === "edit") onEdit && onEdit(guide, password);
      else if (window.confirm("정말 삭제할까요?")) onDelete && onDelete(guide.id, password);
    } catch (e) { setPwError(e.message); }
    setPwBusy(false);
  };
  // 신고
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [reportMsg, setReportMsg] = useState(null); // { ok, text }
  const [reportBusy, setReportBusy] = useState(false);
  const sendReport = async () => {
    if (!reason) { setReportMsg({ ok: false, text: "신고 사유를 골라 주세요." }); return; }
    setReportBusy(true); setReportMsg(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({ guide_id: guide.id, reason, detail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "신고하지 못했어요.");
      setReportMsg({ ok: true, text: "신고가 접수됐어요. 관리자가 확인할게요." });
      setReason(""); setDetail("");
      setTimeout(() => { setReportOpen(false); setReportMsg(null); }, 1600);
    } catch (e) { setReportMsg({ ok: false, text: e.message }); }
    setReportBusy(false);
  };
  const btn = (color, border) => ({ fontSize: "9px", padding: "3px 8px", border: "1px solid " + border, background: "transparent", color, cursor: "pointer", fontFamily: "monospace" });
  const regionColor = guide.region === "4번 협곡" ? "#FF6B00" : guide.region === "무릉" ? "#1ec8a0" : "#94A3B8";
  return (
    <div style={{ background: C.bg2, border: "1px solid " + C.mintBd, clipPath: CP8, overflow: "hidden" }}>
      {/* 헤더 */}
      <div style={{ padding: "10px 14px", display: "flex", alignItems: "center", gap: "8px" }}>
        {guide.image_url && (
          <img src={guide.image_url} alt="공략 이미지" style={{ width: "48px", height: "48px", objectFit: "cover", flexShrink: 0, border: "1px solid " + regionColor + "55", clipPath: "polygon(0 0,calc(100%-4px) 0,100% 4px,100% 100%,4px 100%,0 calc(100%-4px))" }} />
        )}
        <div onClick={() => setOpen(!open)} style={{ flex: 1, cursor: "pointer" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "9px", padding: "2px 7px", border: "1px solid " + regionColor + "55", color: regionColor }}>{guide.region}</span>
            <span style={{ fontSize: "12px", color: C.text, fontWeight: "600" }}>{guide.title}</span>
            {guide.image_url && <span style={{ fontSize: "8px", color: C.mint, border: "1px solid " + C.mintBd, padding: "1px 5px" }}>📷 이미지</span>}
            {guide.is_mine && <span style={{ fontSize: "8px", color: "#E8D800", border: "1px solid rgba(232,216,0,0.4)", padding: "1px 5px" }}>내 공략</span>}
          </div>
          <div style={{ fontSize: "9px", color: C.sub }}>by {guide.author || "익명"} · {new Date(guide.created_at).toLocaleDateString("ko-KR")}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "4px", flexShrink: 0 }}>
          <span onClick={() => setOpen(!open)} style={{ fontSize: "10px", color: C.sub, cursor: "pointer", padding: "0 4px" }}>{open ? "▲" : "▼"}</span>
          {/* 권한에 따라: 바로 수정 / 글 비밀번호 확인 후 수정 / 잠김 (서버에서도 똑같이 막음) */}
          {guide.can_edit ? (<>
            <button onClick={() => onEdit && onEdit(guide)} style={btn(C.mint, C.mintBd)}>수정</button>
            <button onClick={() => { if(window.confirm("정말 삭제할까요?")) onDelete && onDelete(guide.id); }} style={btn("#ff6666", "#ff444444")}>삭제</button>
          </>) : guide.needs_password ? (<>
            <button onClick={() => { setPwMode("edit"); setPwError(null); }} style={btn(C.mint, C.mintBd)}>수정</button>
            <button onClick={() => { setPwMode("delete"); setPwError(null); }} style={btn("#ff6666", "#ff444444")}>삭제</button>
          </>) : guide.is_anonymous ? (
            <span title="작성자를 확인할 수 없는 예전 글이라 관리자만 수정·삭제할 수 있어요" style={{ fontSize: "10px", color: C.sub, padding: "0 4px" }}>🔒</span>
          ) : null}
          {!guide.is_mine && (
            <button onClick={() => { setReportOpen(v => !v); setReportMsg(null); }} title="이 공략 신고하기"
              style={{ ...btn("#c98a8a", "#c98a8a44"), padding: "3px 6px" }}>신고</button>
          )}
        </div>
      </div>
      {/* 신고 */}
      {reportOpen && (
        <div style={{ padding: "10px 14px", borderTop: "1px solid " + C.dim, background: "rgba(255,102,102,0.04)" }}>
          <div style={{ fontSize: "9px", color: "#c98a8a", marginBottom: "8px" }}>// 이 공략을 신고하는 이유를 골라 주세요</div>
          <div role="radiogroup" aria-label="신고 사유" style={{ display: "flex", gap: "5px", flexWrap: "wrap", marginBottom: "8px" }}>
            {Object.entries(REPORT_REASONS).map(([k, label]) => (
              <button key={k} role="radio" aria-checked={reason === k} onClick={() => setReason(k)}
                style={{ fontSize: "10px", padding: "4px 9px", fontFamily: "monospace", cursor: "pointer",
                  border: "1px solid " + (reason === k ? "#ff6666aa" : C.mintBd), background: reason === k ? "#ff666618" : "transparent",
                  color: reason === k ? "#ff8888" : C.sub }}>{label}</button>
            ))}
          </div>
          <textarea value={detail} onChange={e => setDetail(e.target.value)} maxLength={500} rows={2}
            placeholder={reason === "other" ? "어떤 문제인지 적어 주세요 (필수)" : "자세한 내용 (선택, 500자까지)"} aria-label="신고 상세 내용"
            style={{ ...inputStyle, padding: "7px 10px", fontSize: "11px", resize: "vertical", marginBottom: "8px" }} />
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <span style={{ fontSize: "9px", color: C.sub, flex: 1 }}>허위 신고가 반복되면 신고 기능이 제한될 수 있어요.</span>
            <button onClick={() => { setReportOpen(false); setReportMsg(null); }} style={{ ...btn(C.sub, C.mintBd), padding: "4px 10px" }}>취소</button>
            <button onClick={sendReport} disabled={reportBusy} style={{ ...btn("#ff6666", "#ff666688"), padding: "4px 12px" }}>{reportBusy ? "보내는 중" : "신고하기"}</button>
          </div>
          {reportMsg && <div style={{ fontSize: "10px", color: reportMsg.ok ? "#4ecb80" : "#ff6666", marginTop: "6px" }}>{reportMsg.text}</div>}
        </div>
      )}
      {/* 익명 글 비밀번호 입력 */}
      {pwMode && (
        <div style={{ padding: "10px 14px", borderTop: "1px solid " + C.dim, background: "rgba(30,200,160,0.04)" }}>
          <div style={{ fontSize: "9px", color: C.sub, marginBottom: "6px" }}>
            // {pwMode === "edit" ? "수정" : "삭제"}하려면 글을 쓸 때 정한 비밀번호를 입력해 주세요
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <input type="password" autoFocus value={pw} onChange={e => setPw(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") confirmPw(); if (e.key === "Escape") closePw(); }}
              placeholder="글 비밀번호" aria-label="글 비밀번호"
              style={{ ...inputStyle, padding: "7px 10px", fontSize: "11px" }} />
            <button onClick={confirmPw} disabled={pwBusy} style={{ ...btn(C.mint, C.mint + "88"), padding: "0 12px", whiteSpace: "nowrap" }}>{pwBusy ? "확인 중" : "확인"}</button>
            <button onClick={closePw} style={{ ...btn(C.sub, C.mintBd), padding: "0 10px", whiteSpace: "nowrap" }}>취소</button>
          </div>
          {pwError && <div style={{ fontSize: "10px", color: "#ff6666", marginTop: "6px" }}>{pwError}</div>}
        </div>
      )}
      {/* 본문 */}
      {open && (
        <div style={{ borderTop: "1px solid " + C.dim }}>
          {guide.image_url && (
            <div style={{ padding: "12px 14px 0" }}>
              <div style={{ fontSize: "8px", color: C.sub, letterSpacing: "0.12em", marginBottom: "6px" }}>// FACTORY LAYOUT</div>
              <img src={guide.image_url} alt="공장 설계도" style={{ width: "100%", maxHeight: "300px", objectFit: "contain", border: "1px solid " + C.mintBd, background: "#030810" }} />
            </div>
          )}
          {guide.content && (
            <div style={{ padding: "12px 14px 6px" }}>
              <div style={{ fontSize: "8px", color: C.sub, letterSpacing: "0.12em", marginBottom: "6px" }}>// CONTENT</div>
              <p style={{ margin: 0, fontSize: "12px", color: C.text, lineHeight: "1.9", whiteSpace: "pre-wrap", fontFamily: "monospace" }}>{guide.content}</p>
            </div>
          )}
          {guide.source_url && (
            <div style={{ padding: "6px 14px 14px" }}>
              <div style={{ fontSize: "8px", color: C.sub, letterSpacing: "0.12em", marginBottom: "6px" }}>// SOURCE</div>
              <a href={guide.source_url} target="_blank" rel="noopener noreferrer"
                style={{ fontSize: "11px", color: C.mint, fontFamily: "monospace", wordBreak: "break-all", textDecoration: "none", borderBottom: "1px solid " + C.mintBd }}>
                🔗 {guide.source_url}
              </a>
            </div>
          )}
          {!guide.content && !guide.source_url && !guide.image_url && (
            <div style={{ padding: "14px", fontSize: "11px", color: C.sub, textAlign: "center" }}>내용 없음</div>
          )}
        </div>
      )}
    </div>
  );
}


export default function GuidesPage() {
  const [tab, setTab] = useState("list");
  const [guides, setGuides] = useState([]);
  const [filterRegion, setFilterRegion] = useState("전체");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [urlNote, setUrlNote] = useState(null); // { ok, text } 출처 링크 읽기 결과
  const [error, setError] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const fileRef = useRef();

  const [form, setForm] = useState({ title: "", region: "공통", author: "", content: "", sourceUrl: "" });
  const [image, setImage] = useState(null);
  const [editId, setEditId] = useState(null); // 수정 중인 공략 id
  const { user, ready: authReady, enabled: authEnabled } = useSession();
  const [mineOnly, setMineOnly] = useState(false); // "내 공략"만 보기 (로그인 시)
  const [isAdmin, setIsAdmin] = useState(false);    // 관리자면 모든 글 수정·삭제 가능
  const [newPassword, setNewPassword] = useState(""); // 익명으로 새 글 쓸 때 정하는 글 비밀번호
  const [editPassword, setEditPassword] = useState(null); // 익명 글 수정 중이면 확인된 비밀번호

  const fetchGuides = async (region, onlyMine = mineOnly) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (region && region !== "전체") qs.set("region", region);
      if (onlyMine) qs.set("mine", "1");
      const params = qs.toString() ? `?${qs}` : "";
      // 로그인했으면 토큰을 같이 보내서 "내 공략" 표시와 수정 권한을 받아옴
      const res = await fetch(`/api/guides${params}`, { headers: await authHeader() });
      const data = await res.json();
      setGuides(data.guides || []);
      setIsAdmin(!!data.viewer?.is_admin);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  // 로그아웃하면 "내 공략" 필터 해제
  useEffect(() => { if (authReady && !user) setMineOnly(false); }, [authReady, user]);
  // 지역·내 공략 필터·로그인 상태가 바뀌면 목록 다시 불러오기
  useEffect(() => {
    if (!authReady) return;
    fetchGuides(filterRegion, mineOnly);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterRegion, mineOnly, authReady, user?.id]);

  const handleImage = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = e => setImage({
      preview: e.target.result,
      data: e.target.result.split(",")[1],
      type: file.type,
    });
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      setError("제목과 내용은 필수예요."); return;
    }
    if (form.content.trim().length < 20) {
      setError("공략 내용을 20자 이상 작성해주세요."); return;
    }
    if (!editId && !user && newPassword.length < 4) {
      setError("로그인하지 않고 쓰는 글은 수정·삭제용 글 비밀번호(4자 이상)가 필요해요."); return;
    }
    setSubmitting(true); setError(null);
    if (image) setAnalyzing(true);
    try {
      const res = await fetch("/api/guides", {
        method: editId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify(editId
          ? { id: editId, title: form.title, region: form.region, content: form.content, author: form.author, sourceUrl: form.sourceUrl || null, password: editPassword || undefined }
          : { ...form, imageData: image?.data || null, imageType: image?.type || null, sourceUrl: form.sourceUrl || null, password: user ? undefined : newPassword }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "등록 실패");
      setSuccess(true);
      setUrlNote(data.url_note ? { ok: false, text: data.url_note } : data.url_read ? { ok: true, text: "출처 링크 내용도 읽어서 AI 분석에 반영했어요." } : null);
      setForm({ title: "", region: "공통", author: "", content: "", sourceUrl: "" });
      setImage(null);
      setEditId(null);
      setEditPassword(null);
      setNewPassword("");
      setTimeout(() => { setSuccess(false); setUrlNote(null); setTab("list"); fetchGuides(filterRegion, mineOnly); }, data.url_note ? 3500 : 1500);
    } catch (e) {
      setError(e.message);
    }
    setSubmitting(false);
    setAnalyzing(false);
  };

  return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: "monospace", color: C.text }}>
      <div style={{ position: "fixed", inset: 0, backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 3px,rgba(30,200,160,0.015) 3px,rgba(30,200,160,0.015) 4px)", pointerEvents: "none" }} />

      <div style={{ position: "relative", zIndex: 1, maxWidth: "640px", margin: "0 auto", padding: "20px 16px 48px" }}>

        {/* 헤더 */}
        <div style={{ marginBottom: "20px", paddingBottom: "14px", borderBottom: "1px solid " + C.mintBd, position: "relative" }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "3px", background: "linear-gradient(180deg," + C.mint + ",transparent)" }} />
          <div style={{ marginLeft: "10px" }}>
            <div style={{ fontSize: "8px", color: C.sub, letterSpacing: "0.2em", marginBottom: "3px" }}>// SYS.DAT · COMMUNITY GUIDES</div>
            <div style={{ fontSize: "22px", fontWeight: "bold", color: C.mint, letterSpacing: "0.06em" }}>공략 DB</div>
            <div style={{ fontSize: "9px", color: C.sub, marginTop: "3px" }}>공장 설계도 이미지와 공략을 등록하면 AI 분석에 활용돼요</div>
          </div>
          <div style={{ position: "absolute", right: 0, top: "50%", transform: "translateY(-50%)", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
            <MyPage user={user} ready={authReady} enabled={authEnabled} accent={C.mint} />
            <Link href="/" style={{ fontSize: "9px", color: C.sub, textDecoration: "none", border: "1px solid " + C.mintBd, padding: "5px 10px" }}>← 분석으로</Link>
          </div>
        </div>

        {/* 탭 */}
        <div style={{ display: "flex", marginBottom: "16px", borderBottom: "1px solid " + C.line }}>
          {[["list", "공략 목록"], ["submit", "공략 제출"]].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              style={{ flex: 1, padding: "8px 8px 10px", border: "none", borderBottom: "2px solid " + (tab === key ? C.mint : "transparent"), background: "transparent", color: tab === key ? C.mint : C.sub, fontSize: "11px", fontWeight: tab === key ? "bold" : "normal", cursor: "pointer", fontFamily: "monospace", letterSpacing: "0.06em", marginBottom: "-1px" }}>
              {label}
            </button>
          ))}
        </div>

        {/* 목록 탭 */}
        {tab === "list" && (
          <div>
            <div style={{ display: "flex", gap: "4px", marginBottom: "14px", flexWrap: "wrap" }}>
              {["전체", ...REGIONS].map(r => (
                <button key={r} onClick={() => setFilterRegion(r)}
                  style={{ padding: "4px 12px", border: "1px solid " + (filterRegion === r ? C.mint + "88" : C.mintBd), background: filterRegion === r ? C.mint + "18" : "transparent", color: filterRegion === r ? C.mint : C.sub, fontSize: "10px", cursor: "pointer", fontFamily: "monospace", clipPath: CP8 }}>
                  {r}
                </button>
              ))}
              {isAdmin && (
                <Link href="/admin" title="공략 수정·삭제, 신고 처리는 관리자 페이지에서 해요"
                  style={{ alignSelf: "center", marginLeft: user ? "auto" : 0, fontSize: "9px", padding: "3px 8px", border: "1px solid rgba(255,138,61,0.5)", color: "#FF8A3D", letterSpacing: "0.06em", textDecoration: "none" }}>
                  관리자 페이지에서 관리 →
                </Link>
              )}
              {user && (
                <button onClick={() => setMineOnly(v => !v)}
                  style={{ marginLeft: isAdmin ? 0 : "auto", padding: "4px 12px", border: "1px solid " + (mineOnly ? "rgba(232,216,0,0.6)" : "rgba(232,216,0,0.25)"), background: mineOnly ? "rgba(232,216,0,0.12)" : "transparent", color: mineOnly ? "#E8D800" : "rgba(232,216,0,0.6)", fontSize: "10px", cursor: "pointer", fontFamily: "monospace", clipPath: CP8 }}>
                  {mineOnly ? "✓ 내 공략" : "내 공략"}
                </button>
              )}
            </div>
            {loading ? (
              <div style={{ textAlign: "center", padding: "40px", color: C.sub, fontSize: "11px" }}>LOADING...</div>
            ) : guides.length === 0 ? (
              <div style={{ textAlign: "center", padding: "48px 20px", border: "1px dashed " + C.mintBd, clipPath: CP16 }}>
                <div style={{ fontSize: "28px", marginBottom: "10px" }}>📋</div>
                <div style={{ fontSize: "11px", color: C.mint, marginBottom: "6px" }}>등록된 공략이 없어요</div>
                <div style={{ fontSize: "9px", color: C.sub }}>첫 번째 공략을 제출해봐요!</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {guides.map(g => (
                  <GuideCard key={g.id} guide={g}
                    onEdit={(g, password) => { setForm({ title:g.title, region:g.region, author:g.author, content:g.content, sourceUrl:g.source_url||"" }); setEditId(g.id); setEditPassword(password || null); setTab("submit"); }}
                    onDelete={async (id, password) => {
                      const res = await fetch(`/api/guides?id=${id}`, {
                        method: "DELETE",
                        headers: { "Content-Type": "application/json", ...(await authHeader()) },
                        body: JSON.stringify({ password: password || undefined }),
                      });
                      if (!res.ok) {
                        const data = await res.json().catch(() => ({}));
                        window.alert(data.error || "삭제하지 못했어요.");
                      }
                      fetchGuides(filterRegion, mineOnly);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* 제출 탭 */}
        {tab === "submit" && (
          <div>
            <div style={{ fontSize: "8px", color: C.sub, letterSpacing: "0.15em", marginBottom: "16px" }}>
              // 공장 설계도 이미지를 첨부하면 AI가 자동으로 분석해서 학습해요
            </div>

            <Field label="제목 *">
              <input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                placeholder="예: 4번 협곡 초반 컨베이어 최적 배치법"
                style={inputStyle} />
            </Field>

            <Field label="지역">
              <div style={{ display: "flex", gap: "6px" }}>
                {REGIONS.map(r => (
                  <button key={r} onClick={() => setForm(p => ({ ...p, region: r }))}
                    style={{ flex: 1, padding: "8px", border: "1px solid " + (form.region === r ? C.mint + "88" : C.mintBd), background: form.region === r ? C.mint + "18" : "transparent", color: form.region === r ? C.mint : C.sub, fontSize: "10px", cursor: "pointer", fontFamily: "monospace", clipPath: CP8 }}>
                    {r}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="닉네임 (선택)">
              <input value={form.author} onChange={e => setForm(p => ({ ...p, author: e.target.value }))}
                placeholder="익명으로 남겨도 돼요"
                style={inputStyle} />
            </Field>

            {/* 작성자 확인 방법: 로그인 계정 또는 글 비밀번호 */}
            {!editId && (user ? (
              <div style={{ margin: "-4px 0 14px", fontSize: "9px", color: "rgba(232,216,0,0.75)", lineHeight: 1.7 }}>
                ✦ 로그인한 계정으로 작성돼요. 수정·삭제는 이 계정으로만 할 수 있어요.
              </div>
            ) : (
              <Field label="글 비밀번호 * (수정·삭제할 때 필요)">
                <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)}
                  placeholder="4자 이상 — 잊어버리면 수정·삭제할 수 없어요"
                  autoComplete="new-password" maxLength={64}
                  style={inputStyle} />
                <div style={{ fontSize: "9px", color: C.sub, marginTop: "5px", lineHeight: 1.7 }}>
                  로그인하면 비밀번호 없이 내 계정으로 관리할 수 있어요.
                </div>
              </Field>
            ))}

            <Field label="공략 출처 URL (선택)">
              <div style={{ position: "relative" }}>
                <input value={form.sourceUrl} onChange={e => setForm(p => ({ ...p, sourceUrl: e.target.value }))}
                  placeholder="https://arca.live/... 또는 https://gall.dcinside.com/..."
                  style={inputStyle} />
                {form.sourceUrl && (
                  <div style={{ fontSize: "9px", color: "#1ec8a0", marginTop: "4px", letterSpacing: "0.05em" }}>
                    ✦ 링크 내용은 게시글에 보이지 않고, AI가 공장 분석할 때만 참고해요
                  </div>
                )}
              </div>
            </Field>

            {/* 이미지 업로드 */}
            <Field label="공장 설계도 이미지 (선택)">
              <div
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); handleImage(e.dataTransfer.files[0]); }}
                onClick={() => fileRef.current.click()}
                style={{ border: "1px dashed " + (image ? C.mint : C.mintBd), background: "transparent", padding: image ? "10px" : "20px", textAlign: "center", cursor: "pointer", clipPath: CP8, transition: "all 0.2s" }}>
                <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => handleImage(e.target.files[0])} />
                {image ? (
                  <div style={{ position: "relative", display: "inline-block" }}>
                    <img src={image.preview} alt="미리보기"
                      style={{ maxWidth: "100%", maxHeight: "200px", objectFit: "contain", border: "1px solid " + C.mintBd }} />
                    <button onClick={e => { e.stopPropagation(); setImage(null); }}
                      style={{ position: "absolute", top: "-8px", right: "-8px", width: "20px", height: "20px", borderRadius: "50%", background: "#1a0808", border: "1px solid #ff4444", color: "#ff6666", fontSize: "10px", cursor: "pointer", padding: 0 }}>✕</button>
                    <div style={{ marginTop: "6px", fontSize: "9px", color: C.mint }}>✓ 이미지 첨부됨 — 등록 시 AI가 자동 분석해요</div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: "22px", marginBottom: "6px" }}>🏭</div>
                    <div style={{ fontSize: "11px", color: C.mint }}>공장 설계도 업로드</div>
                    <div style={{ fontSize: "9px", color: C.sub, marginTop: "3px" }}>클릭 또는 드래그 — AI가 자동으로 분석해요</div>
                  </div>
                )}
              </div>
            </Field>

            <Field label={`공략 내용 * (${form.content.length}자)`}>
              <textarea value={form.content} onChange={e => setForm(p => ({ ...p, content: e.target.value }))}
                placeholder={"공장 배치, 컨베이어 연결법, 전력 효율 팁 등 알고 있는 공략을 자유롭게 작성해주세요.\n\n이미지만 있어도 AI가 분석해드려요!"}
                rows={8}
                style={{ ...inputStyle, resize: "vertical", minHeight: "160px" }} />
            </Field>

            {editId && (
              <div style={{ padding: "8px 14px", background: "rgba(232,216,0,0.08)", borderLeft: "2px solid rgba(232,216,0,0.4)", fontSize: "10px", color: "rgba(232,216,0,0.8)", marginBottom: "10px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>✏️ 공략 수정 중...{editPassword ? " (글 비밀번호 확인됨)" : ""}</span>
                <button onClick={() => { setEditId(null); setEditPassword(null); setForm({ title:"", region:"공통", author:"", content:"", sourceUrl:"" }); }}
                  style={{ fontSize: "9px", border: "1px solid rgba(232,216,0,0.3)", background: "transparent", color: "rgba(232,216,0,0.7)", cursor: "pointer", padding: "2px 8px", fontFamily: "monospace" }}>취소</button>
              </div>
            )}
            {error && (
              <div style={{ padding: "10px 14px", background: "rgba(255,68,68,0.1)", borderLeft: "2px solid #ff4444", fontSize: "11px", color: "#ff6666", marginBottom: "12px" }}>
                !! {error}
              </div>
            )}

            {success && (
              <div style={{ padding: "10px 14px", background: "rgba(78,203,128,0.1)", borderLeft: "2px solid #4ecb80", fontSize: "11px", color: "#4ecb80", marginBottom: "12px" }}>
                ✓ 공략이 등록됐어요! {image ? "이미지도 AI가 분석했어요 ✦" : "AI 분석에 반영될 거예요 ✦"}
                {urlNote && <div style={{ marginTop: "4px", fontSize: "10px", color: urlNote.ok ? "#4ecb80" : "#FF8A3D" }}>{urlNote.ok ? "✓ " : "!! "}{urlNote.text}</div>}
              </div>
            )}

            {/* 분석 중 표시 */}
            {analyzing && (
              <div style={{ padding: "10px 14px", background: C.bg2, borderLeft: "2px solid " + C.mint, fontSize: "10px", color: C.mint, marginBottom: "12px", letterSpacing: "0.08em" }}>
                ⚙ 이미지 AI 분석 중... 잠시만요
              </div>
            )}

            <button onClick={handleSubmit} disabled={submitting}
              style={{ width: "100%", padding: "13px", border: "1px solid " + (submitting ? C.mintBd : C.mint + "99"), background: submitting ? "transparent" : "linear-gradient(135deg," + C.mint + "20," + C.mint + "08)", color: submitting ? C.dim : C.mint, fontSize: "11px", fontWeight: "bold", cursor: submitting ? "not-allowed" : "pointer", fontFamily: "monospace", letterSpacing: "0.15em", clipPath: CP16 }}>
              {submitting ? (analyzing ? "[ AI 이미지 분석 중... ]" : !editId && form.sourceUrl ? "[ 링크 읽는 중... ]" : editId ? "[ 수정 중... ]" : "[ 등록 중... ]") : editId ? "[ 공략 수정하기 ]" : "[ 공략 등록하기 ]"}
            </button>

            <div style={{ marginTop: "12px", padding: "10px 14px", background: C.bg2, border: "1px solid " + C.line, fontSize: "9px", color: C.sub, lineHeight: "1.7" }}>
              📷 이미지를 첨부하면 Claude AI가 공장 배치를 자동 분석해서 학습해요.<br />
              🔍 분석 결과에 관련 공략 이미지가 함께 표시돼요.<br />
              💡 글만 등록해도 괜찮아요!
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}
        *{box-sizing:border-box} body{background:#03080f;margin:0}
        button:hover:not(:disabled){filter:brightness(1.2)}
        input,textarea{outline:none}
        textarea::placeholder,input::placeholder{color:#1a3830}
      `}</style>
    </div>
  );
}
