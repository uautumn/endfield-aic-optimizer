import { supabase } from "@/lib/supabase";
import { getRequestUser } from "@/lib/authUser";

// 공략 권한 규칙
// - 로그인한 상태로 쓴 공략: user_id가 저장되고, 작성자 본인만 수정·삭제 가능
// - 로그인 없이 쓴 공략(user_id 없음, 기존 공략 포함): 지금처럼 누구나 수정·삭제 가능
// 응답에는 user_id를 그대로 내보내지 않고 is_mine / can_edit만 계산해서 넘김
function withPermissions(guide, me) {
  const { user_id, ...rest } = guide;
  const isMine = !!me && user_id === me.id;
  return { ...rest, is_mine: isMine, can_edit: !user_id || isMine };
}

// supabase/login-setup.sql을 아직 실행 안 해서 guides.user_id 컬럼이 없는 경우
// → 에러 대신 예전 방식(작성자 구분 없음)으로 동작하게 함
const isMissingUserIdColumn = (error) =>
  error && (error.code === "42703" || /user_id/.test(error.message || "")) && /column|does not exist/i.test(error.message || "");

// 수정·삭제 전에 권한 확인 → 문제가 있으면 Response, 괜찮으면 null
async function checkEditPermission(id, me) {
  const { data: guide, error } = await supabase.from("guides").select("user_id").eq("id", id).maybeSingle();
  if (isMissingUserIdColumn(error)) return null;
  if (error) throw new Error(error.message);
  if (!guide) return Response.json({ error: "공략을 찾을 수 없어요." }, { status: 404 });
  if (guide.user_id && guide.user_id !== me?.id) {
    return Response.json({ error: "작성자 본인만 수정·삭제할 수 있어요." }, { status: 403 });
  }
  return null;
}

// 공략글 등록 (이미지 포함)
export async function POST(req) {
  try {
    const me = await getRequestUser(req);
    const { title, region, content, author, imageData, imageType, sourceUrl } = await req.json();

    if (!title || !content) {
      return Response.json({ error: "제목과 내용은 필수예요." }, { status: 400 });
    }

    let imageUrl = null;
    let imageAnalysis = "";
    let urlContent = "";

    // 0. URL이 있으면 내용 스크래핑
    if (sourceUrl && sourceUrl.trim()) {
      try {
        urlContent = await scrapeUrl(sourceUrl.trim());
      } catch (e) {
        console.error("URL 스크래핑 실패:", e.message);
      }
    }

    // 1. 이미지가 있으면 Claude Vision으로 분석
    if (imageData && imageType) {
      const visionRes = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5",
          max_tokens: 1024,
          messages: [{
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: imageType, data: imageData }
              },
              {
                type: "text",
                text: "이 엔드필드 공장 배치 이미지를 분석해서 한국어로 설명해줘. 설비 배치, 컨베이어 연결, 생산 라인 구성을 구체적으로 설명해줘. 400자 이내로."
              }
            ]
          }]
        })
      });

      const visionData = await visionRes.json();
      if (visionRes.ok) {
        imageAnalysis = visionData.content?.find(b => b.type === "text")?.text || "";
      }

      // 2. Supabase Storage에 이미지 저장
      const fileName = `guides/${Date.now()}.${imageType.split("/")[1]}`;
      const imageBuffer = Buffer.from(imageData, "base64");

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("guide-images")
        .upload(fileName, imageBuffer, { contentType: imageType });

      if (!uploadError) {
        const { data: urlData } = supabase.storage
          .from("guide-images")
          .getPublicUrl(fileName);
        imageUrl = urlData.publicUrl;
      }
    }

    // 3. 임베딩 생성 (텍스트 + 이미지 분석 합쳐서)
    const embedInput = `${title}\n${content}${urlContent ? "\n[URL 내용]\n" + urlContent : ""}${imageAnalysis ? "\n[이미지 분석]\n" + imageAnalysis : ""}`;

    const embedRes = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "text-embedding-3-small",
        input: embedInput,
      }),
    });

    const embedData = await embedRes.json();
    if (!embedRes.ok) throw new Error(embedData.error?.message || "임베딩 실패");
    const embedding = embedData.data[0].embedding;

    // 4. Supabase DB에 저장
    const row = {
      title,
      region: region || "공통",
      content: content + (urlContent ? "\n\n[참고 URL 내용]\n" + urlContent : "") + (imageAnalysis ? "\n\n[AI 이미지 분석]\n" + imageAnalysis : ""),
      source_url: sourceUrl || null,
      author: author || "익명",
      image_url: imageUrl,
      embedding,
    };
    const insert = (r, cols) => supabase.from("guides").insert(r).select(cols).single();
    const BASE_COLS = "id, title, region, author, created_at, content, image_url, source_url";

    // 로그인한 상태면 작성자 계정 연결
    let { data, error } = await insert({ ...row, user_id: me?.id ?? null }, BASE_COLS + ", user_id");
    if (isMissingUserIdColumn(error)) {
      ({ data, error } = await insert(row, BASE_COLS));
    }

    if (error) throw new Error(error.message);

    return Response.json({ success: true, guide: withPermissions(data, me) });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

// 공략글 목록 조회
export async function GET(req) {
  try {
    const urlStr = req.url.includes("://") ? req.url : `https://endfield-omtimaizer.vercel.app${req.url}`;
    const { searchParams } = new URL(urlStr);
    const region = searchParams.get("region");
    const mine = searchParams.get("mine") === "1";
    const me = await getRequestUser(req);

    if (mine && !me) {
      return Response.json({ error: "로그인하면 내 공략을 볼 수 있어요." }, { status: 401 });
    }

    const buildQuery = (cols) => {
      let q = supabase
        .from("guides")
        .select(cols)
        .order("created_at", { ascending: false })
        .limit(50);
      if (region && region !== "전체") q = q.eq("region", region);
      if (mine) q = q.eq("user_id", me.id);
      return q;
    };
    const BASE_COLS = "id, title, region, author, created_at, content, image_url, source_url";

    let { data, error } = await buildQuery(BASE_COLS + ", user_id");
    if (isMissingUserIdColumn(error)) {
      if (mine) return Response.json({ guides: [] });
      ({ data, error } = await buildQuery(BASE_COLS));
    }
    if (error) throw new Error(error.message);

    return Response.json({ guides: data.map(g => withPermissions(g, me)) });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

// 공략글 수정
export async function PUT(req) {
  try {
    const { id, title, region, content, author, sourceUrl } = await req.json();
    if (!id || !title || !content) {
      return Response.json({ error: "id, 제목, 내용은 필수예요." }, { status: 400 });
    }

    const me = await getRequestUser(req);
    const denied = await checkEditPermission(id, me);
    if (denied) return denied;

    // 임베딩 재생성
    const embedRes = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "text-embedding-3-small",
        input: `${title}\n${content}`,
      }),
    });
    const embedData = await embedRes.json();
    if (!embedRes.ok) throw new Error(embedData.error?.message || "임베딩 실패");
    const embedding = embedData.data[0].embedding;

    const { data, error } = await supabase
      .from("guides")
      .update({ title, region: region || "공통", content, author: author || "익명", embedding, source_url: sourceUrl || null })
      .eq("id", id)
      .select("id, title, region, author, created_at")
      .single();

    if (error) throw new Error(error.message);
    return Response.json({ success: true, guide: data });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

// 공략글 삭제
export async function DELETE(req) {
  try {
    const urlStr = req.url.includes("://") ? req.url : `https://endfield-omtimaizer.vercel.app${req.url}`;
    const { searchParams } = new URL(urlStr);
    const id = searchParams.get("id");
    if (!id) return Response.json({ error: "id가 필요해요." }, { status: 400 });

    const me = await getRequestUser(req);
    const denied = await checkEditPermission(id, me);
    if (denied) return denied;

    const { error } = await supabase.from("guides").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return Response.json({ success: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
