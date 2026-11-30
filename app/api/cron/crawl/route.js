// Vercel Cron Job — 매일 새벽 3시에 자동 크롤링
export async function GET(req) {
  // Vercel cron 인증 확인
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // 지금 요청이 들어온 주소(배포된 사이트)의 크롤링 API를 호출
    const res = await fetch(
      `${new URL(req.url).origin}/api/crawl`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.CRAWL_SECRET}`,
          "Content-Type": "application/json",
        },
      }
    );
    const data = await res.json();
    console.log("자동 크롤링 완료:", data.message);
    return Response.json({ ok: true, ...data });
  } catch (e) {
    console.error("자동 크롤링 실패:", e.message);
    return Response.json({ error: e.message }, { status: 500 });
  }
}
