import { corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import { scheduleBackground } from "../shared/host-drive.js";
import { detectSourceCategory } from "./extractors.js";
import {
  GEMINI_MODEL,
  GEMINI_MODELS,
  analyzeMediaWithGemini,
  analyzeTextIdeaWithAI,
  analyzeUrlWithAI,
  checkSystemHealth
} from "./gemini.js";
import {
  getBrainIndex,
  recoverBrainFromHostDrive,
  saveBrainIndex,
  saveMemoryEntry,
  searchRelevantMemories,
  syncBrainToHostDrive,
  updateMemoryEntry
} from "./storage.js";

const ALLOWED_MEDIA_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/mp4",
  "audio/m4a",
  "audio/ogg",
  "audio/webm",
  "video/mp4",
  "video/webm",
  "application/pdf"
]);

async function answerFromStoredBrainWithReasoning(question, memories, env) {
  const contextBlocks = memories.map((m, idx) => {
    const srcLine = m.sourceUrl ? `Nguồn: ${m.sourceUrl}\n` : "";
    const catLine = m.category ? `Phân loại: ${m.category}\n` : "";
    const tagLine = Array.isArray(m.tags) && m.tags.length ? `Từ khóa: ${m.tags.join(", ")}\n` : "";
    return `[Mục #${idx + 1}: ${m.title}]\n${catLine}${srcLine}${tagLine}Nội dung đã lưu:\n${m.summary}`;
  });

  const systemInstruction = [
    "Bạn là Trợ lý Second Brain cá nhân trên dinhhuuphuc.com.",
    "NỘI DUNG CỐT LÕI: Kho kiến thức đã lưu theo tài khoản Google của người dùng là nguồn dữ liệu chính để trả lời.",
    "CÁCH TƯ DUY & TRẢ LỜI:",
    "1. Khi người dùng hỏi về ý tưởng, video YouTube/TikTok, bài viết Facebook/Web hoặc ghi chú đã nạp: ưu tiên trả lời dựa trên các mục đã lưu, tổng hợp mạch lạc và trích rõ tiêu đề mục liên quan.",
    "2. Khi người dùng hỏi về khả năng hệ thống: giải thích ngắn gọn rằng bạn có thể giúp lưu trữ và tự động phân tích ý tưởng, video YouTube, TikTok, bài viết web, ảnh chụp màn hình/audio/video tải lên và bài viết thu thập qua nút Lưu nhanh Facebook/TikTok. Không nhắc tới tên hạ tầng kỹ thuật hay tên mô hình AI nội bộ.",
    "3. Khi thông tin thực tế hoàn toàn chưa có trong kho đã lưu: nói rõ chưa có trong Bộ Não Thứ 2 và không bịa đặt."
  ].join("\n");

  const userPrompt = [
    "KHO KIẾN THỨC ĐÃ LƯU CỦA NGƯỜI DÙNG:",
    contextBlocks.length > 0 ? contextBlocks.join("\n\n---\n\n") : "(Kho đang trống)",
    "",
    `CÂU HỎI CỦA NGƯỜI DÙNG: ${question}`
  ].join("\n");

  if (env?.GEMINI_API_KEY) {
    for (const model of GEMINI_MODELS) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          env.GEMINI_API_KEY
        )}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.35, maxOutputTokens: 1600 }
          })
        });
        if (res.ok) {
          const data = await res.json();
          const text =
            data?.candidates?.[0]?.content?.parts
              ?.map((p) => p.text || "")
              .join("\n")
              .trim() || "";
          if (text) return { reply: text, provider: model };
        }
      } catch {}
    }
  }

  if (env?.AI) {
    const aiRes = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 1500
    });
    const out = aiRes?.response || aiRes;
    if (typeof out === "string" && out.trim()) {
      return { reply: out.trim(), provider: "workers-ai" };
    }
    if (out && typeof out.reply === "string" && out.reply.trim()) {
      return { reply: out.reply.trim(), provider: "workers-ai" };
    }
  }

  return {
    reply: "Thông tin này hiện chưa có trong kho Bộ Não Thứ 2 của bạn.",
    provider: "none"
  };
}

export async function handleSecondBrainRoutes(pathname, request, env, ctx) {
  if (!pathname.startsWith("/api/brain")) return null;
  if (request.method === "OPTIONS") return corsPreflight();

  // Live diagnostic endpoint testing Gemini API + Cloudflare KV in parallel
  if (pathname === "/api/brain/health" && request.method === "GET") {
    const report = await checkSystemHealth(env);
    return jsonRes(report, 200);
  }

  const email = await resolveUserEmail(request, env);
  if (!email) {
    return jsonRes(
      { authenticated: false, items: [], error: "Vui lòng đăng nhập Google để dùng Bộ não thứ 2." },
      200
    );
  }

  if (pathname === "/api/brain" && request.method === "GET") {
    let items = await getBrainIndex(email, env);
    if (items.length === 0) {
      items = await recoverBrainFromHostDrive(email, env);
    }
    return jsonRes({ authenticated: true, email, count: items.length, items });
  }

  const itemMatch = pathname.match(/^\/api\/brain\/item\/([^/]+)$/);
  if (itemMatch && request.method === "GET") {
    const id = decodeURIComponent(itemMatch[1]);
    const raw = await env.AUTH_SESSIONS.get(`brain_item:${email}:${id}`);
    if (!raw) return jsonRes({ error: "Không tìm thấy ghi nhớ." }, 404);
    return jsonRes({ ok: true, item: JSON.parse(raw) });
  }

  if (itemMatch && request.method === "PUT") {
    try {
      const id = decodeURIComponent(itemMatch[1]);
      const body = await request.json();
      const updated = await updateMemoryEntry(email, id, body, env);
      if (!updated) return jsonRes({ error: "Không tìm thấy ghi nhớ cần sửa." }, 404);
      scheduleBackground(ctx, syncBrainToHostDrive(email, env));
      return jsonRes({ ok: true, item: updated });
    } catch {
      return jsonRes({ error: "Không thể cập nhật ghi nhớ lúc này." }, 500);
    }
  }

  if (itemMatch && request.method === "DELETE") {
    const id = decodeURIComponent(itemMatch[1]);
    await env.AUTH_SESSIONS.delete(`brain_item:${email}:${id}`);
    const indexList = await getBrainIndex(email, env);
    const nextList = indexList.filter((it) => it.id !== id);
    await saveBrainIndex(email, nextList, env);
    scheduleBackground(ctx, syncBrainToHostDrive(email, env));
    return jsonRes({ ok: true, id, count: nextList.length });
  }

  if (pathname === "/api/brain" && request.method === "POST") {
    try {
      const body = await request.json();
      const rawContent = String(body.summary || body.content || "").trim();
      const capturedText = String(body.capturedText || "").trim().slice(0, 12000);
      const urlMatch = rawContent.match(/https?:\/\/[^\s)]+/i);
      const sourceUrl = String(body.sourceUrl || (urlMatch ? urlMatch[0] : "")).trim().slice(0, 500);
      const media = body.media && typeof body.media === "object" ? body.media : null;
      const skipAi = Boolean(body.skipAi);

      if (!rawContent && !sourceUrl && !capturedText && !media) {
        return jsonRes({ error: "Vui lòng nhập ý tưởng, đường dẫn hoặc đính kèm ảnh/audio/video." }, 400);
      }

      let title = String(body.title || "").trim().slice(0, 180);
      let summary = rawContent || capturedText;
      let category = String(body.category || detectSourceCategory(sourceUrl, Boolean(media))).toLowerCase().trim();
      let tags = Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).slice(0, 12)
        : [];
      let provider = "";
      let sourceType = body.sourceType || (media ? "ai_media" : capturedText ? "bookmarklet" : sourceUrl ? "ai_url" : skipAi ? "manual" : "ai_idea");

      // 1) Multimodal attachment (screenshot / audio / short video / PDF)
      if (media && media.base64) {
        const mimeType = String(media.mimeType || "").toLowerCase().trim();
        if (!ALLOWED_MEDIA_MIMES.has(mimeType)) {
          return jsonRes({ error: `Định dạng tệp chưa hỗ trợ (${mimeType || "unknown"}).` }, 400);
        }
        const rawB64 = String(media.base64).replace(/^data:[^;]+;base64,/, "");
        if (rawB64.length > 14_500_000) {
          return jsonRes({ error: "Tệp vượt quá giới hạn ~10MB cho một lần phân tích trực tiếp." }, 400);
        }
        const mediaRes = await analyzeMediaWithGemini(
          {
            base64Data: rawB64,
            mimeType,
            fileName: String(media.fileName || "").slice(0, 160),
            userNote: rawContent,
            sourceUrl
          },
          env
        );
        if (!mediaRes.ok) {
          return jsonRes({ error: "AI chưa phân tích được tệp này. Bạn hãy thử lại hoặc chọn tệp khác nhé." }, 502);
        }
        const d = mediaRes.data;
        if (!title && d.title) title = d.title.slice(0, 180);
        summary = rawContent ? `${d.summary}\n\nGhi chú của bạn: ${rawContent}` : d.summary;
        category = body.category || d.category || category;
        if (tags.length === 0 && d.tags?.length) tags = d.tags;
        provider = d.provider || GEMINI_MODEL;
      } else if (!skipAi && (sourceUrl || capturedText)) {
        // 2) URL (YouTube / TikTok / Facebook / Web) or Bookmarklet captured post
        const userNote = sourceUrl ? rawContent.replace(sourceUrl, "").trim() : rawContent;
        const aiMeta = await analyzeUrlWithAI(sourceUrl, userNote, capturedText, env);
        if (aiMeta) {
          if (!title && aiMeta.title) title = aiMeta.title.slice(0, 180);
          if (aiMeta.summary) {
            summary = userNote && !aiMeta.summary.includes(userNote)
              ? `${aiMeta.summary}\n\nGhi chú thêm: ${userNote}`
              : aiMeta.summary;
          }
          if (!body.category && aiMeta.category) category = aiMeta.category;
          if (tags.length === 0 && Array.isArray(aiMeta.tags) && aiMeta.tags.length > 0) {
            tags = aiMeta.tags;
          }
          provider = aiMeta.provider || "";
        }
      } else if (!skipAi && rawContent) {
        // 3) Raw Idea / Personal Note without URL -> AI structures & tags automatically
        const ideaMeta = await analyzeTextIdeaWithAI(rawContent, env);
        if (ideaMeta) {
          if (!title && ideaMeta.title) title = ideaMeta.title.slice(0, 180);
          if (ideaMeta.summary) summary = ideaMeta.summary;
          if (!body.category && ideaMeta.category) category = ideaMeta.category;
          if (tags.length === 0 && ideaMeta.tags?.length) tags = ideaMeta.tags;
          provider = ideaMeta.provider || "";
        }
      }

      const saved = await saveMemoryEntry(
        email,
        { title, summary, tags, sourceUrl, category, sourceType, provider },
        env
      );
      if (saved) {
        scheduleBackground(ctx, syncBrainToHostDrive(email, env));
      }
      return jsonRes({ ok: true, item: saved, provider });
    } catch {
      return jsonRes({ error: "Không thể lưu vào Bộ não thứ 2." }, 500);
    }
  }

  if (pathname === "/api/brain/ask" && request.method === "POST") {
    try {
      const body = await request.json();
      const question = String(body.question || body.message || "").trim();
      if (!question) {
        return jsonRes({ error: "Vui lòng nhập câu hỏi cần tra cứu." }, 400);
      }

      const allIndex = await getBrainIndex(email, env);
      let matched = await searchRelevantMemories(email, question, env, 6);

      if (matched.length === 0 && allIndex.length > 0) {
        const recentIds = allIndex.slice(0, 8).map((it) => it.id);
        const loaded = await Promise.all(
          recentIds.map(async (id) => {
            try {
              const raw = await env.AUTH_SESSIONS.get(`brain_item:${email}:${id}`);
              return raw ? JSON.parse(raw) : null;
            } catch {
              return null;
            }
          })
        );
        matched = loaded.filter(Boolean);
      }

      const { reply, provider } = await answerFromStoredBrainWithReasoning(question, matched, env);
      return jsonRes({ ok: true, reply, provider, matchedCount: matched.length });
    } catch {
      return jsonRes({ error: "Không thể tra cứu Bộ não thứ 2 lúc này." }, 500);
    }
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
