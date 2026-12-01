function extractYouTubeId(rawUrl = "") {
  const m = String(rawUrl || "").match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i
  );
  return m ? m[1] : "";
}

function isYouTubeUrl(rawUrl = "") {
  return Boolean(extractYouTubeId(rawUrl));
}

async function fetchBasicMetadata(rawUrl) {
  const vid = extractYouTubeId(rawUrl);
  try {
    if (vid) {
      const watchUrl = `https://www.youtube.com/watch?v=${vid}`;
      const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
      const res = await fetch(oembed, { cf: { cacheTtl: 3600 } });
      if (res.ok) {
        const data = await res.json();
        return {
          title: data.title || `Video YouTube (${vid})`,
          snippet: data.author_name ? `Kênh: ${data.author_name}` : "Video YouTube"
        };
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(rawUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; DHPSecondBrain/1.0)" }
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const html = (await res.text()).slice(0, 45000);
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);

    const title = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : "";
    const snippet = descMatch ? descMatch[1].replace(/\s+/g, " ").trim() : "";
    return title || snippet ? { title, snippet } : null;
  } catch {
    return vid ? { title: `Video YouTube (${vid})`, snippet: "Video YouTube" } : null;
  }
}

async function callGeminiJson(parts, apiKey) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 1600
      }
    })
  });
  if (!res.ok) return null;

  const data = await res.json();
  const rawOut =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("\n")
      .trim() || "";

  if (!rawOut) return null;
  const jsonMatch = rawOut.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed && typeof parsed.summary === "string" && parsed.summary.trim()) {
        return {
          title: String(parsed.title || "").trim(),
          summary: parsed.summary.trim(),
          tags: Array.isArray(parsed.tags)
            ? parsed.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
            : []
        };
      }
    } catch {}
  }

  return { title: "", summary: rawOut, tags: [] };
}

export async function summarizeUrlWithGemini(rawUrl, userNote = "", env = {}) {
  const basic = await fetchBasicMetadata(rawUrl);
  if (!env?.GEMINI_API_KEY) {
    return basic;
  }

  const yt = isYouTubeUrl(rawUrl);
  const promptText = [
    `Đường dẫn nguồn: ${rawUrl}`,
    basic?.title ? `Tiêu đề tham khảo: ${basic.title}` : "",
    basic?.snippet ? `Thông tin nền: ${basic.snippet}` : "",
    userNote ? `Ghi chú bổ sung từ người dùng: ${userNote}` : "",
    `Hãy phân tích nội dung ${
      yt ? "video YouTube này" : "liên kết/nội dung này"
    } và trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):`,
    `{"title":"Tiêu đề ngắn gọn tiếng Việt","summary":"Tóm tắt đầy đủ ý chính, nội dung cốt lõi, số liệu/mốc quan trọng và bài học rút ra","tags":["tu_khoa_1","tu_khoa_2"]}`,
    `Quy tắc: Không bịa đặt thông tin không có thật. Nếu không truy cập được trọn vẹn nội dung (ví dụ link Facebook riêng tư hoặc video giới hạn), hãy nêu rõ những gì có từ tiêu đề/ghi chú và ghi chú rõ phần nội dung nào chưa đọc được trực tiếp.`
  ]
    .filter(Boolean)
    .join("\n");

  if (yt) {
    const withVideoParts = [
      {
        file_data: {
          file_uri: rawUrl,
          mime_type: "video/mp4"
        }
      },
      { text: promptText }
    ];
    const videoRes = await callGeminiJson(withVideoParts, env.GEMINI_API_KEY);
    if (videoRes && videoRes.summary) {
      return {
        title: videoRes.title || basic?.title || "",
        summary: videoRes.summary,
        tags: videoRes.tags.length > 0 ? videoRes.tags : ["YouTube", "video"]
      };
    }
  }

  const textRes = await callGeminiJson([{ text: promptText }], env.GEMINI_API_KEY);
  if (textRes && textRes.summary) {
    return {
      title: textRes.title || basic?.title || "",
      summary: textRes.summary,
      tags: textRes.tags.length > 0 ? textRes.tags : yt ? ["YouTube", "video"] : []
    };
  }

  return basic;
}

export async function fetchUrlMetadata(rawUrl) {
  return fetchBasicMetadata(rawUrl);
}
