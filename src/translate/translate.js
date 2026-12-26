import { corsPreflight, jsonRes } from "../shared/http.js";

const MAX_ITEMS_PER_REQUEST = 80;
const MAX_TEXT_LEN = 1200;
const MAX_CHUNK_CHARS = 1800;
const CACHE_TTL_SEC = 7 * 24 * 60 * 60;

// Bản dịch chuẩn cố định cho tên riêng, nhãn ngắn & tên Mini Game để dịch tự nhiên nhất
const FIXED_VI_TO_EN = {
  "Đinh Hữu Phúc": "Dinh Huu Phuc",
  "Đinh Hữu Phúc.": "Dinh Huu Phuc.",
  "Đinh Hữu Phúc — Profile": "Dinh Huu Phuc — Profile",
  "© 2026 Đinh Hữu Phúc.": "© 2026 Dinh Huu Phuc.",
  "Gạo Ông Du": "Gao Ong Du",
  "Cờ Caro": "Caro",
  "⭕❌ Cờ Caro": "⭕❌ Caro",
  "Cờ Vua": "Chess",
  "♟️ Cờ Vua": "♟️ Chess",
  "Rắn săn mồi": "Snake",
  "🐍 Rắn săn mồi": "🐍 Snake",
  "Đấu với Máy (AI)": "Play vs AI",
  "2 Người chơi cùng máy": "2 Players (Local)",
  "Dễ": "Easy",
  "Trung bình": "Medium",
  "Khó": "Hard",
  "Siêu khó": "Extreme",
  "Cá nhân": "Profile",
  "Công việc": "Work",
  "Công cụ": "Tools",
  "Giao diện": "Theme",
  "Ngôn ngữ": "Language",
  "STT": "#",
  "Đi lại": "Undo",
  "Ván mới": "New Game",
  "Tạm dừng": "Pause",
  "Tiếp tục": "Resume"
};

const BRAND_TOKENS = [
  ["Đinh Hữu Phúc", "DHPNAME0", "Dinh Huu Phuc"],
  ["Gạo Ông Du", "DHPNAME1", "Gao Ong Du"],
  ["dinhhuuphuc.com", "DHPNAME2", "dinhhuuphuc.com"],
  ["gaoongdu.vn", "DHPNAME3", "gaoongdu.vn"],
  ["TP. Hồ Chí Minh", "DHPNAME4", "Ho Chi Minh City"],
  ["TP.HCM", "DHPNAME5", "HCMC"],
  ["Cờ Caro", "DHPNAME6", "Caro"],
  ["Rắn săn mồi", "DHPNAME7", "Snake"],
  ["Cờ Vua", "DHPNAME8", "Chess"],
  ["Second Brain", "DHPNAME9", "Second Brain"]
];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function protectBrands(text) {
  let out = text;
  for (const [src, token] of BRAND_TOKENS) {
    const re = new RegExp(escapeRegex(src), "gi");
    out = out.replace(re, token);
  }
  return out;
}

function restoreBrands(text) {
  let out = text;
  for (const [, token, target] of BRAND_TOKENS) {
    const re = new RegExp(token, "gi");
    out = out.replace(re, target);
  }
  return out;
}

async function hashKey(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

async function getEdgeCached(cacheKeyUrl) {
  try {
    if (typeof caches === "undefined" || !caches.default) return null;
    const hit = await caches.default.match(new Request(cacheKeyUrl));
    if (!hit) return null;
    const data = await hit.json();
    return typeof data?.t === "string" ? data.t : null;
  } catch {
    return null;
  }
}

async function putEdgeCached(cacheKeyUrl, translated) {
  try {
    if (typeof caches === "undefined" || !caches.default) return;
    const res = new Response(JSON.stringify({ t: translated }), {
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "Cache-Control": `public, max-age=${CACHE_TTL_SEC}`
      }
    });
    await caches.default.put(new Request(cacheKeyUrl), res);
  } catch {}
}

async function callGoogleTranslateSingle(text, from = "vi", to = "en") {
  const body = new URLSearchParams({
    client: "gtx",
    sl: from,
    tl: to,
    dt: "t",
    q: text
  });

  const res = await fetch("https://translate.googleapis.com/translate_a/single", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      Accept: "application/json,text/plain,*/*",
      "User-Agent": "Mozilla/5.0"
    },
    body: body.toString()
  });

  if (!res.ok) {
    throw new Error(`Google Translate HTTP ${res.status}`);
  }

  const contentType = res.headers.get("content-type") || "";
  const raw = await res.text();
  if (contentType.includes("text/html") || raw.trim().startsWith("<")) {
    throw new Error("Google Translate returned HTML");
  }

  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || !Array.isArray(parsed[0])) {
    throw new Error("Unexpected Google Translate payload");
  }

  return parsed[0].map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : "")).join("");
}

async function translateChunkWithGoogle(items, from, to) {
  if (items.length === 1) {
    const protectedText = protectBrands(items[0]);
    const translated = await callGoogleTranslateSingle(protectedText, from, to);
    return [restoreBrands(translated).trim() || items[0]];
  }

  // Nối nhiều đoạn bằng mã phân tách bất biến để chỉ gửi 1 request sang Google Dịch
  const encodedParts = items.map((txt, idx) => {
    const safe = protectBrands(txt).replace(/\r?\n/g, " DHPLB99 ");
    return idx === 0 ? safe : `DHPSEP${idx}\n${safe}`;
  });
  const joined = encodedParts.join("\n");
  const translatedRaw = await callGoogleTranslateSingle(joined, from, to);

  // Tách lại đúng theo từng chỉ số DHPSEP{idx}
  const markerRegex = /\s*DHPSEP(\d+)\s*/gi;
  const matches = [...translatedRaw.matchAll(markerRegex)];

  if (matches.length === items.length - 1) {
    const out = [];
    let validOrder = true;
    let cursor = 0;

    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      if (Number(m[1]) !== i + 1) {
        validOrder = false;
        break;
      }
      out.push(translatedRaw.slice(cursor, m.index));
      cursor = m.index + m[0].length;
    }

    if (validOrder) {
      out.push(translatedRaw.slice(cursor));
      return out.map((seg, i) => {
        const cleaned = restoreBrands(seg.replace(/\s*DHPLB99\s*/gi, "\n")).trim();
        return cleaned || items[i];
      });
    }
  }

  // Fallback tách đôi nếu Google Dịch gộp/xáo trộn marker
  if (items.length > 2) {
    const mid = Math.ceil(items.length / 2);
    const [left, right] = await Promise.all([
      translateChunkWithGoogle(items.slice(0, mid), from, to),
      translateChunkWithGoogle(items.slice(mid), from, to)
    ]);
    return [...left, ...right];
  }

  const results = [];
  for (const item of items) {
    const single = await callGoogleTranslateSingle(protectBrands(item), from, to);
    results.push(restoreBrands(single).trim() || item);
  }
  return results;
}

async function translateChunkWithAiFallback(items, from, to, env) {
  if (!env?.AI) return null;
  try {
    const prompt = [
      `Translate the following JSON array of UI strings from ${from === "vi" ? "Vietnamese" : from} to natural, concise ${
        to === "en" ? "English" : to
      }.`,
      "Keep proper names (Dinh Huu Phuc, Gao Ong Du, Zalo, ST25, Second Brain, Mini Game), URLs, numbers, and emojis intact.",
      "Return ONLY a valid JSON array of strings with the exact same length and order. No markdown, no explanation.",
      JSON.stringify(items)
    ].join("\n");

    const aiRes = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [{ role: "user", content: prompt }],
      temperature: 0.1,
      max_tokens: 2000
    });
    const raw = typeof aiRes?.response === "string" ? aiRes.response : JSON.stringify(aiRes?.response || "");
    const arrMatch = raw.match(/\[[\s\S]*\]/);
    if (!arrMatch) return null;
    const parsed = JSON.parse(arrMatch[0]);
    if (Array.isArray(parsed) && parsed.length === items.length) {
      return parsed.map((v, i) => (typeof v === "string" && v.trim() ? v.trim() : items[i]));
    }
  } catch {}
  return null;
}

function buildChunks(items) {
  const chunks = [];
  let current = [];
  let currentLen = 0;

  for (const text of items) {
    const cost = text.length + 14;
    if (current.length > 0 && (currentLen + cost > MAX_CHUNK_CHARS || current.length >= 25)) {
      chunks.push(current);
      current = [];
      currentLen = 0;
    }
    current.push(text);
    currentLen += cost;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

export async function handleTranslateRoutes(pathname, request, env) {
  if (pathname !== "/api/translate") return null;
  if (request.method === "OPTIONS") return corsPreflight();
  if (request.method !== "POST") return jsonRes({ error: "Method Not Allowed" }, 405);

  try {
    const body = await request.json();
    const from = body.from === "en" ? "en" : "vi";
    const to = body.to === "vi" ? "vi" : "en";
    const rawList = Array.isArray(body.texts) ? body.texts : [];

    if (rawList.length === 0) {
      return jsonRes({ ok: true, translations: {} });
    }

    const uniqueTexts = [];
    const seen = new Set();
    for (const raw of rawList.slice(0, MAX_ITEMS_PER_REQUEST)) {
      const s = String(raw ?? "").trim().slice(0, MAX_TEXT_LEN);
      if (!s || seen.has(s)) continue;
      seen.add(s);
      uniqueTexts.push(s);
    }

    const translations = {};
    if (from === to) {
      for (const t of uniqueTexts) translations[t] = t;
      return jsonRes({ ok: true, provider: "identity", translations });
    }

    const pending = [];
    const cacheKeys = new Map();

    await Promise.all(
      uniqueTexts.map(async (text) => {
        if (from === "vi" && to === "en" && Object.prototype.hasOwnProperty.call(FIXED_VI_TO_EN, text)) {
          translations[text] = FIXED_VI_TO_EN[text];
          return;
        }
        const keyHash = await hashKey(`${from}:${to}:${text}`);
        const cacheUrl = `https://dhp-translate-cache.local/${from}-${to}/${keyHash}`;
        cacheKeys.set(text, cacheUrl);
        const cached = await getEdgeCached(cacheUrl);
        if (cached) {
          translations[text] = cached;
        } else {
          pending.push(text);
        }
      })
    );

    let provider = "cache";
    if (pending.length > 0) {
      const chunks = buildChunks(pending);
      for (const chunk of chunks) {
        let translatedChunk = null;
        try {
          translatedChunk = await translateChunkWithGoogle(chunk, from, to);
          provider = "google";
        } catch {
          translatedChunk = await translateChunkWithAiFallback(chunk, from, to, env);
          if (translatedChunk) provider = "workers-ai-fallback";
        }

        if (translatedChunk) {
          await Promise.all(
            chunk.map(async (orig, idx) => {
              const out = translatedChunk[idx] || orig;
              translations[orig] = out;
              const cacheUrl = cacheKeys.get(orig);
              if (cacheUrl && out && out !== orig) {
                await putEdgeCached(cacheUrl, out);
              }
            })
          );
        } else {
          for (const orig of chunk) translations[orig] = orig;
        }
      }
    }

    return jsonRes({ ok: true, provider, translations });
  } catch {
    return jsonRes({ ok: false, error: "Không thể dịch nội dung lúc này.", translations: {} }, 500);
  }
}
