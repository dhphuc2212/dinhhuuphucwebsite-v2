function extractYouTubeId(rawUrl = "") {
  const m = String(rawUrl || "").match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i
  );
  return m ? m[1] : "";
}

function isYouTubeUrl(rawUrl = "") {
  return Boolean(extractYouTubeId(rawUrl));
}

function decodeHtmlEntities(str = "") {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/");
}

async function fetchYouTubeTranscriptAndDesc(videoId) {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title = "";
  let description = "";
  let transcript = "";

  try {
    const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
    const oRes = await fetch(oembed, { cf: { cacheTtl: 3600 } });
    if (oRes.ok) {
      const oData = await oRes.json();
      title = oData.title || "";
    }
  } catch {}

  try {
    const pageRes = await fetch(watchUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
      }
    });
    if (pageRes.ok) {
      const html = await pageRes.text();

      const descMatch = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
      if (descMatch) {
        try {
          description = JSON.parse(`"${descMatch[1]}"`);
        } catch {}
      }

      const captionMatch = html.match(/"captionTracks":(\[.*?\])/);
      if (captionMatch) {
        const tracks = JSON.parse(captionMatch[1]);
        const picked =
          tracks.find((t) => t.languageCode === "vi") ||
          tracks.find((t) => t.languageCode?.startsWith("en")) ||
          tracks[0];

        if (picked?.baseUrl) {
          const capRes = await fetch(picked.baseUrl);
          if (capRes.ok) {
            const xml = await capRes.text();
            const lines = [...xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) =>
              decodeHtmlEntities(m[1]).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
            );
            transcript = lines.filter(Boolean).join(" ").slice(0, 18000);
          }
        }
      }
    }
  } catch {}

  return { title, description, transcript };
}

async function fetchBasicMetadata(rawUrl) {
  const vid = extractYouTubeId(rawUrl);
  if (vid) {
    const ytData = await fetchYouTubeTranscriptAndDesc(vid);
    const snippetParts = [];
    if (ytData.description) snippetParts.push(`Mô tả: ${ytData.description.slice(0, 1200)}`);
    if (ytData.transcript) snippetParts.push(`Nội dung lời thoại (Transcript): ${ytData.transcript}`);
    return {
      title: ytData.title || `Video YouTube (${vid})`,
      snippet: snippetParts.join("\n\n") || "Video YouTube",
      transcript: ytData.transcript,
      description: ytData.description
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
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

    const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "";
    const snippet = descMatch ? decodeHtmlEntities(descMatch[1]).replace(/\s+/g, " ").trim() : "";
    return title || snippet ? { title, snippet } : null;
  } catch {
    return null;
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
        maxOutputTokens: 2200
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

  const vid = extractYouTubeId(rawUrl);
  const canonicalYtUrl = vid ? `https://www.youtube.com/watch?v=${vid}` : rawUrl;

  const promptText = [
    `Đường dẫn nguồn: ${canonicalYtUrl}`,
    basic?.title ? `Tiêu đề video/trang: ${basic.title}` : "",
    basic?.description ? `Mô tả gốc: ${basic.description.slice(0, 1500)}` : "",
    basic?.transcript ? `Bản ghi lời thoại (Transcript): ${basic.transcript}` : "",
    !vid && basic?.snippet ? `Thông tin nền: ${basic.snippet}` : "",
    userNote ? `Ghi chú bổ sung từ người dùng: ${userNote}` : "",
    `Hãy xem kỹ và phân tích toàn bộ nội dung ${
      vid ? "video YouTube này" : "liên kết/nội dung này"
    } để lưu vào bộ nhớ tra cứu cá nhân. Trả về ĐÚNG 1 JSON hợp lệ (không bọc markdown):`,
    `{"title":"Tiêu đề ngắn gọn tiếng Việt","summary":"Tóm tắt chi tiết có cấu trúc: (1) Chủ đề & thông điệp cốt lõi, (2) Các luận điểm / bước thực hiện / bài học chi tiết trong video, (3) Ví dụ, con số hoặc trích dẫn đáng nhớ","tags":["tu_khoa_1","tu_khoa_2"]}`,
    `Quy tắc: Viết chi tiết để sau này người dùng hỏi lại bất kỳ ý nào trong video đều có dữ liệu trả lời đầy đủ. Không bịa đặt nội dung không có trong video.`
  ]
    .filter(Boolean)
    .join("\n");

  // Bước 1: Truyền thẳng URL YouTube chuẩn cho Gemini (không ép mime_type video/mp4 để Gemini tự nhận diện YouTube video)
  if (vid) {
    const directVideoParts = [
      {
        file_data: {
          file_uri: canonicalYtUrl
        }
      },
      { text: promptText }
    ];
    const videoRes = await callGeminiJson(directVideoParts, env.GEMINI_API_KEY);
    if (videoRes && videoRes.summary && videoRes.summary.length > 60) {
      return {
        title: videoRes.title || basic?.title || "",
        summary: videoRes.summary,
        tags: videoRes.tags.length > 0 ? videoRes.tags : ["YouTube", "video"]
      };
    }
  }

  // Bước 2: Fallback phân tích dựa trên Transcript + Mô tả đã bóc tách từ YouTube/Web
  const textRes = await callGeminiJson([{ text: promptText }], env.GEMINI_API_KEY);
  if (textRes && textRes.summary) {
    return {
      title: textRes.title || basic?.title || "",
      summary: textRes.summary,
      tags: textRes.tags.length > 0 ? textRes.tags : vid ? ["YouTube", "video"] : []
    };
  }

  return basic;
}

export async function fetchUrlMetadata(rawUrl) {
  return fetchBasicMetadata(rawUrl);
}
