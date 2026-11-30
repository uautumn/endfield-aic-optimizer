// 개인정보처리방침 / 서비스 약관 공용 레이아웃 (서버 컴포넌트)
import Link from "next/link";
import { SITE_URL } from "@/lib/site";

export const SITE_NAME = "Endfield AIC Optimizer";
export { SITE_URL };
export const CONTACT_EMAIL = "kjwxg7518@gmail.com";

export function H2({ children }) {
  return <h2 className="lg-h2">{children}</h2>;
}

export default function LegalPage({ kicker, title, effectiveDate, children }) {
  return (
    <main className="lg-root">
      <div className="lg-wrap">
        <header className="lg-head">
          <div className="lg-kicker">{"//"} {kicker}</div>
          <h1 className="lg-title">{title}</h1>
          <div className="lg-meta">{SITE_NAME} · 시행일 {effectiveDate}</div>
          <nav className="lg-nav">
            <Link href="/">← 메인으로</Link>
            <Link href="/privacy">개인정보처리방침</Link>
            <Link href="/terms">서비스 약관</Link>
          </nav>
        </header>
        <article className="lg-body">{children}</article>
        <footer className="lg-foot">
          문의: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          <div>ENDFIELD INDUSTRIES · UNOFFICIAL FAN TOOL</div>
        </footer>
      </div>
    </main>
  );
}
