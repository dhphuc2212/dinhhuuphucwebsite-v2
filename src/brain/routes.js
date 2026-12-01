import { corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import { summarizeUrlWithGemini } from "./metadata.js";
import { getBrainIndex, saveBrainIndex, saveMemoryEntry, searchRelevantMemories } from "./storage.js";

async function answerFromStoredBrainWithReasoning(question, memories, env) {
  const contextBlocks = memories.map((m, idx) => {
    const srcLine = m.sourceUrl ? `Nguồn: ${m.sourceUrl}\n` : "";
    const tagLine = Array.isArray(m.tags) && m.tags.length ? `Từ khóa: ${m.tags.join(", ")}\n` : "";
    return `[Mục #${idx + 1}: ${m.title}]\n${srcLine}${tagLine}Nội dung đã lưu:\n${m.summary}`;
  });

  const systemInstruction = [
    "Bạn là Trợ lý Second Brain cá nhân trên dinhhuuphuc.com.",
    "NỘI DUNG CỐT LÕI: Kho kiến thức đã lưu của người dùng là nguồn dữ liệu chính để trả lời.",
    "CÁCH TƯ DUY & TRẢ LỜI:",
    "1. Khi người dùng hỏi về kiến thức, video, bài viết hoặc ghi chú đã nạp: ưu tiên trả lời dựa trên các mục đã lưu, có thể tổng hợp, đối chiếu và lập luận mạch lạc từ những dữ liệu đó.",
    "2. Khi người dùng hỏi về khả năng của bạn (ví dụ: xem được link YouTube không, đọc/tóm tắt nội dung thế nào): giải thích rõ ràng, thực tế rằng hệ thống có thể phân tích link YouTube qua Gemini khi nạp, còn link Facebook/bài viết sẽ tốt nhất khi có mô tả hoặc nội dung kèm theo; đồng thời cho biết hiện trong kho đang có những mục nào liên quan.",
    "3. Khi người dùng hỏi một sự kiện/số liệu/nội dung thực tế hoàn toàn không có trong kho đã lưu và cũng không phải câu hỏi về khả năng của hệ thống: nói rõ rằng thông tin này chưa có trong kho Bộ Não Thứ 2 và không bịa đặt."
  ].join("\n");

  const userPrompt = [
    "KHO KIẾN THỨC ĐÃ LƯU CỦA NGƯỜI DÙNG:",
    contextBlocks.length > 0 ? contextBlocks.join("\n\n---\n\n") : "(Kho đang trống)",
    "",
    `CÂU HỎI CỦA NGƯỜI DÙNG: ${question}`
  ].join("\n");

  if (env?.GEMINI_API_KEY) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        env.GEMINI_API_KEY
      )}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 1400 }
        })
      });
      if (res.ok) {
        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("\n")
            .trim() || "";
        if (text) return text;
      }
    } catch {}
  }

  if (env?.AI) {
    const aiRes = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 1400
    });
    const out = aiRes?.response || aiRes;
    if (typeof out === "string" && out.trim()) return out.trim();
    if (out && typeof out.reply === "string" && out.reply.trim()) return out.reply.trim();
  }

  return "Thông tin này hiện chưa có trong kho Bộ Não Thứ 2 của bạn.";
}

export async function handleSecondBrainRoutes(pathname, request, env) {
  if (!pathname.startsWith("/api/brain")) return null;
  if (request.method === "OPTIONS") return corsPreflight();

  const email = await resolveUserEmail(request, env);
  if (!email) {
    return jsonRes(
      { authenticated: false, items: [], error: "Vui lòng đăng nhập Google để dùng Bộ não thứ 2." },
      200
    );
  }

  if (pathname === "/api/brain" && request.method === "GET") {
    const items = await getBrainIndex(email, env);
    return jsonRes({ authenticated: true, email, count: items.length, items });
  }

  const itemMatch = pathname.match(/^\/api\/brain\/item\/([^/]+)$/);
  if (itemMatch && request.method === "GET") {
    const id = decodeURIComponent(itemMatch[1]);
    const raw = await env.AUTH_SESSIONS.get(`brain_item:${email}:${id}`);
    if (!raw) return jsonRes({ error: "Không tìm thấy ghi nhớ." }, 404);
    return jsonRes({ ok: true, item: JSON.parse(raw) });
  }

  if (pathname === "/api/brain" && request.method === "POST") {
    try {
      const body = await request.json();
      const rawContent = String(body.summary || body.content || "").trim();
      const urlMatch = rawContent.match(/https?:\/\/[^\s)]+/i);
      const sourceUrl = String(body.sourceUrl || (urlMatch ? urlMatch[0] : "")).trim().slice(0, 500);

      if (!rawContent && !sourceUrl) {
        return jsonRes({ error: "Vui lòng nhập nội dung hoặc đường dẫn cần lưu." }, 400);
      }

      let title = String(body.title || "").trim().slice(0, 180);
      let summary = rawContent;
      let tags = Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
        : [];

      if (sourceUrl) {
        const userNote = rawContent.replace(sourceUrl, "").trim();
        const aiMeta = await summarizeUrlWithGemini(sourceUrl, userNote, env);
        if (aiMeta) {
          if (!title && aiMeta.title) title = aiMeta.title.slice(0, 180);
          if (aiMeta.summary) {
            summary = userNote
              ? `${aiMeta.summary}\n\nGhi chú thêm: ${userNote}`
              : aiMeta.summary;
          }
          if (tags.length === 0 && Array.isArray(aiMeta.tags) && aiMeta.tags.length > 0) {
            tags = aiMeta.tags;
          }
        }
      }

      const saved = await saveMemoryEntry(
        email,
        { title, summary, tags, sourceUrl },
        env
      );
      return jsonRes({ ok: true, item: saved });
    } catch {
      return jsonRes({ error: "Không thể lưu vào Bộ não thứ 2." }, 500);
    }
  }

  if (pathname === "/api/brain/ask" && request.method === "POST") {
    try {
      const body = await request.json();
      const question = String(body.question || body.message || "").trim();
      if (!question) {
        return jsonRes({ error: "Vui lòng nhập câu hỏi cần tra cứu." }, 400);
      }

      const allIndex = await getBrainIndex(email, env);
      let matched = await searchRelevantMemories(email, question, env, 6);

      if (matched.length === 0 && allIndex.length > 0) {
        const recentIds = allIndex.slice(0, 8).map((it) => it.id);
        const loaded = await Promise.all(
          recentIds.map(async (id) => {
            try {
              const raw = await env.AUTH_SESSIONS.get(`brain_item:${email}:${id}`);
              return raw ? JSON.parse(raw) : null;
            } catch {
              return null;
            }
          })
        );
        matched = loaded.filter(Boolean);
      }

      const reply = await answerFromStoredBrainWithReasoning(question, matched, env);
      return jsonRes({ ok: true, reply, matchedCount: matched.length });
    } catch {
      return jsonRes({ error: "Không thể tra cứu Bộ não thứ 2 lúc này." }, 500);
    }
  }

  if (itemMatch && request.method === "DELETE") {
    const id = decodeURIComponent(itemMatch[1]);
    await env.AUTH_SESSIONS.delete(`brain_item:${email}:${id}`);
    const indexList = await getBrainIndex(email, env);
    const nextList = indexList.filter((it) => it.id !== id);
    await saveBrainIndex(email, nextList, env);
    return jsonRes({ ok: true, id, count: nextList.length });
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
