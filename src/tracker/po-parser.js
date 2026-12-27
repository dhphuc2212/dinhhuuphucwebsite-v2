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
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const ymd = s.match(/(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  return fallback;
}

function parsePoJson(rawOut = "", todayIso = "") {
  const txt = String(rawOut || "").trim();
  if (!txt) return null;
  const match = txt.match(/\{[\s\S]*\}/);
  if (!match) return null;

  try {
    const parsed = JSON.parse(match[0]);
    const rawItems = Array.isArray(parsed.items)
      ? parsed.items
      : parsed.dueDate || parsed.name
      ? [parsed]
      : [];

    const items = rawItems
      .filter((it) => it && typeof it === "object")
      .map((it) => {
        const dueDate = normalizeIsoDate(it.dueDate || it.deliveryDate || "", todayIso);
        const rawAmt = it.amount;
        const numAmt = rawAmt === null || rawAmt === undefined || rawAmt === "" ? null : Number(String(rawAmt).replace(/[^\d.-]/g, ""));
        const amount = Number.isFinite(numAmt) && numAmt >= 0 ? numAmt : null;
        const currency = String(it.currency || "VND").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6) || "VND";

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

    return {
      summary: String(parsed.summary || "").trim(),
      items
    };
  } catch {
    return null;
  }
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
    "Hãy phân tích kỹ PO trên và trích xuất ĐÚNG hạn giao hàng (hoặc các mốc hạn giao hàng/hạn chứng từ nếu PO chia nhiều đợt).",
    "Trả về ĐÚNG 1 đối tượng JSON hợp lệ (KHÔNG bọc markdown ```json):",
    `{
  "summary": "Tóm tắt 1-2 câu về đơn PO này (mã PO, đối tác, tổng quan hàng hóa, hạn giao).",
  "items": [
    {
      "name": "Tên ngắn gọn dễ nhớ (VD: Giao hàng PO #PO-2026-089 — Công ty ABC)",
      "docCode": "Mã PO / số chứng từ (nếu có, không có để rỗng)",
      "vendor": "Tên khách hàng / nhà cung cấp / siêu thị đặt hàng",
      "dueDate": "YYYY-MM-DD (ngày hết hạn giao hàng chính xác nhất)",
      "amount": 45000000,
      "currency": "VND",
      "remindDaysBefore": 3,
      "notes": "Danh sách mặt hàng, số lượng, địa điểm giao hoặc lưu ý quan trọng của PO"
    }
  ]
}`,
    "QUY TẮC BẮT BUỘC:",
    "1. Luôn chuyển ngày hạn giao hàng sang chuẩn YYYY-MM-DD (ví dụ 15/01/2027 -> 2027-01-15). Nếu chỉ ghi ngày/tháng không ghi năm, suy luận năm hợp lý gần nhất tính từ hôm nay.",
    "2. Mặc định remindDaysBefore = 3 (nhắc trước 3 ngày trước khi hết hạn giao hàng).",
    "3. Nếu PO không ghi giá trị tiền tệ rõ ràng, đặt amount = null và currency = \"VND\". Không tự quy đổi ngoại tệ sang VND.",
    "4. Không bịa thông tin không có trong tài liệu."
  ]
    .filter(Boolean)
    .join("\n");

  const parts = [];
  if (media?.base64) {
    const mimeType = String(media.mimeType || "").toLowerCase().trim();
    if (!ALLOWED_PO_MIMES.has(mimeType)) {
      return { ok: false, error: `Định dạng file PO chưa hỗ trợ (${mimeType || "unknown"}). Hãy dùng PDF, ảnh PNG/JPG/WebP, Excel hoặc dán văn bản.` };
    }
    const rawB64 = String(media.base64).replace(/^data:[^;]+;base64,/, "");
    if (rawB64.length > 14_500_000) {
      return { ok: false, error: "File PO quá lớn (>10MB). Hãy chụp ảnh trang chính hoặc dán text PO." };
    }
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: rawB64
      }
    });
  }
  parts.push({ text: promptText });

  if (env?.GEMINI_API_KEY) {
    let lastError = "";
    for (const model of GEMINI_MODELS) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          env.GEMINI_API_KEY
        )}`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: { temperature: 0.15, maxOutputTokens: 2000 }
          })
        });
        if (!res.ok) {
          lastError = `${model} HTTP ${res.status}`;
          if (res.status === 404 || res.status === 429 || res.status >= 500) continue;
          break;
        }
        const data = await res.json();
        const rawOut =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("\n")
            .trim() || "";
        const parsed = parsePoJson(rawOut, effectiveToday);
        if (parsed && parsed.items.length > 0) {
          return { ok: true, ...parsed, provider: model };
        }
        lastError = `${model} không bóc tách được mốc hạn hợp lệ`;
      } catch (err) {
        lastError = err?.message || "Lỗi kết nối AI";
      }
    }
    if (media?.base64) {
      return { ok: false, error: "AI chưa đọc được file PO này. Bạn hãy thử chụp rõ hơn, dán nội dung chữ hoặc thử lại sau nhé." };
    }
  }

  // Text fallback via Cloudflare Workers AI if Gemini is unavailable
  if (!media?.base64 && env?.AI) {
    try {
      const aiRes = await env.AI.run(WORKERS_AI_FALLBACK, {
        messages: [
          { role: "system", content: "Trích xuất mốc hạn giao hàng PO thành JSON hợp lệ, không bọc markdown." },
          { role: "user", content: promptText }
        ],
        temperature: 0.15,
        max_tokens: 1600
      });
      const rawOut = typeof aiRes?.response === "string" ? aiRes.response : JSON.stringify(aiRes || "");
      const parsed = parsePoJson(rawOut, effectiveToday);
      if (parsed && parsed.items.length > 0) {
        return { ok: true, ...parsed, provider: WORKERS_AI_FALLBACK };
      }
    } catch {}
  }

  return { ok: false, error: "Không trích xuất được ngày hạn giao hàng từ PO. Bạn hãy thử dán thêm đoạn chứa ngày giao hàng hoặc nhập tay nhé." };
}
