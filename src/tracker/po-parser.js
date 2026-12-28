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
    s = s.replace(/\./g, "");
  } else if (commaCount > 1 && dotCount === 0) {
    s = s.replace(/,/g, "");
  } else if (dotCount > 0 && commaCount > 0) {
    const lastDot = s.lastIndexOf(".");
    const lastComma = s.lastIndexOf(",");
    if (lastComma > lastDot) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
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

function normalizeLineItems(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((row) => row && typeof row === "object")
    .slice(0, 100)
    .map((row) => {
      const sku = String(row.sku || row.productCode || row.code || row.itemCode || "")
        .trim()
        .slice(0, 64);
      const ean = String(row.ean || row.barcode || "").trim().slice(0, 40);
      const productName = String(row.productName || row.name || row.description || "")
        .trim()
        .slice(0, 220);
      const quantity = parseFlexibleAmount(row.quantity ?? row.qty);
      const unit = String(row.unit || row.uom || "").trim().slice(0, 24);
      const unitPrice = parseFlexibleAmount(row.unitPrice ?? row.price);
      const lineTotal = parseFlexibleAmount(row.lineTotal ?? row.total ?? row.amount);
      return {
        sku: sku || ean,
        ean,
        productName: productName || sku || "Mặt hàng",
        quantity: quantity ?? 0,
        unit,
        unitPrice,
        lineTotal
      };
    })
    .filter((row) => row.productName || row.sku);
}

function buildStructuredNotes(rawNotes, { lineItems = [], deliveryLocation = "", totalCartons = null, totalQuantity = null } = {}) {
  const existing = String(rawNotes || "").trim();
  const lines = [];
  if (deliveryLocation && !existing.toLowerCase().includes(deliveryLocation.toLowerCase().slice(0, 20))) {
    lines.push(`📍 Giao tại: ${deliveryLocation}`);
  }
  const statBits = [];
  if (lineItems.length > 0) statBits.push(`${lineItems.length} mã hàng`);
  if (totalCartons) statBits.push(`${totalCartons} thùng`);
  const computedQty =
    totalQuantity ||
    (lineItems.length > 0 ? lineItems.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0) : 0);
  if (computedQty > 0) statBits.push(`Tổng SL: ${computedQty}`);
  if (statBits.length > 0) {
    lines.push(`📦 ${statBits.join(" • ")}`);
  }

  if (lineItems.length > 0) {
    for (const r of lineItems.slice(0, 20)) {
      const codePart = r.sku ? `[${r.sku}] ` : "";
      const qtyPart = r.quantity ? ` — SL: ${r.quantity}${r.unit ? ` ${r.unit}` : ""}` : "";
      lines.push(`• ${codePart}${r.productName}${qtyPart}`);
    }
    if (lineItems.length > 20) {
      lines.push(`• ... và ${lineItems.length - 20} mã hàng khác`);
    }
    return lines.join("\n").slice(0, 2000);
  }

  return [existing, ...lines].filter(Boolean).join("\n").slice(0, 2000);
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
      const lineItems = normalizeLineItems(it.lineItems || it.products || it.orderItems || parsed.lineItems);
      const deliveryLocation = String(
        it.deliveryLocation || it.shipTo || parsed.deliveryLocation || ""
      )
        .trim()
        .slice(0, 260);
      const totalCartons = parseFlexibleAmount(it.totalCartons ?? parsed.totalCartons);
      const totalQuantity =
        parseFlexibleAmount(it.totalQuantity ?? parsed.totalQuantity) ??
        (lineItems.length > 0 ? lineItems.reduce((acc, r) => acc + (Number(r.quantity) || 0), 0) : null);

      const notes = buildStructuredNotes(it.notes || it.summary || "", {
        lineItems,
        deliveryLocation,
        totalCartons,
        totalQuantity
      });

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
        deliveryLocation,
        totalCartons,
        totalQuantity,
        lineItems,
        notes
      };
    })
    .filter((it) => it.name && it.dueDate);

  if (!items.length) return null;
  return {
    summary: String(parsed.summary || "").trim(),
    items
  };
}

// Deterministic fallback parser for Vietnamese/English PO text including 3-column & tabular product line items
export function parsePoTextDeterministic(cleanText = "", todayIso = "") {
  const text = String(cleanText || "").trim();
  if (!text) return null;

  const dueMatch = text.match(
    /(?:giao\s*h[aà]ng\s*ng[aà]y|ng[aà]y\s*giao\s*h[aà]ng|h[aạ]n\s*giao\s*h[aà]ng|delivery\s*date|expected\s*delivery|eta)\s*[:\-|]*\s*(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{4}|\d{4}[\/\.\-]\d{1,2}[\/\.\-]\d{1,2})/i
  );
  const dueDate = dueMatch ? normalizeIsoDate(dueMatch[1], "") : "";
  if (!dueDate) return null;

  const codeMatch = text.match(
    /(?:s[oố]\s*th[uứ]\s*t[uự]\s*[đd][oơ]n\s*[đd][aặ]t\s*h[aà]ng|s[oố]\s*[đd][oơ]n\s*[đd][aặ]t\s*h[aà]ng|m[aã]\s*po|s[oố]\s*po|po\s*(?:no|number|#)?)\s*[:\-|]*\s*([A-Z0-9][A-Z0-9._\-\/]{2,40})/i
  );
  const docCode = codeMatch ? codeMatch[1].trim() : "";

  // Cleanly extract Buyer (first Tên:) and Delivery Location (3rd Tên: if side-by-side 3-column PDF row)
  const cleanField = (s = "") =>
    String(s || "")
      .split(/\s*(?:\||Tên\s*:|ILN\s*:|GLN\s*:|Địa\s*chỉ\s*:|Quốc\s*gia\s*:)/i)[0]
      .trim()
      .slice(0, 140);

  let vendor = "";
  let deliveryLocation = "";

  const tenLineMatch = text.match(/^(.*Tên\s*:.*)$/im);
  if (tenLineMatch) {
    const tenParts = [];
    const tenRe = /Tên\s*:\s*([^|\n\r]+?)(?=\s*(?:\||Tên\s*:|ILN\s*:|GLN\s*:|Địa\s*chỉ\s*:|Quốc\s*gia\s*:|$))/gi;
    let m;
    while ((m = tenRe.exec(tenLineMatch[1])) !== null) {
      const val = m[1].trim();
      if (val) tenParts.push(val);
    }
    if (tenParts.length >= 1) vendor = tenParts[0].slice(0, 140);
    if (tenParts.length >= 3) deliveryLocation = tenParts[2].slice(0, 220);
  }

  if (!vendor) {
    const buyerMatch =
      text.match(/(?:NGƯỜI\s*MUA|KHÁCH\s*HÀNG|BUYER|CUSTOMER)[\s\S]{0,180}?(?:Tên|Name)\s*:\s*([^\n\r]+)/i) ||
      text.match(/(?:Khách\s*hàng|Đối\s*tác|Buyer|Customer)\s*:\s*([^\n\r]+)/i);
    if (buyerMatch) vendor = cleanField(buyerMatch[1]);
  }

  if (!deliveryLocation) {
    const locMatch = text.match(/ĐỊA\s*ĐIỂM\s*GIAO\s*HÀNG[\s\S]{0,180}?Tên\s*:\s*([^\n\r]+)/i);
    if (locMatch) deliveryLocation = cleanField(locMatch[1]);
  }

  // Append continuation line like "Center" right under "South Ambient Distribution" if present
  if (deliveryLocation && /South Ambient Distribution$/i.test(deliveryLocation) && /\bCenter\b/i.test(text)) {
    deliveryLocation = `${deliveryLocation} Center`;
  }

  const amtMatch =
    text.match(/Th[aà]nh\s*ti[eề]n\s*(?:\([^)]*\))?\s*[:\-|]*\s*([\d.,]{4,})/i) ||
    text.match(/(?:T[oổ]ng\s*c[oộ]ng|Total\s*Amount|Grand\s*Total)[\s\S]{0,120}?([\d.,]{5,})/i);
  const amount = amtMatch ? parseFlexibleAmount(amtMatch[1]) : null;

  const cartonsMatch = text.match(/T[oổ]ng\s*th[uù]ng\s*[:\-|]*\s*(\d+)/i);
  const totalCartons = cartonsMatch ? Number(cartonsMatch[1]) : null;
  const totalUnitsMatch = text.match(/T[oổ]ng\s*s[oố]\s*l[uượ]ng\s*[:\-|]*\s*(\d+)/i);
  let totalQuantity = totalUnitsMatch ? Number(totalUnitsMatch[1]) : null;

  // Parse tabular PO rows whether separated by spaces or " | "
  const lineItems = [];
  const rawLines = text.split(/\r?\n/);
  for (const rawLine of rawLines) {
    const line = rawLine.replace(/\s*\|\s*/g, " ").replace(/\s{2,}/g, " ").trim();
    const m = line.match(
      /^\d{1,3}\s+(\d{8,14})\s+(.+?)\s+([A-Z0-9_-]{4,20})\s+(?:-|[^\s]+)\s+(\d+(?:[.,]\d+)?)\s+([\d.,]+)\s+([\d.,]+)/i
    );
    if (m) {
      lineItems.push({
        sku: m[3].trim(),
        ean: m[1].trim(),
        productName: m[2].trim(),
        quantity: parseFlexibleAmount(m[4]) ?? 0,
        unit: "",
        unitPrice: parseFlexibleAmount(m[5]),
        lineTotal: parseFlexibleAmount(m[6])
      });
    }
  }

  if (!totalQuantity && lineItems.length > 0) {
    totalQuantity = lineItems.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
  }

  const notes = buildStructuredNotes("", {
    lineItems,
    deliveryLocation,
    totalCartons,
    totalQuantity
  });

  const nameParts = ["Giao hàng PO"];
  if (docCode) nameParts.push(`#${docCode}`);
  if (vendor) nameParts.push(`— ${vendor}`);

  return {
    summary: `Đơn PO ${docCode ? `#${docCode} ` : ""}${vendor ? `của ${vendor} ` : ""}gồm ${lineItems.length || "?"} mã hàng${totalQuantity ? ` (tổng SL: ${totalQuantity})` : ""}, giao ngày ${dueDate.split("-").reverse().join("/")}.`,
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
        deliveryLocation,
        totalCartons,
        totalQuantity,
        lineItems,
        notes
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
    "Hãy phân tích KỸ đơn PO trên: trích xuất ĐÚNG hạn giao hàng VÀ danh sách chi tiết TỪNG MÃ HÀNG hóa (mã sản phẩm/SKU, mã vạch EAN nếu có, tên hàng hóa, số lượng, đơn vị, đơn giá, thành tiền), địa điểm giao hàng và tổng thùng/tổng số lượng.",
    "Trả về ĐÚNG 1 đối tượng JSON hợp lệ (KHÔNG bọc markdown ```json):",
    `{
  "summary": "Tóm tắt 1-2 câu về đơn PO này (mã PO, khách hàng, số mã hàng, tổng số lượng, hạn giao).",
  "items": [
    {
      "name": "Tên ngắn gọn dễ nhớ (VD: Giao hàng PO #90071.71639626 — MM Mega Market VN)",
      "docCode": "Số thứ tự đơn đặt hàng / Mã PO",
      "vendor": "Tên NGƯỜI MUA / KHÁCH HÀNG đặt hàng",
      "dueDate": "YYYY-MM-DD (ngày GIAO HÀNG / HẠN GIAO HÀNG, KHÔNG lấy Ngày đặt hàng)",
      "amount": 30014550,
      "currency": "VND",
      "remindDaysBefore": 3,
      "deliveryLocation": "Tên kho & địa điểm giao hàng (nếu có)",
      "totalCartons": 24,
      "totalQuantity": 140,
      "lineItems": [
        {
          "sku": "Mã sản phẩm / Mã hàng (VD: 475627)",
          "ean": "Mã vạch EAN nếu có (VD: 8936196171564)",
          "productName": "Tên hàng hóa đầy đủ",
          "quantity": 15,
          "unit": "Đơn vị tính nếu có (thùng/gói/kg... không có để rỗng)",
          "unitPrice": 55890,
          "lineTotal": 838350
        }
      ],
      "notes": "Ghi chú ngắn về giao hàng và lưu ý đặc biệt"
    }
  ]
}`,
    "QUY TẮC BẮT BUỘC:",
    "1. Luôn chọn NGÀY GIAO HÀNG / Giao hàng ngày / Delivery Date làm dueDate (KHÔNG lấy Ngày đặt hàng / Order Date). Chuyển sang chuẩn YYYY-MM-DD (ví dụ 02.01.2027 -> 2027-01-02).",
    "2. Trích xuất ĐẦY ĐỦ tất cả các dòng hàng trong bảng vào mảng lineItems — không bỏ sót bất kỳ mã hàng hay số lượng nào.",
    "3. Mặc định remindDaysBefore = 3.",
    "4. amount, quantity, unitPrice, lineTotal phải là số thuần (VD: 30014550, không kèm dấu phẩy/chữ). Nếu không có giá trị, đặt null.",
    "5. Không bịa thông tin không có trong tài liệu."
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
    if (cleanText.length >= 100) {
      const textRes = await callGeminiPo([{ text: promptText }], env.GEMINI_API_KEY, effectiveToday);
      if (textRes) return textRes;
    }

    if (mediaPart) {
      const multiRes = await callGeminiPo([mediaPart, { text: promptText }], env.GEMINI_API_KEY, effectiveToday);
      if (multiRes) return multiRes;
    }

    if (cleanText && cleanText.length < 100) {
      const textRes = await callGeminiPo([{ text: promptText }], env.GEMINI_API_KEY, effectiveToday);
      if (textRes) return textRes;
    }
  }

  if (cleanText && env?.AI) {
    try {
      const aiRes = await env.AI.run(WORKERS_AI_FALLBACK, {
        messages: [
          { role: "system", content: "Trích xuất mốc hạn giao hàng PO và đầy đủ bảng mã hàng + số lượng thành ĐÚNG 1 đối tượng JSON hợp lệ, không bọc markdown." },
          { role: "user", content: promptText }
        ],
        temperature: 0.1,
        max_tokens: 2400
      });
      const rawOut = typeof aiRes?.response === "string" ? aiRes.response : JSON.stringify(aiRes || "");
      const parsed = parsePoJson(rawOut, effectiveToday);
      if (parsed && parsed.items.length > 0) {
        return { ok: true, ...parsed, provider: WORKERS_AI_FALLBACK };
      }
    } catch {}
  }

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
