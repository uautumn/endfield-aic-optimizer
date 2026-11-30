// 서버 전용: 공략에 붙은 출처 URL의 본문 텍스트를 읽어 옴
//  - 사용자가 넣은 주소를 서버가 대신 열어 보는 기능이라, 내부망·로컬 주소는 막음 (SSRF 방지)
//  - 직접 열어서 막히면(나무위키·아카라이브 등) SCRAPER_API_KEY가 있을 때 ScraperAPI로 한 번 더 시도
//  - 실패해도 공략 등록은 계속 되도록, 오류는 메시지만 담아 throw

import { lookup } from "node:dns/promises";
import net from "node:net";

export const URL_SECTION = "[참고 URL 내용]";
const MAX_HTML_BYTES = 1_500_000; // 1.5MB 넘게는 읽지 않음
const MAX_TEXT = 3000;            // 공략 본문에 붙일 최대 글자 수
const MAX_REDIRECTS = 3;
const UA = "Mozilla/5.0 (compatible; AIC-Optimizer/1.0; +https://endfield-omtimaizer.vercel.app)";

// ── 주소 검사 ─────────────────────────────────────
function isPrivateV4(ip) {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||   // CGNAT
    (a === 169 && b === 254) ||             // 링크 로컬 (클라우드 메타데이터 포함)
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19));
}
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) return isPrivateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateV4(mapped[1]);
  const hex = v6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/); // URL이 ::ffff:7f00:1 꼴로 바꿔 놓음
  if (hex) {
    const hi = parseInt(hex[1], 16), lo = parseInt(hex[2], 16);
    return isPrivateV4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff");
}

// 열어도 되는 주소인지 확인하고 URL 객체로 돌려줌
export async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("올바른 URL이 아니에요."); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("http(s) 주소만 읽을 수 있어요.");
  if (u.username || u.password) throw new Error("계정 정보가 들어간 주소는 읽을 수 없어요.");
  if (u.port && !["80", "443"].includes(u.port)) throw new Error("기본 포트(80·443)가 아닌 주소는 읽을 수 없어요.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) throw new Error("내부 주소는 읽을 수 없어요.");
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => {
    throw new Error("주소를 찾을 수 없어요.");
  });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error("내부 주소는 읽을 수 없어요.");
  return u;
}

// ── 응답 읽기 ─────────────────────────────────────
async function readLimited(res) {
  const type = res.headers.get("content-type") || "";
  if (type && !/text\/html|application\/xhtml|text\/plain/i.test(type)) {
    throw new Error("웹 페이지(HTML)가 아니라서 읽을 수 없어요.");
  }
  const reader = res.body.getReader();
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_HTML_BYTES) { await reader.cancel(); break; }
    chunks.push(value);
  }
  const buf = Buffer.concat(chunks);
  // 문자 인코딩: 헤더 → <meta charset> → utf-8
  let charset = (type.match(/charset=([\w-]+)/i) || [])[1];
  if (!charset) charset = (buf.subarray(0, 2048).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1];
  try { return new TextDecoder(charset || "utf-8").decode(buf); }
  catch { return new TextDecoder("utf-8").decode(buf); }
}

async function fetchDirect(raw) {
  let url = raw;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const u = await assertPublicUrl(url); // 리다이렉트될 때마다 다시 검사
    const res = await fetch(u, {
      redirect: "manual",
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "ko,en;q=0.8" },
      signal: AbortSignal.timeout(6000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location"), u).toString();
      continue;
    }
    if (!res.ok) throw new Error(`사이트가 접근을 막았어요 (HTTP ${res.status})`);
    return await readLimited(res);
  }
  throw new Error("리다이렉트가 너무 많아요.");
}

async function fetchViaScraper(raw) {
  const key = process.env.SCRAPER_API_KEY;
  if (!key) return null;
  const host = new URL(raw).hostname;
  const render = /arca\.live|dcinside\.com|namu\.wiki/.test(host);
  const api = `https://api.scraperapi.com?api_key=${key}&url=${encodeURIComponent(raw)}&render=${render}&country_code=kr`;
  const res = await fetch(api, { signal: AbortSignal.timeout(render ? 20000 : 10000) });
  if (!res.ok) throw new Error(`대신 읽기도 실패했어요 (HTTP ${res.status})`);
  return await readLimited(res);
}

// ── HTML → 본문 텍스트 ────────────────────────────
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function htmlToText(html) {
  // 본문 영역이 있으면 그 부분만
  const main = html.match(/<article[\s\S]*?<\/article>/i)?.[0] || html.match(/<main[\s\S]*?<\/main>/i)?.[0] || html.match(/<body[\s\S]*<\/body>/i)?.[0] || html;
  const text = main
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(text)
    .replace(/[ \t ]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

// ── 공개 함수 ─────────────────────────────────────
// 성공하면 본문 텍스트(최대 3000자), 실패하면 이유를 담아 throw
export async function scrapeUrl(raw) {
  await assertPublicUrl(raw); // ScraperAPI로 넘기기 전에도 주소부터 확인
  let html = null, directErr = null;
  try { html = await fetchDirect(raw); } catch (e) { directErr = e; }

  let text = html ? htmlToText(html) : "";
  if (text.length < 100) {
    // 직접 못 읽었거나 내용이 너무 적으면(자바스크립트로 그리는 페이지 등) 대신 읽기
    if (directErr && /URL|주소|포트|http\(s\)|HTML/.test(directErr.message)) throw directErr;
    const viaScraper = await fetchViaScraper(raw).catch((e) => { throw new Error(directErr ? `${directErr.message} / ${e.message}` : e.message); });
    if (viaScraper) text = htmlToText(viaScraper);
    else if (directErr) throw directErr;
  }
  if (text.length < 50) throw new Error("페이지에서 읽을 수 있는 내용이 거의 없어요.");
  return text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + "…" : text;
}

// 공략 본문에서 예전에 붙인 URL 내용 부분만 떼어 냄 (출처 URL을 바꿔 수정할 때)
export function stripUrlSection(content) {
  const start = content.indexOf(`\n\n${URL_SECTION}\n`);
  if (start === -1) return content;
  const after = content.indexOf("\n\n[AI 이미지 분석]\n", start + 1);
  return content.slice(0, start) + (after === -1 ? "" : content.slice(after));
}
