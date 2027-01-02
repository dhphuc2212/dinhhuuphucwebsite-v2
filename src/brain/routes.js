import { corsPreflight, jsonRes, randomId } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import {
  readUserJsonFromHostDrive,
  scheduleBackground,
  writeUserJsonToHostDrive
} from "../shared/host-drive.js";
import { detectSourceCategory, fetchBasicMetadata } from "./extractors.js";
import {
  CLIENT_UPLOAD_CHUNK_BYTES,
  MAX_CLIENT_MEDIA_BYTES,
  initGeminiResumableUpload,
  uploadChunkToGemini
} from "./gemini-files.js";
import {
  GEMINI_MODEL,
  GEMINI_MODELS,
  analyzeGeminiFileWithAI,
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
  "audio/x-m4a",
  "audio/ogg",
  "audio/webm",
  "audio/aac",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/3gpp",
  "application/pdf"
]);

const PROBE_ALLOWED_HOST_RE = /^(?:(?:www|m|web|mbasic|vt|vm)\.)?(?:facebook\.com|fb\.watch|tiktok\.com|youtube\.com|youtu\.be)$/i;

async function answerFromStoredBrainWithReasoning(question, memories, env, history = []) {
  const contextBlocks = memories.map((m, idx) => {
    const srcLine = m.sourceUrl ? `Nguồn: ${m.sourceUrl}\n` : "";
    const catLine = m.category ? `Phân loại: ${m.category}\n` : "";
    const tagLine = Array.isArray(m.tags) && m.tags.length ? `Từ khóa: ${m.tags.join(", ")}\n` : "";
    return `[Mục #${idx + 1}: ${m.title}]\n${catLine}${srcLine}${tagLine}Nội dung đã lưu:\n${m.summary}`;
  });

  const historyBlocks = Array.isArray(history)
    ? history
        .slice(-8)
        .filter((h) => h && typeof h.text === "string" && h.text.trim())
        .map((h) => `${h.role === "user" ? "Người dùng" : "Second Brain AI"}: ${h.text.trim().slice(0, 1200)}`)
    : [];

  const systemInstruction = [
    "Bạn là Trợ lý Second Brain cá nhân trên dinhhuuphuc.com.",
    "NỘI DUNG CỐT LỜI: Kho kiến thức đã lưu theo tài khoản Google của người dùng là nguồn dữ liệu chính để trả lời.",
    "CÁCH TƯ DUY & TRẢ LỜI:",
    "1. Khi người dùng hỏi về ý tưởng, video YouTube/TikTok, bài viết Facebook/Web hoặc ghi chú đã nạp: ưu tiên trả lời dựa trên các mục đã lưu, tổng hợp mạch lạc và trích rõ tiêu đề mục liên quan.",
    "2. Dựa vào lịch sử cuộc trò chuyện hiện tại (nếu có) để hiểu ngữ cảnh câu hỏi nối tiếp.",
    "3. Khi thông tin thực tế hoàn toàn chưa có trong kho đã lưu: nói rõ chưa có trong Bộ Não Thứ 2 và không bịa đặt. Không nhắc tới tên hạ tầng kỹ thuật hay tên mô hình AI nội bộ."
  ].join("\n");

  const userPrompt = [
    "KHO KIẾN THỨC ĐÃ LƯU CỦA NGƯỜI DÙNG:",
    contextBlocks.length > 0 ? contextBlocks.join("\n\n---\n\n") : "(Kho đang trống)",
    historyBlocks.length > 0 ? `\nLỊCH SỬ TRÒ CHUYỆN GẦN ĐÂY TRONG PHIÊN NÀY:\n${historyBlocks.join("\n")}` : "",
    "",
    `CÂU HỎI HIỆN TẠI CỦA NGƯỜI DÙNG: ${question}`
  ]
    .filter((x) => x !== "")
    .join("\n");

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

  // Live diagnostic endpoint testing Gemini API + Cloudflare KV in parallel (plus optional allowlisted social URL probe)
  if (pathname === "/api/brain/health" && request.method === "GET") {
    const reqUrl = new URL(request.url);
    const probeUrl = (reqUrl.searchParams.get("probeUrl") || "").trim();
    if (probeUrl) {
      try {
        const parsed = new URL(probeUrl);
        if (!/^https?:$/i.test(parsed.protocol) || !PROBE_ALLOWED_HOST_RE.test(parsed.hostname)) {
          return jsonRes({ ok: false, error: "Tên miền không nằm trong danh sách kiểm thử." }, 400);
        }
        const meta = await fetchBasicMetadata(probeUrl, env);
        return jsonRes({
          ok: true,
          probe: {
            category: meta?.category || "",
            title: meta?.title || "",
            author: meta?.author || "",
            descriptionPreview: String(meta?.description || meta?.snippet || "").slice(0, 220),
            finalUrl: meta?.finalUrl || probeUrl,
            hasVideoStream: Boolean(meta?.videoUrl),
            nativeAiVideo: Boolean(meta?.nativeAiVideo),
            videoSizeBytes: meta?.videoSizeBytes || 0,
            videoMimeType: meta?.videoMimeType || "",
            videoSource: meta?.videoSource || "",
            videoTooLarge: Boolean(meta?.videoTooLarge),
            isPrivateBlocked: Boolean(meta?.isPrivateBlocked)
          }
        });
      } catch {
        return jsonRes({ ok: false, error: "Đường dẫn kiểm thử không hợp lệ." }, 400);
      }
    }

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

  // Resumable chunked media upload (up to 200 MB) straight to Gemini File API temporary storage
  if (pathname === "/api/brain/media/init" && request.method === "POST") {
    try {
      const body = await request.json();
      const fileName = String(body.fileName || "media.mp4").trim().slice(0, 160);
      const mimeType = String(body.mimeType || "").toLowerCase().trim();
      const fileSize = Number(body.fileSize) || 0;

      if (!ALLOWED_MEDIA_MIMES.has(mimeType)) {
        return jsonRes({ ok: false, error: `Định dạng tệp chưa hỗ trợ (${mimeType || "unknown"}).` }, 400);
      }
      if (fileSize <= 0 || fileSize > MAX_CLIENT_MEDIA_BYTES) {
        return jsonRes(
          { ok: false, error: "Dung lượng tệp vượt quá giới hạn 200MB cho mỗi lần phân tích." },
          400
        );
      }
      if (!env?.GEMINI_API_KEY) {
        return jsonRes({ ok: false, error: "Hệ thống AI chưa sẵn sàng xử lý tệp lớn lúc này." }, 503);
      }

      const uploadUrl = await initGeminiResumableUpload({
        fileName,
        mimeType,
        fileSize,
        apiKey: env.GEMINI_API_KEY
      });
      const uploadId = randomId(18);
      await env.AUTH_SESSIONS.put(
        `brain_upload:${uploadId}`,
        JSON.stringify({ uploadUrl, email, fileName, mimeType, fileSize, createdAt: Date.now() }),
        { expirationTtl: 3600 }
      );

      return jsonRes({
        ok: true,
        uploadId,
        chunkSize: CLIENT_UPLOAD_CHUNK_BYTES,
        maxBytes: MAX_CLIENT_MEDIA_BYTES
      });
    } catch (err) {
      return jsonRes({ ok: false, error: err?.message || "Không khởi tạo được phiên tải tệp." }, 500);
    }
  }

  if (pathname === "/api/brain/media/chunk" && request.method === "PUT") {
    try {
      const reqUrl = new URL(request.url);
      const uploadId = (reqUrl.searchParams.get("uploadId") || "").trim();
      const offset = Number(reqUrl.searchParams.get("offset") || "0") || 0;
      const isFinal = reqUrl.searchParams.get("final") === "1";

      if (!uploadId) {
        return jsonRes({ ok: false, error: "Thiếu mã phiên tải lên." }, 400);
      }
      const rawMeta = await env.AUTH_SESSIONS.get(`brain_upload:${uploadId}`);
      if (!rawMeta) {
        return jsonRes({ ok: false, error: "Phiên tải tệp đã hết hạn. Vui lòng thử tải lại." }, 410);
      }
      const meta = JSON.parse(rawMeta);
      if (meta.email !== email) {
        return jsonRes({ ok: false, error: "Không có quyền sử dụng phiên tải lên này." }, 403);
      }

      const chunkBuf = await request.arrayBuffer();
      if (!chunkBuf || chunkBuf.byteLength <= 0) {
        return jsonRes({ ok: false, error: "Gói dữ liệu tải lên bị rỗng." }, 400);
      }

      const result = await uploadChunkToGemini({
        uploadUrl: meta.uploadUrl,
        bodyStream: chunkBuf,
        contentLength: chunkBuf.byteLength,
        offset,
        isFinal
      });

      if (isFinal) {
        await env.AUTH_SESSIONS.delete(`brain_upload:${uploadId}`);
      }

      return jsonRes({
        ok: true,
        done: Boolean(result.done),
        file: result.file || null
      });
    } catch (err) {
      return jsonRes({ ok: false, error: err?.message || "Lỗi khi gửi phần dữ liệu tệp lên hệ thống." }, 500);
    }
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
      const geminiFile = body.geminiFile && typeof body.geminiFile === "object" ? body.geminiFile : null;
      const skipAi = Boolean(body.skipAi);

      if (!rawContent && !sourceUrl && !capturedText && !media && !geminiFile) {
        return jsonRes({ error: "Vui lòng nhập ý tưởng, đường dẫn hoặc đính kèm ảnh/audio/video." }, 400);
      }

      let title = String(body.title || "").trim().slice(0, 180);
      let summary = rawContent || capturedText;
      let category = String(body.category || detectSourceCategory(sourceUrl, Boolean(media || geminiFile)))
        .toLowerCase()
        .trim();
      let tags = Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).slice(0, 12)
        : [];
      let provider = "";
      let videoAnalyzed = false;
      let videoNote = "";
      let sourceType =
        body.sourceType ||
        (geminiFile || media
          ? "ai_media"
          : capturedText
          ? "bookmarklet"
          : sourceUrl
          ? "ai_url"
          : skipAi
          ? "manual"
          : "ai_idea");

      // 1a) Large uploaded media file via Gemini File API (up to 200 MB)
      if (geminiFile && (geminiFile.uri || geminiFile.name)) {
        const fileRes = await analyzeGeminiFileWithAI(
          {
            fileUri: String(geminiFile.uri || ""),
            fileName: String(geminiFile.name || ""),
            mimeType: String(geminiFile.mimeType || "video/mp4"),
            displayName: String(geminiFile.fileName || "").slice(0, 160),
            sourceUrl,
            category: body.category || "",
            userNote: rawContent
          },
          env,
          ctx
        );
        if (!fileRes.ok) {
          return jsonRes(
            { ok: false, error: fileRes.error || "AI chưa phân tích được tệp này. Bạn hãy thử lại nhé." },
            502
          );
        }
        const d = fileRes.data;
        if (!title && d.title) title = d.title.slice(0, 180);
        summary = rawContent ? `${d.summary}\n\nGhi chú của bạn: ${rawContent}` : d.summary;
        category = body.category || d.category || category;
        if (tags.length === 0 && d.tags?.length) tags = d.tags;
        provider = d.provider || GEMINI_MODEL;
        videoAnalyzed = Boolean(d.videoAnalyzed);
      } else if (media && media.base64) {
        // 1b) Inline small media attachment (≤ 8 MB base64)
        const mimeType = String(media.mimeType || "").toLowerCase().trim();
        if (!ALLOWED_MEDIA_MIMES.has(mimeType)) {
          return jsonRes({ error: `Định dạng tệp chưa hỗ trợ (${mimeType || "unknown"}).` }, 400);
        }
        const rawB64 = String(media.base64).replace(/^data:[^;]+;base64,/, "");
        if (rawB64.length > 14_500_000) {
          return jsonRes({ error: "Tệp vượt quá giới hạn gửi trực tiếp. Vui lòng chọn lại để tải theo mảnh (tới 200MB)." }, 400);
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
        videoAnalyzed = /^(video|audio)\//i.test(mimeType);
      } else if (!skipAi && (sourceUrl || capturedText)) {
        // 2) URL (YouTube / TikTok / Facebook / Web) or Bookmarklet captured post
        const userNote = sourceUrl ? rawContent.replace(sourceUrl, "").trim() : rawContent;
        const aiMeta = await analyzeUrlWithAI(sourceUrl, userNote, capturedText, env, ctx);
        if (aiMeta?.blocked) {
          return jsonRes({ ok: false, blocked: true, error: aiMeta.blockReason }, 200);
        }
        if (aiMeta) {
          if (!title && aiMeta.title) title = aiMeta.title.slice(0, 180);
          if (aiMeta.summary) {
            summary =
              userNote && !aiMeta.summary.includes(userNote)
                ? `${aiMeta.summary}\n\nGhi chú thêm: ${userNote}`
                : aiMeta.summary;
          }
          if (!body.category && aiMeta.category) category = aiMeta.category;
          if (tags.length === 0 && Array.isArray(aiMeta.tags) && aiMeta.tags.length > 0) {
            tags = aiMeta.tags;
          }
          provider = aiMeta.provider || "";
          videoAnalyzed = Boolean(aiMeta.videoAnalyzed);
          videoNote = aiMeta.videoNote || "";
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
      return jsonRes({ ok: true, item: saved, provider, videoAnalyzed, videoNote });
    } catch {
      return jsonRes({ error: "Không thể lưu vào Bộ não thứ 2." }, 500);
    }
  }

  if (pathname === "/api/brain/chats") {
    const kvKey = `brain_chats:${email}`;

    if (request.method === "GET") {
      try {
        const raw = await env.AUTH_SESSIONS.get(kvKey);
        let threads = raw ? JSON.parse(raw)?.threads : null;
        if (!Array.isArray(threads) || threads.length === 0) {
          const backup = await readUserJsonFromHostDrive(email, "second-brain", "chat_history.json", env);
          if (Array.isArray(backup?.threads) && backup.threads.length > 0) {
            threads = backup.threads;
            await env.AUTH_SESSIONS.put(
              kvKey,
              JSON.stringify({ version: 1, email, updatedAt: backup.updatedAt || new Date().toISOString(), threads })
            );
          }
        }
        return jsonRes({
          authenticated: true,
          email,
          threads: Array.isArray(threads) ? threads : []
        });
      } catch {
        return jsonRes({ authenticated: true, email, threads: [] });
      }
    }

    if (request.method === "POST") {
      try {
        const body = await request.json();
        const threads = Array.isArray(body.threads) ? body.threads.slice(0, 40) : [];
        const sanitized = threads.map((t) => ({
          id: String(t.id || randomId(8)).slice(0, 48),
          title: String(t.title || "Phiên hỏi đáp mới").trim().slice(0, 120) || "Phiên hỏi đáp mới",
          updatedAt: t.updatedAt || new Date().toISOString(),
          messages: Array.isArray(t.messages)
            ? t.messages.slice(-80).map((m) => ({
                role: m.role === "user" ? "user" : "bot",
                text: String(m.text || "").slice(0, 12000),
                ts: m.ts || new Date().toISOString()
              }))
            : []
        }));

        const payload = {
          version: 1,
          email,
          updatedAt: new Date().toISOString(),
          threads: sanitized
        };
        await env.AUTH_SESSIONS.put(kvKey, JSON.stringify(payload));
        scheduleBackground(ctx, writeUserJsonToHostDrive(email, "second-brain", "chat_history.json", payload, env));

        return jsonRes({ ok: true, email, count: sanitized.length });
      } catch {
        return jsonRes({ error: "Không thể lưu lịch sử trò chuyện Second Brain." }, 500);
      }
    }

    return jsonRes({ error: "Method Not Allowed" }, 405);
  }

  if (pathname === "/api/brain/ask" && request.method === "POST") {
    try {
      const body = await request.json();
      const question = String(body.question || body.message || "").trim();
      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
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

      const { reply, provider } = await answerFromStoredBrainWithReasoning(question, matched, env, history);
      return jsonRes({ ok: true, reply, provider, matchedCount: matched.length });
    } catch {
      return jsonRes({ error: "Không thể tra cứu Bộ não thứ 2 lúc này." }, 500);
    }
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
