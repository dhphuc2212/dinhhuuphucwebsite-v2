import { corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import { decodeHtmlEntities } from "../brain/extractors.js";

const NEWS_CACHE_KEY = "gaoongdu_news_cache_v1";
const NEWS_CACHE_TTL_SEC = 1200; // 20 minutes auto-refresh
const NEWS_ADMIN_EMAIL = "dhphuc2212@gmail.com";

export const GAOONGDU_CATEGORIES = [
  { key: "news", label: "Tin tức", feedUrl: "https://gaoongdu.vn/blogs/news.atom" },
  { key: "thi-truong-gao", label: "Thị trường gạo", feedUrl: "https://gaoongdu.vn/blogs/thi-truong-gao.atom" },
  { key: "meo-vat-tu-gao", label: "Mẹo vặt từ gạo", feedUrl: "https://gaoongdu.vn/blogs/meo-vat-tu-gao.atom" },
  { key: "van-hoa-va-the-thao", label: "Văn hóa & Thể thao", feedUrl: "https://gaoongdu.vn/blogs/van-hoa-va-the-thao.atom" },
  { key: "xuc-tien-thuong-mai", label: "Xúc tiến thương mại", feedUrl: "https://gaoongdu.vn/blogs/xuc-tien-thuong-mai.atom" },
  { key: "the-gioi", label: "Thế giới", feedUrl: "https://gaoongdu.vn/blogs/the-gioi.atom" }
];

function stripCdata(raw = "") {
  return String(raw || "")
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1")
    .trim();
}

function normalizeImageUrl(raw = "") {
  const s = decodeHtmlEntities(String(raw || "").trim());
  if (!s) return "";
  if (s.startsWith("//")) return `https:${s}`;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/")) return `https://gaoongdu.vn${s}`;
  return "";
}

function extractFirstImageFromHtml(html = "") {
  const decoded = decodeHtmlEntities(html);
  const re = /<img[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(decoded)) !== null) {
    const url = normalizeImageUrl(m[1]);
    if (url && !/data:image|pixel|spacer|icon-16/i.test(url)) {
      return url;
    }
  }
  return "";
}

function extractExcerptFromHtml(html = "", maxLen = 185) {
  const decoded = decodeHtmlEntities(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<figcaption[\s\S]*?<\/figcaption>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!decoded) return "";
  if (decoded.length <= maxLen) return decoded;
  const cut = decoded.slice(0, maxLen).replace(/\s+\S*$/, "");
  return `${cut}…`;
}

export function parseAtomFeedXml(xml = "", category) {
  const items = [];
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  let match;

  while ((match = entryRe.exec(xml)) !== null) {
    const block = match[1];
    const titleRaw = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "";
    const title = decodeHtmlEntities(stripCdata(titleRaw)).replace(/\s+/g, " ").trim();
    if (!title) continue;

    const linkMatch =
      block.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i) ||
      block.match(/<link[^>]+href=["']([^"']+)["']/i);
    const idRaw = block.match(/<id[^>]*>([\s\S]*?)<\/id>/i)?.[1] || "";
    const rawUrl = decodeHtmlEntities((linkMatch?.[1] || stripCdata(idRaw)).trim());
    const url = rawUrl.startsWith("http")
      ? rawUrl
      : rawUrl.startsWith("/")
      ? `https://gaoongdu.vn${rawUrl}`
      : "";
    if (!url) continue;

    const publishedRaw =
      block.match(/<published[^>]*>([^<]+)<\/published>/i)?.[1] ||
      block.match(/<updated[^>]*>([^<]+)<\/updated>/i)?.[1] ||
      "";
    const parsedTime = Date.parse(publishedRaw);
    const publishedAt = Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : "";

    const contentRaw =
      block.match(/<content[^>]*>([\s\S]*?)<\/content>/i)?.[1] ||
      block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ||
      "";
    const htmlBody = stripCdata(contentRaw);
    const image = extractFirstImageFromHtml(htmlBody);
    const excerpt = extractExcerptFromHtml(htmlBody, 185);

    items.push({
      id: `${category.key}:${url.replace(/^https?:\/\/[^/]+/i, "")}`,
      title,
      url,
      categoryKey: category.key,
      categoryLabel: category.label,
      publishedAt,
      publishedMs: Number.isFinite(parsedTime) ? parsedTime : 0,
      image,
      excerpt
    });
  }

  return items;
}

export async function fetchAllGaoOngDuNews() {
  const results = await Promise.allSettled(
    GAOONGDU_CATEGORIES.map(async (cat) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(cat.feedUrl, {
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; DinhHuuPhucWorkSync/1.0)",
            Accept: "application/atom+xml, application/xml, text/xml, */*"
          }
        });
        clearTimeout(timer);
        if (!res.ok) return [];
        const xml = await res.text();
        return parseAtomFeedXml(xml, cat);
      } catch {
        clearTimeout(timer);
        return [];
      }
    })
  );

  const byUrl = new Map();
  for (const r of results) {
    if (r.status !== "fulfilled" || !Array.isArray(r.value)) continue;
    for (const post of r.value) {
      const normUrl = post.url.replace(/\/+$/, "").toLowerCase();
      const existing = byUrl.get(normUrl);
      // Prefer more specific category label over generic "news" when the same article appears in multiple feeds
      if (!existing || (existing.categoryKey === "news" && post.categoryKey !== "news")) {
        byUrl.set(normUrl, post);
      }
    }
  }

  const posts = Array.from(byUrl.values())
    .sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0))
    .slice(0, 80)
    .map(({ publishedMs, ...rest }) => rest);

  const categoryCounts = {};
  for (const cat of GAOONGDU_CATEGORIES) categoryCounts[cat.key] = 0;
  for (const p of posts) {
    categoryCounts[p.categoryKey] = (categoryCounts[p.categoryKey] || 0) + 1;
  }

  return {
    ok: true,
    source: "https://gaoongdu.vn",
    fetchedAt: new Date().toISOString(),
    total: posts.length,
    categories: GAOONGDU_CATEGORIES.map((c) => ({
      key: c.key,
      label: c.label,
      count: categoryCounts[c.key] || 0
    })),
    posts
  };
}

export async function handleWorkNewsRoutes(pathname, request, env) {
  if (pathname !== "/api/work/gaoongdu-news") return null;
  if (request.method === "OPTIONS") return corsPreflight();
  if (request.method !== "GET") return jsonRes({ error: "Method Not Allowed" }, 405);

  const reqUrl = new URL(request.url);
  let forceRefresh = false;
  if (reqUrl.searchParams.get("refresh") === "1") {
    const email = String((await resolveUserEmail(request, env)) || "").trim().toLowerCase();
    forceRefresh = email === NEWS_ADMIN_EMAIL;
  }

  if (!forceRefresh && env?.AUTH_SESSIONS) {
    try {
      const cached = await env.AUTH_SESSIONS.get(NEWS_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.posts) && parsed.posts.length > 0) {
          return jsonRes(parsed, 200, {
            "Cache-Control": "public, max-age=300, s-maxage=900"
          });
        }
      }
    } catch {}
  }

  const fresh = await fetchAllGaoOngDuNews();
  if (fresh.posts.length > 0 && env?.AUTH_SESSIONS) {
    try {
      await env.AUTH_SESSIONS.put(NEWS_CACHE_KEY, JSON.stringify(fresh), {
        expirationTtl: NEWS_CACHE_TTL_SEC
      });
    } catch {}
  }

  return jsonRes(fresh, 200, {
    "Cache-Control": forceRefresh ? "no-store" : "public, max-age=300, s-maxage=900"
  });
}
