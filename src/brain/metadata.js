function isYouTubeUrl(rawUrl = "") {
  return /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i.test(
    rawUrl
  );
}

async function fetchBasicMetadata(rawUrl) {
  try {
    if (isYouTubeUrl(rawUrl)) {
      const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`;
      const res = await fetch(oembed, { cf: { cacheTtl: 3600 } });
      if (res.ok) {
        const data = await res.json();
        return {
          title: data.title || "",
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
    return null;
  }
}

export async function summarizeUrlWithGemini(rawUrl, userNote = "", env = {}) {
  const basic = await fetchBasicMetadata(rawUrl);
  if (!env?.GEMINI_API_KEY) {
    return basic;
  }

  const parts = [];
  if (isYouTubeUrl(rawUrl)) {
    parts.push({
      file_data: {
        file_uri: rawUrl,
        mime_type: "video/mp4"
      }
    });
  }

  const promptText = [
    `Đường dẫn nguồn: ${rawUrl}`,
    basic?.title ? `Tiêu đề tham khảo: ${basic.title}` : "",
    basic?.snippet ? `Thông tin nền: ${basic.snippet}` : "",
    userNote ? `Ghi chú bổ sung từ người dùng: ${userNote}` : "",
    `Hãy phân tích nội dung ${
      isYouTubeUrl(rawUrl) ? "video YouTube này" : "liên kết/nội dung này"
    } và trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):`,
    `{"title":"Tiêu đề ngắn gọn tiếng Việt","summary":"Tóm tắt đầy đủ ý chính, số liệu, mốc quan trọng và kiến thức rút ra","tags":["tu_khoa_1","tu_khoa_2"]}`,
    `Lưu ý: Nếu link là Facebook riêng tư hoặc không thể truy cập nội dung trực tiếp thì không bịa nội dung video; chỉ tóm tắt những gì có thật từ ghi chú/thông tin nền và ghi rõ phần nào chưa truy cập được.`
  ]
    .filter(Boolean)
    .join("\n");

  parts.push({ text: promptText });

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      env.GEMINI_API_KEY
    )}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1600
        }
      })
    });

    if (!res.ok) return basic;
    const data = await res.json();
    const rawOut =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("\n")
        .trim() || "";

    const jsonMatch = rawOut.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed && typeof parsed.summary === "string" && parsed.summary.trim()) {
        return {
          title: String(parsed.title || basic?.title || "").trim(),
          summary: parsed.summary.trim(),
          tags: Array.isArray(parsed.tags)
            ? parsed.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
            : []
        };
      }
    }

    if (rawOut) {
      return {
        title: basic?.title || "",
        summary: rawOut,
        tags: []
      };
    }
  } catch {}

  return basic;
}

export async function fetchUrlMetadata(rawUrl) {
  return fetchBasicMetadata(rawUrl);
}
