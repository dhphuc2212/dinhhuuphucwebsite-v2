import { GEMINI_MODELS } from "../brain/gemini.js";

const WORKERS_AI_FALLBACK = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const ALLOWED_PO_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf"
]);

function normalizeIsoDate(raw = "", fallback = "") {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (dmy) {
    const dd = Number(dmy[1]);
    const mm = Number(dmy[2]);
    const yyyy = Number(dmy[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 2000 && yyyy <= 2100) {
      return `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    }
  }
  const ymd = s.match(/(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (ymd) {
    const yyyy = Number(ymd[1]);
    const mm = Number(ymd[2]);
    const dd = Number(ymd[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 2000 && yyyy <= 2100) {
      return `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    }
  }
  return fallback;
}

function parseFlexibleAmount(rawAmt) {
  if (rawAmt === null || rawAmt === undefined || rawAmt === "") return null;
  if (typeof rawAmt === "number") {
    return Number.isFinite(rawAmt) && rawAmt >= 0 ? Math.round(rawAmt * 100) / 100 : null;
  }
  let s = String(rawAmt).trim().replace(/[^\d.,-]/g, "");
  if (!s) return null;

  const dotCount = (s.match(/\./g) || []).length;
  const commaCount = (s.match(/,/g) || []).length;

  if (dotCount > 1 && commaCount === 0) {
    // Vietnamese thousands: "30.014.550"
    s = s.replace(/\./g, "");
  } else if (commaCount > 1 && dotCount === 0) {
    // English thousands: "30,014,550"
    s = s.replace(/,/g, "");
  } else if (dotCount > 0 && commaCount > 0) {
    const lastDot = s.lastIndexOf(".");
    const lastComma = s.lastIndexOf(",");
    if (lastComma > lastDot) {
      // "30.014.550,00" -> decimal comma
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // "30,014,550.00" -> decimal dot
      s = s.replace(/,/g, "");
    }
  } else if (commaCount === 1) {
    const after = s.split(",")[1] || "";
    s = after.length === 3 ? s.replace(",", "") : s.replace(",", ".");
  } else if (dotCount === 1) {
    const after = s.split(".")[1] || "";
    if (after.length === 3 && s.split(".")[0].length <= 3) {
      s = s.replace(".", "");
    }
  }

  const num = Number(s);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

function extractBalancedJson(text = "") {
  const s = String(text || "").trim();
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {}

  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {}
  }

  // Scan balanced top-level {...} blocks from last to first (prefers final answer over thought text)
  const candidates = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === "}" && depth > 0) {
      depth--;
      if (depth === 0 && start !== -1) {
        candidates.push(s.slice(start, i + 1));
        start = -1;
      }
    }
  }

  for (let i = candidates.length - 1; i >= 0; i--) {
    try {
      const obj = JSON.parse(candidates[i]);
      if (obj && typeof obj === "object") return obj;
    } catch {}
  }
  return null;
}

function parsePoJson(rawOut = "", todayIso = "") {
  const parsed = extractBalancedJson(rawOut);
  if (!parsed || typeof parsed !== "object") return null;

  const rawItems = Array.isArray(parsed.items)
    ? parsed.items
    : parsed.dueDate || parsed.deliveryDate || parsed.name
    ? [parsed]
    : [];

  const items = rawItems
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const dueDate = normalizeIsoDate(it.dueDate || it.deliveryDate || "", todayIso);
      const amount = parseFlexibleAmount(it.amount);
      const currency =
        String(it.currency || "VND")
          .toUpperCase()
          .replace(/[^A-Z]/g, "")
          .slice(0, 6) || "VND";

      return {
        kind: "document",
        name: String(it.name || it.title || "Hạn giao hàng PO").trim().slice(0, 160),
        docCode: String(it.docCode || it.poNumber || "").trim().slice(0, 80),
        vendor: String(it.vendor || it.customer || it.partner || "").trim().slice(0, 140),
        dueDate,
        amount,
        currency,
        billingCycle: "once",
        cycleInterval: 1,
        remindDaysBefore: 3,
        notes: String(it.notes || it.summary || "").trim().slice(0, 1200)
      };
    })
    .filter((it) => it.name && it.dueDate);

  if (!items.length) return null;
  return {
    summary: String(parsed.summary || "").trim(),
    items
  };
}

// Deterministic fallback parser for Vietnamese/English PO text when external AI is rate-limited
export function parsePoTextDeterministic(cleanText = "", todayIso = "") {
  const text = String(cleanText || "").trim();
  if (!text) return null;

  const dueMatch = text.match(
    /(?:giao\s*h[aà]ng\s*ng[aà]y|ng[aà]y\s*giao\s*h[aà]ng|h[aạ]n\s*giao\s*h[aà]ng|delivery\s*date|expected\s*delivery|eta)\s*[:\-]?\s*(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{4}|\d{4}[\/\.\-]\d{1,2}[\/\.\-]\d{1,2})/i
  );
  const dueDate = dueMatch ? normalizeIsoDate(dueMatch[1], "") : "";
  if (!dueDate) return null;

  const codeMatch = text.match(
    /(?:s[oố]\s*th[uứ]\s*t[uự]\s*[đd][oơ]n\s*[đd][aặ]t\s*h[aà]ng|s[oố]\s*[đd][oơ]n\s*[đd][aặ]t\s*h[aà]ng|m[aã]\s*po|s[oố]\s*po|po\s*(?:no|number|#)?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9._\-\/]{2,40})/i
  );
  const docCode = codeMatch ? codeMatch[1].trim() : "";

  const buyerMatch =
    text.match(/(?:NGƯỜI\s*MUA|KHÁCH\s*HÀNG|BUYER|CUSTOMER)[\s\S]{0,160}?(?:Tên|Name)\s*:\s*([^\n\r]+)/i) ||
    text.match(/(?:Khách\s*hàng|Đối\s*tác|Buyer|Customer)\s*:\s*([^\n\r]+)/i);
  const vendor = buyerMatch ? buyerMatch[1].trim().slice(0, 140) : "";

  const amtMatch =
    text.match(/Th[aà]nh\s*ti[eề]n\s*(?:\([^)]*\))?\s*[:\-]?\s*([\d.,]{4,})/i) ||
    text.match(/(?:T[oổ]ng\s*c[oộ]ng|Total\s*Amount|Grand\s*Total)[\s\S]{0,80}?([\d.,]{5,})/i);
  const amount = amtMatch ? parseFlexibleAmount(amtMatch[1]) : null;

  const locMatch = text.match(/ĐỊA\s*ĐIỂM\s*GIAO\s*HÀNG[\s\S]{0,160}?Tên\s*:\s*([^\n\r]+)/i);
  const qtyMatch = text.match(/T[oổ]ng\s*th[uù]ng\s*[:\-]?\s*(\d+)/i);
  const totalUnitsMatch = text.match(/T[oổ]ng\s*s[oố]\s*l[uượ]ng\s*[:\-]?\s*(\d+)/i);

  const noteParts = [];
  if (locMatch) noteParts.push(`Giao tại: ${locMatch[1].trim()}`);
  if (qtyMatch) noteParts.push(`Tổng thùng: ${qtyMatch[1]}`);
  if (totalUnitsMatch) noteParts.push(`Tổng SL: ${totalUnitsMatch[1]}`);

  const nameParts = ["Giao hàng PO"];
  if (docCode) nameParts.push(`#${docCode}`);
  if (vendor) nameParts.push(`— ${vendor}`);

  return {
    summary: `Đơn PO ${docCode ? `#${docCode} ` : ""}${vendor ? `của ${vendor} ` : ""}giao ngày ${dueDate.split("-").reverse().join("/")}.`,
    items: [
      {
        kind: "document",
        name: nameParts.join(" ").slice(0, 160),
        docCode,
        vendor,
        dueDate,
        amount,
        currency: "VND",
        billingCycle: "once",
        cycleInterval: 1,
        remindDaysBefore: 3,
        notes: noteParts.join(" • ")
      }
    ]
  };
}

const PO_GEMINI_MODELS = Array.from(
  new Set([
    ...GEMINI_MODELS,
    "gemini-2.5-flash",
    "gemini-2.0-flash"
  ])
);

async function callGeminiPo(parts, apiKey, effectiveToday) {
  for (const model of PO_GEMINI_MODELS) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 4096
          }
        })
      });
      if (!res.ok) {
        continue;
      }
      const data = await res.json();
      const rawOut =
        data?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought && typeof p.text === "string")
          .map((p) => p.text)
          .join("\n")
          .trim() || "";
      const parsed = parsePoJson(rawOut, effectiveToday);
      if (parsed && parsed.items.length > 0) {
        return { ok: true, ...parsed, provider: model };
      }
    } catch {
      // Try next Gemini model
    }
  }
  return null;
}

export async function parsePurchaseOrderWithAI({ text = "", media = null, todayIso = "" }, env = {}) {
  const cleanText = String(text || "").trim().slice(0, 16000);
  const effectiveToday = /^\d{4}-\d{2}-\d{2}$/.test(todayIso) ? todayIso : new Date().toISOString().slice(0, 10);

  if (!cleanText && !media?.base64) {
    return { ok: false, error: "Vui lòng dán nội dung PO hoặc đính kèm file PDF / ảnh chụp PO." };
  }

  const promptText = [
    `Hôm nay là ngày: ${effectiveToday} (múi giờ Việt Nam UTC+7).`,
    "Bạn là trợ lý nghiệp vụ đọc đơn đặt hàng (PO — Purchase Order), hợp đồng và chứng từ giao hàng.",
    cleanText ? `NỘI DUNG PO / CHỨNG TỪ:\n"""\n${cleanText}\n"""` : "",
    "Hãy phân tích kỹ PO trên và trích xuất ĐÚNG hạn giao hàng (hoặc các mốc hạn giao hàng nếu PO chia nhiều đợt).",
    "Trả về ĐÚNG 1 đối tượng JSON hợp lệ (KHÔNG bọc markdown ```json):",
    `{
  "summary": "Tóm tắt 1-2 câu về đơn PO này (mã PO, khách hàng/đối tác, tổng quan mặt hàng, hạn giao).",
  "items": [
    {
      "name": "Tên ngắn gọn dễ nhớ (VD: Giao hàng PO #90071.71639626 — MM Mega Market VN)",
      "docCode": "Số thứ tự đơn đặt hàng / Mã PO (không có để rỗng)",
      "vendor": "Tên NGƯỜI MUA / KHÁCH HÀNG đặt hàng (hoặc đối tác chính trên PO)",
      "dueDate": "YYYY-MM-DD (ngày GIAO HÀNG / HẠN GIAO HÀNG, KHÔNG lấy Ngày đặt hàng)",
      "amount": 30014550,
      "currency": "VND",
      "remindDaysBefore": 3,
      "notes": "Địa điểm giao hàng, tổng số thùng/số lượng và các mặt hàng chính"
    }
  ]
}`,
    "QUY TẮC BẮT BUỘC:",
    "1. Luôn chọn NGÀY GIAO HÀNG / Giao hàng ngày / Delivery Date làm dueDate (KHÔNG lấy Ngày đặt hàng / Order Date). Chuyển sang chuẩn YYYY-MM-DD (ví dụ 02.01.2027 -> 2027-01-02).",
    "2. Mặc định remindDaysBefore = 3 (nhắc trước 3 ngày trước khi hết hạn giao hàng).",
    "3. amount phải là số nguyên hoặc số thập phân thuần (VD: 30014550, không kèm dấu phẩy/chữ). Nếu không có giá trị tiền tệ rõ ràng, đặt amount = null và currency = \"VND\".",
    "4. Không bịa thông tin không có trong tài liệu."
  ]
    .filter(Boolean)
    .join("\n");

  let mediaPart = null;
  if (media?.base64) {
    const mimeType = String(media.mimeType || "").toLowerCase().trim();
    if (!ALLOWED_PO_MIMES.has(mimeType)) {
      if (!cleanText) {
        return { ok: false, error: "Định dạng file PO chưa hỗ trợ. Hãy dùng PDF, ảnh PNG/JPG/WebP, Excel hoặc dán văn bản." };
      }
    } else {
      const rawB64 = String(media.base64).replace(/^data:[^;]+;base64,/, "");
      if (rawB64.length > 14_500_000) {
        if (!cleanText) {
          return { ok: false, error: "File PO quá lớn (>10MB). Hãy chụp ảnh trang chính hoặc dán nội dung chữ." };
        }
      } else {
        mediaPart = {
          inlineData: {
            mimeType,
            data: rawB64
          }
        };
      }
    }
  }

  if (env?.GEMINI_API_KEY) {
    // 1) If rich text was already extracted from digital PDF/Excel, run fast text Gemini first
    if (cleanText.length >= 100) {
      const textRes = await callGeminiPo([{ text: promptText }], env.GEMINI_API_KEY, effectiveToday);
      if (textRes) return textRes;
    }

    // 2) Try multimodal (rendered page image / screenshot / PDF)
    if (mediaPart) {
      const multiRes = await callGeminiPo([mediaPart, { text: promptText }], env.GEMINI_API_KEY, effectiveToday);
      if (multiRes) return multiRes;
    }

    // 3) If short cleanText wasn't tried yet, try text-only Gemini
    if (cleanText && cleanText.length < 100) {
      const textRes = await callGeminiPo([{ text: promptText }], env.GEMINI_API_KEY, effectiveToday);
      if (textRes) return textRes;
    }
  }

  // 4) Text fallback via Cloudflare Workers AI when cleanText is available
  if (cleanText && env?.AI) {
    try {
      const aiRes = await env.AI.run(WORKERS_AI_FALLBACK, {
        messages: [
          { role: "system", content: "Trích xuất mốc hạn giao hàng PO thành ĐÚNG 1 đối tượng JSON hợp lệ, không bọc markdown." },
          { role: "user", content: promptText }
        ],
        temperature: 0.1,
        max_tokens: 1800
      });
      const rawOut = typeof aiRes?.response === "string" ? aiRes.response : JSON.stringify(aiRes || "");
      const parsed = parsePoJson(rawOut, effectiveToday);
      if (parsed && parsed.items.length > 0) {
        return { ok: true, ...parsed, provider: WORKERS_AI_FALLBACK };
      }
    } catch {}
  }

  // 5) Deterministic PO parser fallback on extracted text
  if (cleanText) {
    const det = parsePoTextDeterministic(cleanText, effectiveToday);
    if (det && det.items.length > 0) {
      return { ok: true, ...det, provider: "deterministic" };
    }
  }

  return {
    ok: false,
    error: "AI chưa đọc được file PO này. Bạn hãy thử chụp rõ hơn, dán nội dung chữ hoặc thử lại sau nhé."
  };
}
