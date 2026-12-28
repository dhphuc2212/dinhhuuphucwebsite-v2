import { corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import { scheduleBackground } from "../shared/host-drive.js";
import { saveMemoryEntry, searchRelevantMemories, syncBrainToHostDrive } from "../brain/storage.js";
import { buildSystemPrompt } from "./prompts.js";
import { extractAiPayload, formatIsoToDmy } from "./parser.js";

const MODELS = [
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "@cf/google/gemma-3-12b-it"
];

function isTaskByKeyword(text = "") {
  return /báo cáo|file|làm|xử lý|gửi|kiểm tra|check|xuất|nhập|chuẩn bị|duyệt|chốt|sku|barcode|lấy hàng|bao bì/i.test(
    String(text || "")
  );
}

function normalizeSchedules(rawList = [], userMessage = "", todayIso = "") {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const msgLower = String(userMessage || "").toLowerCase();

  // Nếu tin nhắn ngắn (1 dòng, không liệt kê dấu phẩy/gạch đầu dòng/số thứ tự)
  // thì chỉ giữ những item thực sự khớp từ khóa với tin nhắn hiện tại để tránh lôi việc cũ
  const isSingleShortCommand =
    !userMessage.includes("\n") &&
    !userMessage.includes(",") &&
    !/^[\s]*[-*•\d]+[.)]/.test(userMessage) &&
    userMessage.trim().length <= 80;

  let filtered = rawList.filter((it) => it && typeof it === "object" && (it.title || it.targetTitle));

  if (isSingleShortCommand && filtered.length > 1) {
    const words = msgLower
      .replace(/[^\p{L}\p{N}\s:]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !["tạo", "thêm", "lịch", "task", "cho", "của", "và", "vào", "hôm", "nay"].includes(w));

    const matchedOnly = filtered.filter((it) => {
      const hay = `${it.title || ""} ${it.targetTitle || ""}`.toLowerCase();
      return words.some((w) => hay.includes(w));
    });
    if (matchedOnly.length > 0) {
      filtered = matchedOnly.slice(0, 1);
    } else {
      filtered = filtered.slice(-1);
    }
  }

  return filtered.map((it) => {
    const titleClean = String(it.title || it.targetTitle || userMessage).trim();
    const inferredTarget =
      String(it.target || "").toLowerCase() === "task" ||
      String(it.target || "").toLowerCase() === "event"
        ? String(it.target).toLowerCase()
        : isTaskByKeyword(titleClean)
        ? "task"
        : "event";

    return {
      ...it,
      target: inferredTarget,
      action: (it.action || "create").toLowerCase(),
      title: titleClean,
      date: it.date || todayIso,
      endDate: it.endDate || it.date || todayIso,
      description: it.description && String(it.description).trim().toLowerCase() !== titleClean.toLowerCase()
        ? String(it.description).trim()
        : ""
    };
  });
}

export async function handleChatRoutes(pathname, request, env, ctx) {
  if (pathname === "/api/models") {
    return jsonRes({
      provider: "Cloudflare Workers AI",
      ready: Boolean(env.AI),
      models: MODELS
    });
  }

  if (pathname !== "/api/chat") return null;
  if (request.method === "OPTIONS") return corsPreflight();
  if (request.method !== "POST") return jsonRes({ error: "Method Not Allowed" }, 405);

  try {
    const body = await request.json();
    const message = (body.message || "").toString().trim();
    const todayIso = (body.today || new Date().toISOString().slice(0, 10)).toString();
    const todayDmy = formatIsoToDmy(todayIso);
    const timezone = (body.timezone || "Asia/Ho_Chi_Minh").toString();

    if (!message) return jsonRes({ error: "Vui lòng nhập nội dung." }, 400);
    if (!env.AI) {
      return jsonRes({
        reply: "Trợ lý AI hiện đang tạm bảo trì. Bạn vui lòng thử lại sau nhé!",
        schedule: null,
        schedules: []
      });
    }

    const userEmail = await resolveUserEmail(request, env);
    const relevantMemories = userEmail
      ? await searchRelevantMemories(userEmail, message, env, 5)
      : [];

    const systemPrompt = buildSystemPrompt(todayIso, todayDmy, timezone, relevantMemories);
    const history = Array.isArray(body.history) ? body.history.slice(-4) : [];
    const conversationMsgs = [{ role: "system", content: systemPrompt }];

    for (const h of history) {
      if (h && typeof h.text === "string" && h.text.trim()) {
        conversationMsgs.push({
          role: h.role === "user" ? "user" : "assistant",
          content: h.text.slice(0, 800)
        });
      }
    }
    conversationMsgs.push({ role: "user", content: message });

    for (const modelName of MODELS) {
      try {
        const result = await env.AI.run(modelName, {
          messages: conversationMsgs,
          temperature: 0.2,
          max_tokens: 1800
        });

        const parsed = extractAiPayload(result);
        let replyStr = typeof parsed.reply === "string" ? parsed.reply : String(parsed.reply || "Đã ghi nhận!");
        replyStr = replyStr.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3-$2-$1");

        let savedMemory = null;
        if (parsed.memoryToSave && typeof parsed.memoryToSave === "object") {
          if (userEmail) {
            const urlInMsg = message.match(/https?:\/\/[^\s)]+/i);
            if (!parsed.memoryToSave.sourceUrl && urlInMsg) {
              parsed.memoryToSave.sourceUrl = urlInMsg[0];
            }
            savedMemory = await saveMemoryEntry(userEmail, parsed.memoryToSave, env);
            if (savedMemory) {
              scheduleBackground(ctx, syncBrainToHostDrive(userEmail, env));
            }
          } else {
            replyStr += "\n\n(Lưu ý: Bạn hãy đăng nhập Google ở góc trên để tôi lưu kiến thức này vĩnh viễn vào Bộ não thứ 2 nhé!)";
          }
        }

        const rawSchedules =
          Array.isArray(parsed.schedules) && parsed.schedules.length > 0
            ? parsed.schedules
            : parsed.schedule
            ? [parsed.schedule]
            : [];

        const schedulesList = normalizeSchedules(rawSchedules, message, todayIso);

        return jsonRes({
          reply: replyStr,
          schedule: schedulesList[0] || null,
          schedules: schedulesList,
          savedMemory,
          usedMemoriesCount: relevantMemories.length,
          model: modelName
        });
      } catch {
        // Try next fallback model
      }
    }

    return jsonRes({
      reply: "Hệ thống AI hiện đang bận. Bạn vui lòng thử lại sau ít phút nhé!",
      schedule: null,
      schedules: []
    });
  } catch {
    return jsonRes({ reply: "Có lỗi kết nối tới hệ thống AI.", schedule: null, schedules: [] });
  }
}
