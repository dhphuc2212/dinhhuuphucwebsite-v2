import { corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import { getQuickDropItems, normalizeQuickDropItem, saveQuickDropItems } from "./storage.js";

export async function handleQuickDropRoutes(pathname, request, env) {
  if (!pathname.startsWith("/api/quickdrop")) return null;
  if (request.method === "OPTIONS") return corsPreflight();

  const email = await resolveUserEmail(request, env);
  if (!email) {
    return jsonRes(
      {
        authenticated: false,
        items: [],
        error: "Vui lòng đăng nhập Google để sử dụng QuickDrop."
      },
      200
    );
  }

  // GET /api/quickdrop — List all messages & file metadata permanently stored for this email
  if (pathname === "/api/quickdrop" && request.method === "GET") {
    const items = await getQuickDropItems(email, env);
    return jsonRes({ authenticated: true, email, count: items.length, items });
  }

  // POST /api/quickdrop — Append a new text/link message or Google Drive file metadata
  if (pathname === "/api/quickdrop" && request.method === "POST") {
    try {
      const body = await request.json();
      const existing = await getQuickDropItems(email, env);

      if (Array.isArray(body.items)) {
        const created = body.items
          .filter((x) => x && typeof x === "object")
          .map((x) => normalizeQuickDropItem(x))
          .filter((x) => x.text || x.file);

        if (!created.length) {
          return jsonRes({ ok: false, error: "Nội dung gửi không được để trống." }, 400);
        }
        const nextList = [...existing, ...created];
        await saveQuickDropItems(email, nextList, env);
        return jsonRes({ ok: true, items: created, total: nextList.length });
      }

      const item = normalizeQuickDropItem(body);
      if (!item.text && !item.file) {
        return jsonRes({ ok: false, error: "Nội dung gửi không được để trống." }, 400);
      }

      const nextList = [...existing, item];
      await saveQuickDropItems(email, nextList, env);
      return jsonRes({ ok: true, item, total: nextList.length });
    } catch {
      return jsonRes({ ok: false, error: "Không thể lưu tin nhắn lúc này." }, 500);
    }
  }

  // DELETE /api/quickdrop/:id — Permanently remove a message & return deleted metadata
  const idMatch = pathname.match(/^\/api\/quickdrop\/([^/]+)$/);
  if (idMatch && request.method === "DELETE") {
    const id = decodeURIComponent(idMatch[1]);
    const existing = await getQuickDropItems(email, env);
    const target = existing.find((it) => it.id === id);
    if (!target) {
      return jsonRes({ ok: false, error: "Không tìm thấy tin nhắn cần xóa." }, 404);
    }
    const nextList = existing.filter((it) => it.id !== id);
    await saveQuickDropItems(email, nextList, env);
    return jsonRes({ ok: true, id, deletedItem: target, count: nextList.length });
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
