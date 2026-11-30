"use client";

// 마이페이지: 헤더의 MY 버튼 + 왼쪽에서 열리는 패널 (메인 / 공략 DB 페이지 공용)
// 섹션 구성
//   1) 로그인     — 로그인 안 했으면 구글 로그인, 했으면 계정 카드 + 로그아웃
//   2) 내 정보    — 계정 정보, 진행 현황(메인 페이지에서만), 내가 쓴 공략
//   3) 문의하기   — 이메일 (메일 보내기 / 주소 복사)
//
// 패널은 document.body에 포털로 띄움 → 부모의 clip-path·transform에 잘리지 않음
// 닫기: X 버튼, 바깥 어두운 영역 클릭, Esc 키

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { signInWithGoogle, signOut, authHeader } from "@/lib/useSession";

const CONTACT_EMAIL = "kjwxg7518@gmail.com";
const MAIL_SUBJECT = "[AIC Optimizer] 문의";

const SYNC_TEXT = {
  loading: "계정에서 불러오는 중",
  saving: "계정에 저장 중",
  saved: "☁ 계정에 저장됨",
  error: "계정 저장 실패 — 이 브라우저에는 저장돼 있어요",
};

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("ko-KR") : "-");
const fmtTime = (d) => (d ? d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : "");

function Section({ title, sub, children }) {
  return (
    <section className="mp-card">
      <div className="mp-cardHead">
        <span className="mp-cardTitle">{title}</span>
        {sub && <span className="mp-cardSub">{sub}</span>}
      </div>
      {children}
    </section>
  );
}

export default function MyPage({ user, ready, enabled, accent = "#E8D800", syncStatus, lastSyncedAt, progress }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [myGuides, setMyGuides] = useState(null); // null = 아직 안 불러옴
  const [guidesError, setGuidesError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false); // 서버가 관리자라고 확인해 준 경우에만 true
  const closeRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => { setMounted(true); }, []);

  // 닫혀 있을 때는 패널 안으로 Tab 포커스가 들어가지 않게 (inert)
  useEffect(() => {
    if (panelRef.current) panelRef.current.inert = !open;
  }, [open, mounted]);

  // 열려 있을 때: Esc로 닫기 + 배경 스크롤 잠금 + 닫기 버튼에 포커스
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      triggerRef.current?.focus(); // 닫으면 열었던 버튼으로 포커스 복귀
    };
  }, [open]);

  // 열 때마다 내 공략 목록 새로 불러오기 (로그인했을 때만)
  useEffect(() => {
    if (!open || !user) return;
    let alive = true;
    setGuidesError(null);
    (async () => {
      try {
        const res = await fetch("/api/guides?mine=1", { headers: await authHeader() });
        const data = await res.json();
        if (!alive) return;
        if (!res.ok) throw new Error(data.error || "불러오기 실패");
        setMyGuides(data.guides || []);
      } catch (e) {
        if (alive) { setGuidesError(e.message); setMyGuides([]); }
      }
    })();
    return () => { alive = false; };
  }, [open, user]);

  // 로그아웃하면 목록 비우기
  useEffect(() => { if (!user) setMyGuides(null); }, [user]);

  // 관리자 여부는 서버에 물어봄 (관리자 이메일 목록을 브라우저에 두지 않기 위해)
  useEffect(() => {
    if (!user) { setIsAdmin(false); return; }
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/me", { headers: await authHeader() });
        const data = await res.json();
        if (alive) setIsAdmin(!!data.is_admin);
      } catch { if (alive) setIsAdmin(false); }
    })();
    return () => { alive = false; };
  }, [user]);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
    } catch {
      // 클립보드 권한이 없을 때 대비
      const t = document.createElement("textarea");
      t.value = CONTACT_EMAIL; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); } catch {}
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const name = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "관리자";
  const avatar = user?.user_metadata?.avatar_url;
  const totalDone = progress?.reduce((a, r) => a + r.done, 0) ?? 0;
  const totalAll = progress?.reduce((a, r) => a + r.total, 0) ?? 0;

  // ── 헤더에 놓이는 MY 버튼
  const trigger = (
    <button
      ref={triggerRef}
      className="mp-trigger"
      onClick={() => setOpen(true)}
      aria-haspopup="dialog"
      aria-expanded={open}
      style={{ "--mp-accent": accent }}
      title={user ? `${name} · 마이페이지` : "마이페이지 · 로그인"}
    >
      {user && avatar ? (
        <img src={avatar} alt="" referrerPolicy="no-referrer" className="mp-triggerAvatar" />
      ) : (
        <span className="mp-triggerIcon" aria-hidden="true">◆</span>
      )}
      <span>MY</span>
      {user && syncStatus === "error" && <span className="mp-triggerDot" title="계정 저장 실패" />}
    </button>
  );

  // ── 패널
  const panel = (
    <div className={"mp-root" + (open ? " is-open" : "")} style={{ "--mp-accent": accent }} aria-hidden={!open}>
      <div className="mp-overlay" onClick={() => setOpen(false)} />
      <aside ref={panelRef} className="mp-panel" role="dialog" aria-modal="true" aria-labelledby="mp-title">
        <div className="mp-head">
          <div>
            <div className="mp-kicker">{"//"} OPERATOR PROFILE</div>
            <h2 id="mp-title" className="mp-title">마이페이지</h2>
          </div>
          <button ref={closeRef} className="mp-close" onClick={() => setOpen(false)} aria-label="마이페이지 닫기">✕</button>
        </div>

        <div className="mp-body">
          {/* 1) 로그인 */}
          {!enabled || !ready ? (
            <Section title="로그인">
              <p className="mp-muted">{!enabled ? "로그인 기능을 준비 중이에요. 진행 상황은 이 브라우저에 저장돼요." : "로그인 상태를 확인하는 중이에요..."}</p>
            </Section>
          ) : !user ? (
            <Section title="로그인">
              <p className="mp-muted">
                로그인하지 않아도 모든 기능을 쓸 수 있어요. 로그인하면 체크리스트와 건설 레벨이 계정에 저장돼서
                다른 기기에서도 이어서 쓸 수 있고, 내가 쓴 공략을 모아 볼 수 있어요.
              </p>
              <p className="mp-muted" style={{ fontSize: "10px" }}>
                로그인하면 <Link href="/terms" className="mp-link" onClick={() => setOpen(false)}>서비스 약관</Link>과{" "}
                <Link href="/privacy" className="mp-link" onClick={() => setOpen(false)}>개인정보처리방침</Link>에 동의하는 것으로 봐요.
              </p>
              <button className="mp-primary" disabled={busy}
                onClick={async () => { setBusy(true); await signInWithGoogle(); }}>
                <span className="mp-g">G</span> {busy ? "구글로 이동 중..." : "구글 계정으로 로그인"}
              </button>
            </Section>
          ) : (
            <section className="mp-card mp-profile">
              {avatar
                ? <img src={avatar} alt="" referrerPolicy="no-referrer" className="mp-avatar" />
                : <div className="mp-avatar mp-avatarEmpty">◆</div>}
              <div className="mp-profileText">
                <div className="mp-name">{name}</div>
                <div className="mp-email">{user.email}</div>
                {syncStatus && (
                  <div className={"mp-sync" + (syncStatus === "error" ? " is-error" : syncStatus === "saved" ? " is-ok" : "")}>
                    {SYNC_TEXT[syncStatus]}{syncStatus === "saved" && lastSyncedAt ? ` · ${fmtTime(lastSyncedAt)}` : ""}
                  </div>
                )}
              </div>
              <button className="mp-ghost" disabled={busy}
                onClick={async () => { setBusy(true); await signOut(); setBusy(false); }}>로그아웃</button>
            </section>
          )}

          {/* 관리자 계정에만 보이는 관리자 페이지 바로가기 */}
          {user && isAdmin && (
            <section className="mp-card mp-adminCard">
              <div className="mp-cardHead">
                <span className="mp-cardTitle">관리자</span>
                <span className="mp-adminBadge">ADMIN</span>
              </div>
              <p className="mp-muted">크롤링 관리 페이지로 이동해요. 관리자 계정으로 로그인돼 있으면 비밀번호 입력 없이 바로 열려요.</p>
              <Link href="/admin" className="mp-primary mp-adminBtn" onClick={() => setOpen(false)}>관리자 페이지 열기 →</Link>
            </section>
          )}

          {/* 2) 내 정보 */}
          <Section title="내 정보" sub={user ? null : "로그인하면 볼 수 있어요"}>
            {user ? (
              <>
                <dl className="mp-info">
                  <div><dt>로그인 수단</dt><dd>Google</dd></div>
                  <div><dt>가입일</dt><dd>{fmtDate(user.created_at)}</dd></div>
                  <div><dt>최근 로그인</dt><dd>{fmtDate(user.last_sign_in_at)}</dd></div>
                </dl>

                {progress && (
                  <div className="mp-block">
                    <div className="mp-blockHead">
                      <span>진행 현황</span>
                      <span className="mp-blockNum">{totalDone}<small> / {totalAll}</small></span>
                    </div>
                    {progress.map((r) => (
                      <div key={r.region} className="mp-region">
                        <div className="mp-regionTop">
                          <span style={{ color: r.color }}>{r.region}</span>
                          <span className="mp-muted">건설 Lv.{r.level} · {r.done}/{r.total}</span>
                        </div>
                        <div className="mp-bar">
                          <div style={{ width: `${r.total ? (r.done / r.total) * 100 : 0}%`, background: r.color }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mp-block">
                  <div className="mp-blockHead">
                    <span>내가 쓴 공략</span>
                    <span className="mp-blockNum">{myGuides ? myGuides.length : "-"}<small> 개</small></span>
                  </div>
                  {myGuides === null ? (
                    <p className="mp-muted">불러오는 중...</p>
                  ) : guidesError ? (
                    <p className="mp-error">{guidesError}</p>
                  ) : myGuides.length === 0 ? (
                    <p className="mp-muted">아직 작성한 공략이 없어요. 로그인한 상태로 공략을 쓰면 여기에 모여요.</p>
                  ) : (
                    <ul className="mp-guides">
                      {myGuides.slice(0, 10).map((g) => (
                        <li key={g.id}>
                          <span className="mp-chip">{g.region}</span>
                          <span className="mp-guideTitle">{g.title}</span>
                          <span className="mp-guideDate">{fmtDate(g.created_at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link href="/guides" className="mp-link" onClick={() => setOpen(false)}>공략 DB에서 전체 보기 →</Link>
                </div>
              </>
            ) : (
              <p className="mp-muted">계정 정보, 계정에 저장된 진행 현황, 내가 쓴 공략 목록이 여기에 표시돼요.</p>
            )}
          </Section>

          {/* 3) 문의하기 */}
          <Section title="문의하기">
            <p className="mp-muted">버그 제보나 기능 제안은 메일로 보내 주세요. 사용 중인 기기·브라우저와 화면 캡처를 함께 보내 주시면 빨리 확인할 수 있어요.</p>
            <div className="mp-mail">
              <span className="mp-mailAddr">{CONTACT_EMAIL}</span>
              <div className="mp-mailBtns">
                <a className="mp-primary mp-small" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(MAIL_SUBJECT)}`}>메일 보내기</a>
                <button className="mp-ghost mp-small" onClick={copyEmail}>{copied ? "복사됨 ✓" : "주소 복사"}</button>
              </div>
            </div>
          </Section>

          <nav className="mp-legal">
            <Link href="/privacy" onClick={() => setOpen(false)}>개인정보처리방침</Link>
            <Link href="/terms" onClick={() => setOpen(false)}>서비스 약관</Link>
          </nav>
          <div className="mp-foot">ENDFIELD INDUSTRIES · UNOFFICIAL FAN TOOL</div>
        </div>
      </aside>
    </div>
  );

  return (
    <>
      {trigger}
      {mounted && createPortal(panel, document.body)}
    </>
  );
}
