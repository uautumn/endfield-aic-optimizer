import { supabase } from "@/lib/supabase";
import { getRequestUser } from "@/lib/authUser";

import { isAdmin } from "@/lib/admin";
import { hashPassword, validatePassword } from "@/lib/guidePassword";
import { isMissingColumn, selectWithFallback, withPermissions, checkEditPermission } from "@/lib/guidePermissions";
import { ipHash } from "@/lib/clientIp";
import { findActiveBan, banResponse } from "@/lib/bans";
import { scrapeUrl } from "@/lib/scrapeUrl";

// 권한 규칙은 lib/guidePermissions.js 참고
//   로그인해서 쓴 글 → 계정 주인·관리자 / 익명 글 → 글 비밀번호·관리자 / 옛 익명 글 → 관리자만

// 공략글 등록 (이미지 포함)
export async function POST(req) {
  try {
    const me = await getRequestUser(req);
    const { title, region, content, author, imageData, imageType, sourceUrl, password } = await req.json();

    if (!title || !content) {
      return Response.json({ error: "제목과 내용은 필수예요." }, { status: 400 });
    }
    // 이용 제한(글 작성 금지) 중이면 막기 — 계정 또는 익명 IP 해시 기준
    const myIp = ipHash(req);
    const banned = banResponse(await findActiveBan({ userId: me?.id, ipHash: me ? null : myIp }, "post"), "post");
    if (banned) return banned;

    // 로그인하지 않았으면 글 비밀번호 필수 (나중에 본인이 수정·삭제할 때 씀)
    if (!me) {
      const pwError = validatePassword(password);
      if (pwError) return Response.json({ error: pwError }, { status: 400 });
    }

    let imageUrl = null;
    let imageAnalysis = "";
    let urlContent = "";

    // 0. 출처 URL이 있으면 본문을 읽어 옴 → 게시글에는 안 보이고 source_text 컬럼에만 저장, AI 분석·검색에서 참고
    let urlNote = null;
    if (sourceUrl && sourceUrl.trim()) {
      try {
        urlContent = await scrapeUrl(sourceUrl.trim());
      } catch (e) {
        urlNote = `링크 내용을 읽지 못했어요: ${e.message}`;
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
    const embedInput = `${title}\n${content}${imageAnalysis ? "\n[이미지 분석]\n" + imageAnalysis : ""}${urlContent ? "\n[출처 링크 내용]\n" + urlContent : ""}`;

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
      content: content + (imageAnalysis ? "\n\n[AI 이미지 분석]\n" + imageAnalysis : ""),
      source_url: sourceUrl || null,
      author: author || "익명",
      image_url: imageUrl,
      embedding,
    };
    // 로그인 → 작성자 계정 연결 / 비로그인 → 글 비밀번호 해시 + IP 해시(제재용) 저장
    const owner = me
      ? { user_id: me.id, edit_password_hash: null }
      : { user_id: null, edit_password_hash: await hashPassword(password) };
    const authorIp = me ? {} : { author_ip_hash: myIp };

    const sourceText = urlContent ? { source_text: urlContent } : {};

    // SQL을 아직 실행 안 해서 컬럼이 없으면 있는 컬럼까지만 저장
    const attempts = [
      { ...row, ...owner, ...authorIp, ...sourceText },
      { ...row, ...owner, ...authorIp },
      { ...row, ...owner },
      { ...row, user_id: owner.user_id },
      row,
    ];
    let data, error, used;
    for (const r of attempts) {
      ({ data, error } = await supabase.from("guides").insert(r).select("*").single());
      used = r;
      if (!isMissingColumn(error)) break;
    }

    if (error) throw new Error(error.message);
    if (urlContent && !("source_text" in used)) {
      urlNote = "링크 내용은 읽었지만 저장할 칸이 없어요. Supabase에서 guides-source-text.sql을 실행해 주세요.";
    }

    // 큰 임베딩 배열과 링크 본문은 응답에서 제외
    const { embedding: _omit, source_text: _src, ...saved } = data;
    return Response.json({ success: true, guide: withPermissions(saved, me), url_read: !!urlContent && !urlNote, url_note: urlNote });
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
    const { data, error } = await selectWithFallback(buildQuery);
    if (error) {
      if (mine && isMissingColumn(error)) return Response.json({ guides: [] });
      throw new Error(error.message);
    }
    if (mine && data.length && !("user_id" in data[0])) return Response.json({ guides: [] });

    return Response.json({ guides: data.map(g => withPermissions(g, me)), viewer: { is_admin: isAdmin(me) } });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

// 공략글 수정
export async function PUT(req) {
  try {
    const { id, title, region, content, author, sourceUrl, password } = await req.json();
    if (!id || !title || !content) {
      return Response.json({ error: "id, 제목, 내용은 필수예요." }, { status: 400 });
    }

    const me = await getRequestUser(req);
    const denied = await checkEditPermission(id, me, password);
    if (denied) return denied;

    // 이용 제한(글 작성 금지) 중이면 수정도 막기 (관리자는 제외)
    if (!isAdmin(me)) {
      const banned = banResponse(await findActiveBan({ userId: me?.id, ipHash: me ? null : ipHash(req) }, "post"), "post");
      if (banned) return banned;
    }

    // 출처 URL이 바뀌었으면 새 링크를 다시 읽음 (지웠거나 못 읽으면 예전 링크 내용도 비움)
    const newUrl = (sourceUrl || "").trim();
    let urlRead = false, urlNote = null;
    let prev = (await supabase.from("guides").select("source_url, source_text").eq("id", id).maybeSingle()).data;
    const hasSourceCol = !!prev;
    if (!prev) prev = (await supabase.from("guides").select("source_url").eq("id", id).maybeSingle()).data;
    let sourceText = prev?.source_text || "";
    const urlChanged = (prev?.source_url || "") !== newUrl;
    if (urlChanged) {
      sourceText = "";
      if (newUrl) {
        try {
          sourceText = await scrapeUrl(newUrl);
          urlRead = hasSourceCol;
          if (!hasSourceCol) urlNote = "링크 내용은 읽었지만 저장할 칸이 없어요. Supabase에서 guides-source-text.sql을 실행해 주세요.";
        } catch (e) {
          urlNote = `링크 내용을 읽지 못했어요: ${e.message}`;
        }
      }
    }

    // 임베딩 재생성
    const embedRes = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "text-embedding-3-small",
        input: `${title}\n${content}${sourceText ? "\n[출처 링크 내용]\n" + sourceText : ""}`,
      }),
    });
    const embedData = await embedRes.json();
    if (!embedRes.ok) throw new Error(embedData.error?.message || "임베딩 실패");
    const embedding = embedData.data[0].embedding;

    const patch = { title, region: region || "공통", content, author: author || "익명", embedding, source_url: newUrl || null };
    if (urlChanged && hasSourceCol) patch.source_text = sourceText || null;
    const { data, error } = await supabase
      .from("guides")
      .update(patch)
      .eq("id", id)
      .select("id, title, region, author, created_at")
      .single();

    if (error) throw new Error(error.message);
    return Response.json({ success: true, guide: data, url_read: urlRead, url_note: urlNote });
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
    const { password } = await req.json().catch(() => ({})); // 익명 글이면 본문에 글 비밀번호
    const denied = await checkEditPermission(id, me, password);
    if (denied) return denied;

    const { error } = await supabase.from("guides").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return Response.json({ success: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
