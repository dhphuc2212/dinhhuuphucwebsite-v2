import { detectSourceCategory, extractYouTubeId, fetchBasicMetadata } from "./extractors.js";
import { deleteGeminiFile, uploadRemoteVideoToGemini, waitForGeminiFileActive } from "./gemini-files.js";
import { scheduleBackground } from "../shared/host-drive.js";

export const GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-3-flash-preview"
];
const WORKERS_AI_FALLBACK_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const VALID_CATEGORIES = ["idea", "youtube", "facebook", "tiktok", "article", "media", "note"];

function normalizeCategory(cat, fallback = "idea") {
  const c = String(cat || "").toLowerCase().trim();
  return VALID_CATEGORIES.includes(c) ? c : fallback;
}

function parseJsonStructuredOutput(rawOut = "", fallbackCategory = "idea") {
  const text = String(rawOut || "").trim();
  if (!text) return null;

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed && typeof parsed.summary === "string" && parsed.summary.trim()) {
        return {
          title: String(parsed.title || "").trim(),
          category: normalizeCategory(parsed.category, fallbackCategory),
          summary: parsed.summary.trim(),
          tags: Array.isArray(parsed.tags)
            ? parsed.tags.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).slice(0, 8)
            : []
        };
      }
    } catch {}
  }

  return {
    title: "",
    category: fallbackCategory,
    summary: text,
    tags: []
  };
}

export async function callGeminiJson(parts, apiKey, fallbackCategory = "idea") {
  if (!apiKey) return { ok: false, error: "Chưa cấu hình GEMINI_API_KEY" };

  let lastError = "Lỗi kết nối Gemini API";
  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 2400
          }
        })
      });

      if (!res.ok) {
        let errMsg = `HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.error?.message) errMsg = `HTTP ${res.status}: ${errJson.error.message}`;
        } catch {}
        lastError = `${model} (${errMsg})`;
        continue;
      }

      const data = await res.json();
      const rawOut =
        data?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought && typeof p.text === "string")
          .map((p) => p.text)
          .join("\n")
          .trim() || "";

      const parsed = parseJsonStructuredOutput(rawOut, fallbackCategory);
      if (!parsed) {
        lastError = `${model} trả về nội dung rỗng`;
        continue;
      }
      return { ok: true, data: parsed, provider: model };
    } catch (err) {
      lastError = err?.message || "Lỗi kết nối Gemini API";
    }
  }
  return { ok: false, error: lastError };
}

async function callWorkersAiJson(promptText, env, fallbackCategory = "idea") {
  if (!env?.AI) return { ok: false, error: "Chưa bật Cloudflare Workers AI" };
  try {
    const aiRes = await env.AI.run(WORKERS_AI_FALLBACK_MODEL, {
      messages: [
        {
          role: "system",
          content: "Bạn là chuyên gia phân tích kiến thức cá nhân. Luôn trả về ĐÚNG 1 đối tượng JSON hợp lệ, không bọc markdown."
        },
        { role: "user", content: promptText }
      ],
      temperature: 0.25,
      max_tokens: 1800
    });
    const raw = typeof aiRes?.response === "string" ? aiRes.response : JSON.stringify(aiRes || "");
    const parsed = parseJsonStructuredOutput(raw, fallbackCategory);
    if (!parsed) return { ok: false, error: "Workers AI không trả về dữ liệu hợp lệ" };
    return { ok: true, data: parsed, provider: WORKERS_AI_FALLBACK_MODEL };
  } catch (err) {
    return { ok: false, error: err?.message || "Lỗi Workers AI" };
  }
}

export async function analyzeGeminiFileWithAI(
  {
    fileUri = "",
    fileName = "",
    mimeType = "video/mp4",
    displayName = "",
    sourceUrl = "",
    category = "",
    titleHint = "",
    captionHint = "",
    userNote = ""
  },
  env = {},
  ctx = null
) {
  if (!env?.GEMINI_API_KEY) {
    return { ok: false, error: "Chưa cấu hình GEMINI_API_KEY." };
  }

  let activeUri = fileUri;
  let activeMime = mimeType || "video/mp4";

  try {
    if (fileName) {
      const waitRes = await waitForGeminiFileActive(fileName, env.GEMINI_API_KEY, 45000);
      if (!waitRes.ok) {
        return { ok: false, error: waitRes.error || "Video chưa sẵn sàng để AI phân tích." };
      }
      if (waitRes.file?.uri) activeUri = waitRes.file.uri;
      if (waitRes.file?.mimeType) activeMime = waitRes.file.mimeType;
    }

    if (!activeUri) {
      return { ok: false, error: "Thiếu đường dẫn tệp tạm để AI phân tích." };
    }

    const fallbackCat = category || (sourceUrl ? detectSourceCategory(sourceUrl, true) : "media");
    const isVideoOrAudio = /^(video|audio)\//i.test(activeMime);
    const promptText = [
      sourceUrl ? `Đường dẫn nguồn: ${sourceUrl}` : "",
      displayName ? `Tên tệp: ${displayName}` : "",
      titleHint ? `Tiêu đề gốc: ${titleHint}` : "",
      captionHint ? `Caption / Mô tả gốc:\n${captionHint.slice(0, 2000)}` : "",
      userNote ? `Ghi chú từ người dùng: ${userNote}` : "",
      isVideoOrAudio
        ? "Hãy XEM kỹ hình ảnh, chữ trên màn hình và NGHE trọn vẹn lời thoại/âm thanh trong video/audio này. Ghi lại đầy đủ câu chuyện, lập luận, bài học, con số và thông điệp chính để lưu vào Second Brain."
        : "Hãy đọc kỹ toàn bộ chữ, hình ảnh và nội dung trong tệp đính kèm này để lưu vào Second Brain.",
      "Trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):",
      `{"title":"Tiêu đề ngắn gọn, súc tích tiếng Việt","category":"${fallbackCat}","summary":"1. Nội dung chính & lời thoại cốt lõi\\n...\\n2. Các luận điểm / bài học / chi tiết quan trọng\\n...\\n3. Gợi ý áp dụng / Action items\\n...","tags":["tu_khoa_1","tu_khoa_2","tu_khoa_3"]}`,
      "Quy tắc: Viết chi tiết, trung thực với nội dung nghe/xem được trong video/tệp, không bịa đặt."
    ]
      .filter(Boolean)
      .join("\n");

    const parts = [
      {
        file_data: {
          mime_type: activeMime,
          file_uri: activeUri
        }
      },
      { text: promptText }
    ];

    const res = await callGeminiJson(parts, env.GEMINI_API_KEY, fallbackCat);
    if (!res.ok) return res;

    return {
      ok: true,
      data: {
        title: res.data.title || titleHint || displayName || "Video / Tài liệu đã phân tích",
        category: res.data.category || fallbackCat,
        summary: res.data.summary,
        tags: res.data.tags.length ? res.data.tags : [fallbackCat],
        provider: res.provider,
        videoAnalyzed: isVideoOrAudio
      }
    };
  } finally {
    if (fileName && env?.GEMINI_API_KEY) {
      scheduleBackground(ctx, deleteGeminiFile(fileName, env.GEMINI_API_KEY));
    }
  }
}

export async function analyzeUrlWithAI(rawUrl, userNote = "", capturedText = "", env = {}, ctx = null) {
  const basic = await fetchBasicMetadata(rawUrl, env);
  const category = detectSourceCategory(rawUrl);
  const vid = extractYouTubeId(rawUrl);
  const canonicalYtUrl = vid ? `https://www.youtube.com/watch?v=${vid}` : rawUrl;

  // 1) If we resolved a direct public video/audio stream (Facebook / TikTok / Custom Fetcher),
  //    stream it straight into Gemini File API so AI watches & listens to the full video!
  if ((category === "facebook" || category === "tiktok") && basic?.videoUrl && env?.GEMINI_API_KEY) {
    const uploaded = await uploadRemoteVideoToGemini({
      videoUrl: basic.videoUrl,
      mimeType: basic.videoMimeType || "video/mp4",
      displayName: `${category}_video.mp4`,
      headers: basic.videoHeaders || {},
      apiKey: env.GEMINI_API_KEY
    });

    if (uploaded.ok && uploaded.file?.uri) {
      const watched = await analyzeGeminiFileWithAI(
        {
          fileUri: uploaded.file.uri,
          fileName: uploaded.file.name,
          mimeType: uploaded.file.mimeType || basic.videoMimeType || "video/mp4",
          sourceUrl: rawUrl,
          category,
          titleHint: basic.title || "",
          captionHint: [basic.description, capturedText].filter(Boolean).join("\n\n"),
          userNote
        },
        env,
        ctx
      );

      if (watched.ok && watched.data?.summary) {
        return {
          title: watched.data.title || basic.title || "",
          category,
          summary: watched.data.summary,
          tags: watched.data.tags.length ? watched.data.tags : [category, "video"],
          provider: watched.data.provider || GEMINI_MODEL,
          videoAnalyzed: true
        };
      }
    }
  }

  // 2) If Facebook/TikTok blocked access (private Group / login wall) and there is no caption/note to save,
  //    surface a clear actionable message instead of saving an empty/useless record.
  if (basic?.isPrivateBlocked && !capturedText && !userNote) {
    return {
      blocked: true,
      blockReason:
        category === "facebook"
          ? "Video/bài viết Facebook này đang ở chế độ riêng tư (Nhóm kín / Bạn bè) hoặc bị Facebook chặn tự tải. Bạn hãy tải video về máy rồi bấm '📎 Ảnh / Audio / Video / PDF' (hỗ trợ tới 200MB) để AI xem và tóm tắt trọn vẹn nhé!"
          : "Video TikTok này đang ở chế độ riêng tư hoặc bị chặn tự tải. Bạn hãy tải video về máy rồi đính kèm trực tiếp (hỗ trợ tới 200MB) để AI phân tích giúp nhé!"
    };
  }

  const videoNote =
    (category === "facebook" || category === "tiktok") && !basic?.videoUrl
      ? basic?.videoTooLarge
        ? "Video lớn hơn mức tự tải (60MB) — AI đã tóm tắt từ mô tả công khai. Bạn có thể tải video về máy và đính kèm (hỗ trợ tới 200MB) để AI xem trọn vẹn."
        : "Đã tóm tắt từ tiêu đề/mô tả công khai (không trích xuất được luồng video trực tiếp — nếu muốn AI xem và nghe trọn lời thoại, hãy tải video về rồi đính kèm)."
      : "";

  const promptText = [
    `Đường dẫn nguồn: ${canonicalYtUrl}`,
    `Loại nguồn phát hiện: ${category}`,
    basic?.title ? `Tiêu đề gốc: ${basic.title}` : "",
    basic?.author ? `Tác giả / Kênh: ${basic.author}` : "",
    basic?.description ? `Mô tả gốc: ${basic.description.slice(0, 1800)}` : "",
    basic?.transcript ? `Bản ghi lời thoại (Transcript): ${basic.transcript}` : "",
    basic?.articleText ? `Toàn văn bài viết trích xuất được:\n${basic.articleText.slice(0, 14000)}` : "",
    !vid && !basic?.articleText && basic?.snippet ? `Thông tin nền: ${basic.snippet}` : "",
    capturedText ? `Nội dung thu thập trực tiếp từ trang (Bookmarklet):\n${capturedText.slice(0, 10000)}` : "",
    userNote ? `Ghi chú / Ý tưởng thêm từ người dùng: ${userNote}` : "",
    `Hãy phân tích kỹ nội dung trên để lưu vào Second Brain cá nhân. Trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):`,
    `{"title":"Tiêu đề ngắn gọn tiếng Việt","category":"${category}","summary":"Tóm tắt chi tiết có cấu trúc:\\n1. Chủ đề & thông điệp cốt lõi\\n2. Các luận điểm / kiến thức / bước thực hiện chi tiết\\n3. Gợi ý áp dụng / Action items & trích dẫn đáng nhớ","tags":["tu_khoa_1","tu_khoa_2","tu_khoa_3"]}`,
    `Quy tắc: Viết đầy đủ ý để sau này hỏi lại bất kỳ chi tiết nào đều trả lời chính xác. Không bịa thông tin không có trong nguồn.`
  ]
    .filter(Boolean)
    .join("\n");

  if (env?.GEMINI_API_KEY) {
    // YouTube direct native video + audio understanding via Gemini (no server download needed)
    if (vid) {
      const ytVideoPrompt = [
        `Đường dẫn YouTube: ${canonicalYtUrl}`,
        basic?.title ? `Tiêu đề video: ${basic.title}` : "",
        basic?.author ? `Kênh YouTube: ${basic.author}` : "",
        basic?.description ? `Mô tả gốc: ${basic.description.slice(0, 1500)}` : "",
        userNote ? `Ghi chú từ người dùng: ${userNote}` : "",
        "Hãy XEM kỹ hình ảnh và NGHE trọn vẹn lời thoại/thuyết minh trong video YouTube đính kèm này để tóm tắt đầy đủ nội dung cốt lõi, các mốc/ý chính và bài học rút ra cho Second Brain.",
        "Trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):",
        `{"title":"Tiêu đề ngắn gọn, súc tích tiếng Việt","category":"youtube","summary":"1. Chủ đề & tổng quan video\\n...\\n2. Các nội dung, diễn biến / luận điểm chính theo trình tự\\n...\\n3. Bài học rút ra & Gợi ý áp dụng\\n...","tags":["youtube","tu_khoa_2","tu_khoa_3"]}`,
        "Quy tắc: Tóm tắt chi tiết từ nội dung thực tế trong video, không bịa đặt."
      ]
        .filter(Boolean)
        .join("\n");

      const videoRes = await callGeminiJson(
        [{ file_data: { file_uri: canonicalYtUrl, mime_type: "video/mp4" } }, { text: ytVideoPrompt }],
        env.GEMINI_API_KEY,
        "youtube"
      );
      if (videoRes.ok && videoRes.data?.summary?.length > 50) {
        return {
          title: videoRes.data.title || basic?.title || "",
          category: "youtube",
          summary: videoRes.data.summary,
          tags: videoRes.data.tags.length ? videoRes.data.tags : ["youtube", "video"],
          provider: videoRes.provider,
          videoAnalyzed: true
        };
      }
    }

    const textRes = await callGeminiJson([{ text: promptText }], env.GEMINI_API_KEY, category);
    if (textRes.ok && textRes.data?.summary) {
      return {
        title: textRes.data.title || basic?.title || "",
        category: textRes.data.category || category,
        summary: textRes.data.summary,
        tags: textRes.data.tags.length ? textRes.data.tags : [category],
        provider: textRes.provider,
        videoNote
      };
    }
  }

  // Fallback to Cloudflare Workers AI if Gemini is unavailable
  const cfRes = await callWorkersAiJson(promptText, env, category);
  if (cfRes.ok && cfRes.data?.summary) {
    return {
      title: cfRes.data.title || basic?.title || "",
      category: cfRes.data.category || category,
      summary: cfRes.data.summary,
      tags: cfRes.data.tags.length ? cfRes.data.tags : [category],
      provider: cfRes.provider,
      videoNote
    };
  }

  return {
    title: basic?.title || "",
    category,
    summary: capturedText || basic?.articleText || basic?.snippet || "",
    tags: [category],
    provider: "fallback",
    videoNote
  };
}

export async function analyzeTextIdeaWithAI(rawText = "", env = {}) {
  const clean = String(rawText || "").trim();
  if (!clean) return null;

  const promptText = [
    "Người dùng vừa ghi nhanh một ý tưởng / ghi chú cá nhân sau đây để lưu vào Second Brain:",
    `"""\n${clean.slice(0, 12000)}\n"""`,
    "Hãy phân tích, biên tập lại thành bản ghi nhớ mạch lạc, giữ trọn ý gốc, bổ sung cấu trúc rõ ràng và đề xuất bước triển khai. Trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):",
    `{"title":"Tiêu đề ngắn gọn, rõ ý (tiếng Việt)","category":"idea","summary":"1. Ý tưởng / Nội dung cốt lõi\\n...\\n2. Phân tích & Điểm cần lưu ý\\n...\\n3. Bước triển khai đề xuất (Action items)\\n...","tags":["idea","tu_khoa_2","tu_khoa_3"]}`,
    "Lưu ý: category chọn một trong: idea, note, facebook, tiktok, youtube, article tùy nội dung."
  ].join("\n");

  if (env?.GEMINI_API_KEY) {
    const gemRes = await callGeminiJson([{ text: promptText }], env.GEMINI_API_KEY, "idea");
    if (gemRes.ok && gemRes.data?.summary) {
      return { ...gemRes.data, provider: gemRes.provider };
    }
  }

  const cfRes = await callWorkersAiJson(promptText, env, "idea");
  if (cfRes.ok && cfRes.data?.summary) {
    return { ...cfRes.data, provider: cfRes.provider };
  }

  return null;
}

export async function analyzeMediaWithGemini({ base64Data, mimeType, fileName = "", userNote = "", sourceUrl = "" }, env = {}) {
  if (!env?.GEMINI_API_KEY || !base64Data || !mimeType) {
    return { ok: false, error: "Cần GEMINI_API_KEY và dữ liệu ảnh/audio/video hợp lệ." };
  }

  const fallbackCat = sourceUrl ? detectSourceCategory(sourceUrl, true) : "media";
  const promptText = [
    fileName ? `Tên tệp đính kèm: ${fileName}` : "",
    sourceUrl ? `Nguồn liên quan: ${sourceUrl}` : "",
    userNote ? `Ghi chú của người dùng: ${userNote}` : "",
    "Hãy đọc toàn bộ chữ (nếu là ảnh chụp màn hình bài viết Facebook/TikTok/PDF) hoặc nghe & chép lại toàn bộ lời nói/nội dung chính (nếu là audio/video), sau đó phân tích thành bản ghi nhớ có cấu trúc để lưu vào Second Brain.",
    "Trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):",
    `{"title":"Tiêu đề ngắn gọn tiếng Việt","category":"${fallbackCat}","summary":"1. Nội dung trích xuất / Chép lời cốt lõi\\n...\\n2. Phân tích ý chính & bài học\\n...\\n3. Gợi ý áp dụng / Action items\\n...","tags":["tu_khoa_1","tu_khoa_2","tu_khoa_3"]}`
  ]
    .filter(Boolean)
    .join("\n");

  const parts = [
    {
      inline_data: {
        mime_type: mimeType,
        data: base64Data
      }
    },
    { text: promptText }
  ];

  const res = await callGeminiJson(parts, env.GEMINI_API_KEY, fallbackCat);
  if (!res.ok) return res;

  return {
    ok: true,
    data: {
      title: res.data.title || fileName || "Tài liệu đa phương thức",
      category: res.data.category || fallbackCat,
      summary: res.data.summary,
      tags: res.data.tags.length ? res.data.tags : [fallbackCat],
      provider: res.provider
    }
  };
}

export async function checkSystemHealth(env = {}) {
  const checkedAt = new Date().toISOString();

  // Test Gemini API and Cloudflare KV concurrently in parallel!
  const [geminiResult, kvResult] = await Promise.all([
    (async () => {
      const configured = Boolean(env?.GEMINI_API_KEY);
      if (!configured) {
        return { configured: false, ok: false, model: GEMINI_MODEL, latencyMs: 0, error: "Thiếu GEMINI_API_KEY" };
      }
      const t0 = Date.now();
      let lastErr = "Lỗi kết nối Gemini";
      let triedModel = GEMINI_MODEL;
      for (const model of GEMINI_MODELS) {
        triedModel = model;
        try {
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
            env.GEMINI_API_KEY
          )}`;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: "Trả lời đúng 1 chữ: OK" }] }],
              generationConfig: { temperature: 0, maxOutputTokens: 16 }
            })
          });
          if (!res.ok) {
            let msg = `HTTP ${res.status}`;
            try {
              const j = await res.json();
              if (j?.error?.message) msg = `HTTP ${res.status}: ${j.error.message}`;
            } catch {}
            lastErr = msg;
            if (res.status === 404) continue;
            return { configured: true, ok: false, model, latencyMs: Date.now() - t0, error: msg };
          }
          const data = await res.json();
          const sample = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "OK";
          return { configured: true, ok: true, model, latencyMs: Date.now() - t0, sample };
        } catch (err) {
          lastErr = err?.message || "Lỗi kết nối Gemini";
        }
      }
      return {
        configured: true,
        ok: false,
        model: triedModel,
        latencyMs: Date.now() - t0,
        error: lastErr
      };
    })(),

    (async () => {
      const configured = Boolean(env?.AUTH_SESSIONS);
      if (!configured) {
        return { configured: false, ok: false, latencyMs: 0, error: "Thiếu KV binding AUTH_SESSIONS" };
      }
      const t0 = Date.now();
      const testKey = `health_probe:${Date.now().toString(36)}`;
      try {
        await env.AUTH_SESSIONS.put(testKey, "ok", { expirationTtl: 60 });
        const val = await env.AUTH_SESSIONS.get(testKey);
        await env.AUTH_SESSIONS.delete(testKey);
        return {
          configured: true,
          ok: val === "ok",
          binding: "AUTH_SESSIONS",
          latencyMs: Date.now() - t0
        };
      } catch (err) {
        return {
          configured: true,
          ok: false,
          binding: "AUTH_SESSIONS",
          latencyMs: Date.now() - t0,
          error: err?.message || "Lỗi đọc/ghi Cloudflare KV"
        };
      }
    })()
  ]);

  return {
    ok: geminiResult.ok && kvResult.ok,
    parallel: true,
    checkedAt,
    gemini: geminiResult,
    kv: kvResult,
    workersAi: {
      configured: Boolean(env?.AI),
      fallbackModel: WORKERS_AI_FALLBACK_MODEL
    }
  };
}
