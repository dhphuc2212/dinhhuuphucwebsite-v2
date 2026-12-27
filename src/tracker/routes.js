import { corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import { getTrackerItems, normalizeTrackerItem, saveTrackerItems } from "./storage.js";
import { parsePurchaseOrderWithAI } from "./po-parser.js";

export async function handleTrackerRoutes(pathname, request, env) {
  if (!pathname.startsWith("/api/tracker")) return null;
  if (request.method === "OPTIONS") return corsPreflight();

  const email = await resolveUserEmail(request, env);
  if (!email) {
    return jsonRes(
      {
        authenticated: false,
        items: [],
        error: "Vui lòng đăng nhập Google để đồng bộ Subscription & Hạn chứng từ trên Cloudflare KV."
      },
      200
    );
  }

  // GET /api/tracker — List all items for the authenticated Google email
  if (pathname === "/api/tracker" && request.method === "GET") {
    const items = await getTrackerItems(email, env);
    return jsonRes({ authenticated: true, email, count: items.length, items });
  }

  // POST /api/tracker — Create a new item (or batch array)
  if (pathname === "/api/tracker" && request.method === "POST") {
    try {
      const body = await request.json();
      const existingList = await getTrackerItems(email, env);

      if (Array.isArray(body.items)) {
        const created = body.items
          .filter((x) => x && typeof x === "object")
          .map((x) => normalizeTrackerItem(x));
        if (!created.length) {
          return jsonRes({ error: "Danh sách mục cần tạo đang trống." }, 400);
        }
        const nextList = [...created, ...existingList];
        await saveTrackerItems(email, nextList, env);
        return jsonRes({ ok: true, items: created, total: nextList.length });
      }

      const item = normalizeTrackerItem(body);
      const nextList = [item, ...existingList];
      await saveTrackerItems(email, nextList, env);
      return jsonRes({ ok: true, item, total: nextList.length });
    } catch {
      return jsonRes({ error: "Không thể tạo mục theo dõi mới." }, 500);
    }
  }

  // POST /api/tracker/parse-po — AI extract PO delivery deadlines (default 3 days reminder)
  if (pathname === "/api/tracker/parse-po" && request.method === "POST") {
    try {
      const body = await request.json();
      const result = await parsePurchaseOrderWithAI(
        {
          text: body.text || "",
          media: body.media || null,
          todayIso: body.today || ""
        },
        env
      );
      if (!result.ok) {
        return jsonRes({ ok: false, error: result.error }, 400);
      }
      return jsonRes(result, 200);
    } catch {
      return jsonRes({ ok: false, error: "Lỗi máy chủ khi phân tích PO bằng AI." }, 500);
    }
  }

  // POST /api/tracker/sync — Batch reconcile updates pulled from Google Calendar back into KV
  if (pathname === "/api/tracker/sync" && request.method === "POST") {
    try {
      const body = await request.json();
      const updates = Array.isArray(body.updates) ? body.updates : [];
      if (!updates.length) {
        const current = await getTrackerItems(email, env);
        return jsonRes({ ok: true, updatedCount: 0, items: current });
      }

      const byId = new Map(updates.filter((u) => u && u.id).map((u) => [String(u.id), u]));
      const existingList = await getTrackerItems(email, env);
      let updatedCount = 0;

      const nextList = existingList.map((item) => {
        const patch = byId.get(item.id);
        if (!patch) return item;
        updatedCount++;
        return normalizeTrackerItem(patch, item);
      });

      if (updatedCount > 0) {
        await saveTrackerItems(email, nextList, env);
      }
      return jsonRes({ ok: true, updatedCount, items: nextList });
    } catch {
      return jsonRes({ error: "Không thể lưu kết quả đồng bộ Calendar vào KV." }, 500);
    }
  }

  // PUT / DELETE /api/tracker/:id
  const idMatch = pathname.match(/^\/api\/tracker\/([^/]+)$/);
  if (idMatch) {
    const id = decodeURIComponent(idMatch[1]);
    const existingList = await getTrackerItems(email, env);
    const idx = existingList.findIndex((it) => it.id === id);

    if (request.method === "PUT") {
      if (idx === -1) return jsonRes({ error: "Không tìm thấy mục cần cập nhật." }, 404);
      try {
        const body = await request.json();
        const updated = normalizeTrackerItem(body, existingList[idx]);
        const nextList = [...existingList];
        nextList[idx] = updated;
        await saveTrackerItems(email, nextList, env);
        return jsonRes({ ok: true, item: updated });
      } catch {
        return jsonRes({ error: "Không thể cập nhật mục theo dõi." }, 500);
      }
    }

    if (request.method === "DELETE") {
      if (idx === -1) return jsonRes({ error: "Không tìm thấy mục cần xóa." }, 404);
      const nextList = existingList.filter((it) => it.id !== id);
      await saveTrackerItems(email, nextList, env);
      return jsonRes({ ok: true, id, total: nextList.length });
    }
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
