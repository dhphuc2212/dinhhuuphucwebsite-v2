export function extractYouTubeId(rawUrl = "") {
  const m = String(rawUrl || "").match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i
  );
  return m ? m[1] : "";
}

export function detectSourceCategory(rawUrl = "", hasMedia = false) {
  const u = String(rawUrl || "").toLowerCase();
  if (hasMedia && !u) return "media";
  if (!u) return "idea";
  if (/(youtube\.com|youtu\.be)/i.test(u)) return "youtube";
  if (/(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)/i.test(u)) return "tiktok";
  if (/(facebook\.com|fb\.watch|fb\.com|m\.facebook\.com)/i.test(u)) return "facebook";
  return "article";
}

export function decodeHtmlEntities(str = "") {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/")
    .replace(/&nbsp;/g, " ");
}

function extractReadableTextFromHtml(html = "") {
  let body = String(html || "");
  const articleMatch =
    body.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    body.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
    body.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (articleMatch) body = articleMatch[1];

  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(nav|header|footer|aside|form|iframe)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|h1|h2|h3|h4|li|br|tr|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const lines = decodeHtmlEntities(body)
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 25);

  return lines.join("\n").slice(0, 15000);
}

export async function fetchYouTubeTranscriptAndDesc(videoId) {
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
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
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

async function fetchTikTokMetadata(rawUrl) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(rawUrl)}`;
    const res = await fetch(oembedUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; DHPSecondBrain/2.0)" }
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const data = await res.json();
    const caption = String(data?.title || "").trim();
    const author = String(data?.author_name || "").trim();
    const title = caption
      ? caption.slice(0, 120)
      : author
      ? `Video TikTok của ${author}`
      : "Video TikTok";
    const snippetParts = [];
    if (author) snippetParts.push(`Tác giả TikTok: ${author}`);
    if (caption) snippetParts.push(`Caption / Mô tả video: ${caption}`);
    return {
      title,
      author,
      snippet: snippetParts.join("\n"),
      articleText: caption
    };
  } catch {
    return null;
  }
}

export async function fetchBasicMetadata(rawUrl) {
  const category = detectSourceCategory(rawUrl);

  if (category === "youtube") {
    const vid = extractYouTubeId(rawUrl);
    if (vid) {
      const ytData = await fetchYouTubeTranscriptAndDesc(vid);
      const snippetParts = [];
      if (ytData.description) snippetParts.push(`Mô tả: ${ytData.description.slice(0, 1200)}`);
      if (ytData.transcript) snippetParts.push(`Nội dung lời thoại (Transcript): ${ytData.transcript}`);
      return {
        category: "youtube",
        title: ytData.title || `Video YouTube (${vid})`,
        snippet: snippetParts.join("\n\n") || "Video YouTube",
        transcript: ytData.transcript,
        description: ytData.description
      };
    }
  }

  if (category === "tiktok") {
    const tk = await fetchTikTokMetadata(rawUrl);
    if (tk) return { category: "tiktok", ...tk };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(rawUrl, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
      }
    });
    clearTimeout(timer);
    if (!res.ok) return { category, title: "", snippet: "", articleText: "" };

    const html = (await res.text()).slice(0, 180000);
    const ogTitle =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch =
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i) ||
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);

    const title = decodeHtmlEntities((ogTitle?.[1] || titleMatch?.[1] || "").trim()).replace(/\s+/g, " ");
    const snippet = decodeHtmlEntities((descMatch?.[1] || "").trim()).replace(/\s+/g, " ");
    const articleText = category === "article" ? extractReadableTextFromHtml(html) : "";

    return {
      category,
      title,
      snippet,
      articleText
    };
  } catch {
    return { category, title: "", snippet: "", articleText: "" };
  }
}
