import { MAX_AUTO_FETCH_VIDEO_BYTES } from "./gemini-files.js";

const MOBILE_SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const DESKTOP_CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return "";
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return "";
      }
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, "/")
    .replace(/&nbsp;/g, " ");
}

function unescapeJsonUrl(raw = "") {
  return decodeHtmlEntities(
    String(raw || "")
      .replace(/\\u0026/gi, "&")
      .replace(/\\u003d/gi, "=")
      .replace(/\\u0025/gi, "%")
      .replace(/\\\//g, "/")
      .trim()
  );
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

function extractMetaTags(html = "") {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i) ||
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const ogVideo =
    html.match(/<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/i);

  const rawTitle = decodeHtmlEntities((ogTitle?.[1] || titleMatch?.[1] || "").trim()).replace(/\s+/g, " ");
  const rawDesc = decodeHtmlEntities((descMatch?.[1] || "").trim()).replace(/\s+/g, " ");
  const rawVideo = ogVideo?.[1] ? unescapeJsonUrl(ogVideo[1]) : "";

  return {
    title: rawTitle,
    description: rawDesc,
    ogVideo: rawVideo
  };
}

function isFacebookGenericLoginTitle(title = "") {
  const t = String(title || "").trim().toLowerCase();
  return (
    !t ||
    t === "facebook" ||
    t === "log in or sign up" ||
    t === "log into facebook" ||
    t === "đăng nhập hoặc đăng ký" ||
    t === "đăng nhập facebook" ||
    /^log in to facebook/i.test(t) ||
    /^error\b/i.test(t)
  );
}

async function probePlayableVideoUrl(candidateUrl, extraHeaders = {}) {
  if (!candidateUrl || !/^https?:\/\//i.test(candidateUrl)) return null;
  const baseHeaders = {
    "User-Agent": MOBILE_SAFARI_UA,
    Accept: "*/*",
    ...extraHeaders
  };

  // Try HEAD first (fast on Facebook CDN & standard servers)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(candidateUrl, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: baseHeaders
    });
    clearTimeout(timer);
    if (res.ok) {
      const mime = (res.headers.get("content-type") || "video/mp4").split(";")[0].trim().toLowerCase();
      const size = Number(res.headers.get("content-length") || "0") || 0;
      if (/^(video|audio)\//i.test(mime) || mime === "application/octet-stream") {
        return {
          url: res.url || candidateUrl,
          mimeType: mime === "application/octet-stream" ? "video/mp4" : mime,
          sizeBytes: size,
          tooLarge: size > MAX_AUTO_FETCH_VIDEO_BYTES
        };
      }
    }
  } catch {}

  // Fallback to tiny Range GET (required by TikTok CDN which rejects HEAD)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(candidateUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { ...baseHeaders, Range: "bytes=0-1023" }
    });
    clearTimeout(timer);
    try { await res.body?.cancel?.(); } catch {}
    if (!res.ok && res.status !== 206) return null;

    const mime = (res.headers.get("content-type") || "video/mp4").split(";")[0].trim().toLowerCase();
    if (!/^(video|audio)\//i.test(mime) && mime !== "application/octet-stream") {
      return null;
    }
    const rangeHdr = res.headers.get("content-range") || "";
    const rangeTotalMatch = rangeHdr.match(/\/(\d+)$/);
    const size = rangeTotalMatch
      ? Number(rangeTotalMatch[1]) || 0
      : Number(res.headers.get("content-length") || "0") || 0;
    return {
      url: res.url || candidateUrl,
      mimeType: mime === "application/octet-stream" ? "video/mp4" : mime,
      sizeBytes: size,
      tooLarge: size > MAX_AUTO_FETCH_VIDEO_BYTES
    };
  } catch {
    return null;
  }
}

/**
 * Optional external video fetcher hook (e.g., user's own yt-dlp VPS or Cloudflare Tunnel service).
 * Configure env.VIDEO_FETCHER_URL (and optionally env.VIDEO_FETCHER_TOKEN) in Cloudflare Worker settings.
 * Expected JSON response: { ok, videoUrl, audioUrl, mimeType, title, description, author }
 */
async function fetchFromCustomVideoFetcher(rawUrl, env = {}) {
  const endpoint = String(env?.VIDEO_FETCHER_URL || "").trim();
  if (!endpoint || !/^https?:\/\//i.test(endpoint)) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const target = endpoint.includes("?")
      ? `${endpoint}&url=${encodeURIComponent(rawUrl)}`
      : `${endpoint}?url=${encodeURIComponent(rawUrl)}`;
    const headers = { Accept: "application/json" };
    if (env?.VIDEO_FETCHER_TOKEN) {
      headers.Authorization = `Bearer ${env.VIDEO_FETCHER_TOKEN}`;
    }
    const res = await fetch(target, { headers, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;

    const data = await res.json();
    const mediaUrl = data?.audioUrl || data?.videoUrl || "";
    if (!mediaUrl && !data?.title && !data?.description) return null;
    return {
      title: String(data?.title || "").trim(),
      author: String(data?.author || "").trim(),
      description: String(data?.description || "").trim(),
      snippet: String(data?.description || data?.title || "").trim(),
      videoUrl: String(mediaUrl || "").trim(),
      videoMimeType: String(data?.mimeType || (data?.audioUrl ? "audio/mp4" : "video/mp4")).trim(),
      videoSource: "custom_fetcher"
    };
  } catch {
    return null;
  }
}

function extractFacebookStreamCandidatesFromHtml(html = "") {
  const candidates = [];
  const seen = new Set();
  const push = (raw) => {
    const clean = unescapeJsonUrl(raw);
    if (!clean || !/^https?:\/\//i.test(clean) || seen.has(clean)) return;
    if (!/fbcdn\.net|\.mp4/i.test(clean)) return;
    seen.add(clean);
    candidates.push(clean);
  };

  // Prefer SD streams first (lighter, faster for AI, always includes muxed audio + video)
  const orderedKeys = [
    "browser_native_sd_url",
    "playable_url",
    "sd_src",
    "sd_src_no_ratelimit",
    "browser_native_hd_url",
    "playable_url_quality_hd",
    "hd_src",
    "hd_src_no_ratelimit"
  ];

  for (const key of orderedKeys) {
    const re = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`, "g");
    let m;
    while ((m = re.exec(html)) !== null) {
      push(m[1]);
      if (candidates.length >= 6) break;
    }
  }

  return candidates;
}

export async function fetchFacebookMetadata(rawUrl, env = {}) {
  // 1) Optional custom fetcher (yt-dlp / VPS / Tunnel) if user configured VIDEO_FETCHER_URL
  const custom = await fetchFromCustomVideoFetcher(rawUrl, env);
  if (custom?.videoUrl) {
    const probed = await probePlayableVideoUrl(custom.videoUrl);
    if (probed && !probed.tooLarge) {
      return {
        category: "facebook",
        title: custom.title || "Video Facebook",
        author: custom.author || "",
        description: custom.description || "",
        snippet: custom.snippet || custom.description || "",
        articleText: custom.description || "",
        videoUrl: probed.url,
        videoMimeType: probed.mimeType || custom.videoMimeType,
        videoSizeBytes: probed.sizeBytes,
        videoSource: "custom_fetcher"
      };
    }
  }

  let bestTitle = "";
  let bestDesc = "";
  let finalUrl = rawUrl;
  let videoUrl = "";
  let videoMimeType = "video/mp4";
  let videoSizeBytes = 0;
  let videoSource = "";
  let videoTooLarge = false;
  let sawLoginWall = false;

  const isLikelyVideoLink = /\/(reel|reels|watch|videos?|share\/[vr])\b|fb\.watch/i.test(rawUrl);

  // 2) Lightweight Mobile Safari fetch (often returns ~8 KB HTML with direct og:video MP4 + title + desc!)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const mobRes = await fetch(rawUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": MOBILE_SAFARI_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8"
      }
    });
    clearTimeout(timer);
    if (mobRes.ok) {
      finalUrl = mobRes.url || finalUrl;
      if (/\/login(\.php|\b)/i.test(finalUrl)) sawLoginWall = true;
      const html = (await mobRes.text()).slice(0, 350000);
      const meta = extractMetaTags(html);

      if (!isFacebookGenericLoginTitle(meta.title)) {
        bestTitle = meta.title.replace(/\s*\|\s*Facebook\s*$/i, "").trim();
      }
      if (meta.description) bestDesc = meta.description;

      const candidates = [];
      if (meta.ogVideo) candidates.push(meta.ogVideo);
      candidates.push(...extractFacebookStreamCandidatesFromHtml(html));

      for (const cand of candidates.slice(0, 4)) {
        const probed = await probePlayableVideoUrl(cand);
        if (probed) {
          if (probed.tooLarge) {
            videoTooLarge = true;
            continue;
          }
          videoUrl = probed.url;
          videoMimeType = probed.mimeType;
          videoSizeBytes = probed.sizeBytes;
          videoSource = "facebook_mobile";
          break;
        }
      }
    }
  } catch {}

  // 3) Desktop Chrome navigation probe (needed when Mobile HTML lacked stream URL or redirected to /reel/ / /watch/)
  if (!videoUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const deskRes = await fetch(rawUrl, {
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": DESKTOP_CHROME_UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Sec-Fetch-Dest": "document"
        }
      });
      clearTimeout(timer);
      if (deskRes.ok) {
        finalUrl = deskRes.url || finalUrl;
        if (/\/login(\.php|\b)/i.test(finalUrl)) sawLoginWall = true;
        // Facebook desktop reel/watch pages embed video JSON later in the document (~600-900KB)
        const html = (await deskRes.text()).slice(0, 1200000);
        const meta = extractMetaTags(html);

        if (!bestTitle && !isFacebookGenericLoginTitle(meta.title)) {
          bestTitle = meta.title.replace(/\s*\|\s*Facebook\s*$/i, "").trim();
        }
        if (!bestDesc && meta.description) bestDesc = meta.description;

        const candidates = extractFacebookStreamCandidatesFromHtml(html);
        if (meta.ogVideo && !candidates.includes(meta.ogVideo)) {
          candidates.unshift(meta.ogVideo);
        }

        for (const cand of candidates.slice(0, 4)) {
          const probed = await probePlayableVideoUrl(cand);
          if (probed) {
            if (probed.tooLarge) {
              videoTooLarge = true;
              continue;
            }
            videoUrl = probed.url;
            videoMimeType = probed.mimeType;
            videoSizeBytes = probed.sizeBytes;
            videoSource = "facebook_desktop";
            break;
          }
        }
      }
    } catch {}
  }

  const isPrivateBlocked = !videoUrl && !bestTitle && !bestDesc && (sawLoginWall || isLikelyVideoLink);

  return {
    category: "facebook",
    finalUrl,
    title: bestTitle,
    description: bestDesc,
    snippet: bestDesc || bestTitle,
    articleText: bestDesc,
    videoUrl,
    videoMimeType,
    videoSizeBytes,
    videoSource,
    videoTooLarge,
    isLikelyVideoLink,
    isPrivateBlocked
  };
}

export async function fetchYouTubeTranscriptAndDesc(videoId) {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title = "";
  let author = "";
  let description = "";
  let transcript = "";

  try {
    const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
    const oRes = await fetch(oembed, { cf: { cacheTtl: 3600 } });
    if (oRes.ok) {
      const oData = await oRes.json();
      title = oData.title || "";
      author = oData.author_name || "";
    }
  } catch {}

  try {
    const pageRes = await fetch(watchUrl, {
      headers: {
        "User-Agent": DESKTOP_CHROME_UA,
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

  return { title, author, description, transcript };
}

export async function fetchTikTokMetadata(rawUrl, env = {}) {
  // 1) Optional custom fetcher first if configured
  const custom = await fetchFromCustomVideoFetcher(rawUrl, env);
  if (custom?.videoUrl) {
    const probed = await probePlayableVideoUrl(custom.videoUrl);
    if (probed && !probed.tooLarge) {
      return {
        category: "tiktok",
        title: custom.title || "Video TikTok",
        author: custom.author || "",
        description: custom.description || "",
        snippet: custom.snippet || custom.description || "",
        articleText: custom.description || "",
        videoUrl: probed.url,
        videoMimeType: probed.mimeType || custom.videoMimeType,
        videoSizeBytes: probed.sizeBytes,
        videoSource: "custom_fetcher"
      };
    }
  }

  let title = "";
  let author = "";
  let caption = "";
  let finalUrl = rawUrl;
  let videoUrl = "";
  let videoMimeType = "video/mp4";
  let videoSizeBytes = 0;
  let videoSource = "";
  let videoHeaders = {};
  let videoTooLarge = false;

  // 2) Direct TikTok watch page (__UNIVERSAL_DATA_FOR_REHYDRATION__ + session cookie for TikTok CDN)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const pageRes = await fetch(rawUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": DESKTOP_CHROME_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8"
      }
    });
    clearTimeout(timer);
    if (pageRes.ok) {
      finalUrl = pageRes.url || finalUrl;
      const setCookies =
        typeof pageRes.headers.getSetCookie === "function"
          ? pageRes.headers.getSetCookie()
          : (pageRes.headers.get("set-cookie") || "").split(/,(?=[^;]+=[^;]+)/);
      const cookieHeader = setCookies
        .map((c) => String(c || "").split(";")[0].trim())
        .filter(Boolean)
        .join("; ");

      const html = (await pageRes.text()).slice(0, 750000);
      const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
      if (m) {
        try {
          const parsed = JSON.parse(m[1]);
          const item =
            parsed?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct ||
            parsed?.__DEFAULT_SCOPE__?.["webapp.reflow.video.detail"]?.itemInfo?.itemStruct;
          if (item) {
            if (!caption && item.desc) caption = String(item.desc).trim();
            if (!author && (item.author?.nickname || item.author?.uniqueId)) {
              author = String(item.author.nickname || item.author.uniqueId).trim();
            }
            const streamCandidates = [
              item.video?.playAddr,
              item.video?.downloadAddr,
              ...(Array.isArray(item.video?.bitrateInfo)
                ? item.video.bitrateInfo.flatMap((b) => b?.PlayAddr?.UrlList || [])
                : [])
            ].filter((u) => typeof u === "string" && /^https?:\/\//i.test(u));

            const tkHeaders = {
              "User-Agent": DESKTOP_CHROME_UA,
              Referer: "https://www.tiktok.com/",
              ...(cookieHeader ? { Cookie: cookieHeader } : {})
            };

            for (const cand of streamCandidates.slice(0, 3)) {
              const probed = await probePlayableVideoUrl(cand, tkHeaders);
              if (probed) {
                if (probed.tooLarge) {
                  videoTooLarge = true;
                  continue;
                }
                videoUrl = probed.url;
                videoMimeType = probed.mimeType;
                videoSizeBytes = probed.sizeBytes;
                videoSource = "tiktok_direct";
                videoHeaders = tkHeaders;
                break;
              }
            }
          }
        } catch {}
      }
    }
  } catch {}

  // 3) Public TikWM API fallback (POST form-encoded for direct no-watermark MP4 video + caption)
  if (!videoUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7500);
      const apiRes = await fetch("https://www.tikwm.com/api/", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "User-Agent": DESKTOP_CHROME_UA,
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: `url=${encodeURIComponent(finalUrl || rawUrl)}`
      });
      clearTimeout(timer);
      if (apiRes.ok) {
        const json = await apiRes.json();
        const d = json?.data;
        if (d) {
          if (!caption && d.title) caption = String(d.title).trim();
          if (!author && (d.author?.nickname || d.author?.unique_id)) {
            author = String(d.author.nickname || d.author.unique_id).trim();
          }
          const candidateVideo = d.play || d.wmplay || d.music || "";
          if (candidateVideo && /^https?:\/\//i.test(candidateVideo)) {
            const probed = await probePlayableVideoUrl(candidateVideo);
            if (probed) {
              if (probed.tooLarge) {
                videoTooLarge = true;
              } else {
                videoUrl = probed.url;
                videoMimeType = probed.mimeType;
                videoSizeBytes = probed.sizeBytes;
                videoSource = "tikwm";
              }
            }
          }
        }
      }
    } catch {}
  }

  // 4) TikTok oEmbed fallback for caption & author
  if (!caption || !author) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(finalUrl || rawUrl)}`;
      const res = await fetch(oembedUrl, {
        signal: controller.signal,
        headers: { "User-Agent": DESKTOP_CHROME_UA, Accept: "application/json" }
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (!caption) caption = String(data?.title || "").trim();
        if (!author) author = String(data?.author_name || "").trim();
      }
    } catch {}
  }

  title = caption
    ? caption.slice(0, 120)
    : author
    ? `Video TikTok của ${author}`
    : "";

  const snippetParts = [];
  if (author) snippetParts.push(`Tác giả TikTok: ${author}`);
  if (caption) snippetParts.push(`Caption / Mô tả video: ${caption}`);

  return {
    category: "tiktok",
    finalUrl,
    title,
    author,
    description: caption,
    snippet: snippetParts.join("\n"),
    articleText: caption,
    videoUrl,
    videoMimeType,
    videoSizeBytes,
    videoSource,
    videoHeaders,
    videoTooLarge,
    isLikelyVideoLink: true,
    isPrivateBlocked: !videoUrl && !caption && !author
  };
}

export async function fetchBasicMetadata(rawUrl, env = {}) {
  const category = detectSourceCategory(rawUrl);

  if (category === "youtube") {
    const vid = extractYouTubeId(rawUrl);
    if (vid) {
      const ytData = await fetchYouTubeTranscriptAndDesc(vid);
      const snippetParts = [];
      if (ytData.author) snippetParts.push(`Kênh YouTube: ${ytData.author}`);
      if (ytData.description) snippetParts.push(`Mô tả: ${ytData.description.slice(0, 1200)}`);
      if (ytData.transcript) snippetParts.push(`Nội dung lời thoại (Transcript): ${ytData.transcript}`);
      return {
        category: "youtube",
        finalUrl: `https://www.youtube.com/watch?v=${vid}`,
        title: ytData.title || `Video YouTube (${vid})`,
        author: ytData.author || "",
        snippet: snippetParts.join("\n\n") || "Video YouTube",
        transcript: ytData.transcript,
        description: ytData.description,
        videoSource: "youtube_native_ai",
        nativeAiVideo: true
      };
    }
  }

  if (category === "tiktok") {
    return await fetchTikTokMetadata(rawUrl, env);
  }

  if (category === "facebook") {
    return await fetchFacebookMetadata(rawUrl, env);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(rawUrl, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": DESKTOP_CHROME_UA,
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
      }
    });
    clearTimeout(timer);
    if (!res.ok) return { category, title: "", snippet: "", articleText: "" };

    const html = (await res.text()).slice(0, 180000);
    const meta = extractMetaTags(html);
    const articleText = category === "article" ? extractReadableTextFromHtml(html) : "";

    return {
      category,
      title: meta.title,
      snippet: meta.description,
      articleText
    };
  } catch {
    return { category, title: "", snippet: "", articleText: "" };
  }
}
