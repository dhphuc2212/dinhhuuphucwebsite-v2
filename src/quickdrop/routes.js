import { CORS_HEADERS, corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import {
  deleteHostDriveFile,
  getHostVaultConfig,
  initHostResumableUpload,
  isAdminEmail,
  readUserJsonFromHostDrive,
  scheduleBackground,
  streamHostDriveFile,
  writeUserJsonToHostDrive
} from "../shared/host-drive.js";
import { getQuickDropItems, normalizeQuickDropItem, saveQuickDropItems } from "./storage.js";

const HOST_UPLOAD_URI_PREFIX = "https://www.googleapis.com/upload/drive/v3/files?";

function buildSafeDisposition(fileName = "quickdrop-file", asAttachment = false) {
  const clean = String(fileName || "quickdrop-file")
    .replace(/[\r\n"]/g, "_")
    .slice(0, 180);
  const asciiFallback = clean.replace(/[^\x20-\x7E]/g, "_") || "quickdrop-file";
  const encoded = encodeURIComponent(clean);
  const mode = asAttachment ? "attachment" : "inline";
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

function scheduleQuickDropDriveSync(ctx, email, items, env) {
  scheduleBackground(
    ctx,
    writeUserJsonToHostDrive(
      email,
      "quickdrop",
      "chat_history.json",
      {
        version: 1,
        email,
        updatedAt: new Date().toISOString(),
        items
      },
      env
    )
  );
}

export async function handleQuickDropRoutes(pathname, request, env, url, ctx) {
  if (!pathname.startsWith("/api/quickdrop")) return null;
  if (request.method === "OPTIONS") return corsPreflight();

  const email = await resolveUserEmail(request, env);
  if (!email) {
    if (pathname.startsWith("/api/quickdrop/file/")) {
      return jsonRes({ ok: false, error: "Vui lòng đăng nhập Google để xem hoặc tải tệp." }, 401);
    }
    return jsonRes(
      {
        authenticated: false,
        items: [],
        error: "Vui lòng đăng nhập Google để sử dụng QuickDrop."
      },
      200
    );
  }

  // POST /api/quickdrop/upload-init — Initialize a resumable upload directly into Admin Host Drive
  if (pathname === "/api/quickdrop/upload-init" && request.method === "POST") {
    try {
      const body = await request.json();
      const origin = request.headers.get("Origin") || url?.origin || "";
      const init = await initHostResumableUpload(
        {
          email,
          name: body.name,
          size: body.size,
          mimeType: body.mimeType,
          origin
        },
        env
      );
      if (!init.ok) {
        const status = init.code === "HOST_VAULT_NOT_READY" ? 503 : 502;
        return jsonRes(init, status);
      }
      return jsonRes({ ok: true, sessionUri: init.sessionUri }, 200);
    } catch {
      return jsonRes({ ok: false, error: "Không thể khởi tạo phiên tải tệp lên." }, 500);
    }
  }

  // PUT /api/quickdrop/upload-chunk — Streaming fallback proxy for a single resumable chunk (no Host token exposed)
  if (pathname === "/api/quickdrop/upload-chunk" && request.method === "PUT") {
    const uploadUri = String(request.headers.get("X-Upload-Uri") || "").trim();
    if (!uploadUri.startsWith(HOST_UPLOAD_URI_PREFIX)) {
      return jsonRes({ ok: false, error: "Địa chỉ phiên tải lên không hợp lệ." }, 400);
    }
    try {
      const fwdHeaders = {};
      const contentType = request.headers.get("Content-Type");
      const contentRange = request.headers.get("Content-Range");
      const contentLength = request.headers.get("Content-Length");
      if (contentType) fwdHeaders["Content-Type"] = contentType;
      if (contentRange) fwdHeaders["Content-Range"] = contentRange;
      if (contentLength) fwdHeaders["Content-Length"] = contentLength;

      const driveRes = await fetch(uploadUri, {
        method: "PUT",
        headers: fwdHeaders,
        body: request.body
      });

      const responseText = await driveRes.text().catch(() => "");
      return jsonRes(
        {
          ok: true,
          status: driveRes.status,
          rangeHeader: driveRes.headers.get("Range") || "",
          responseText
        },
        200
      );
    } catch {
      return jsonRes({ ok: false, error: "Lỗi chuyển tiếp mảnh dữ liệu tải lên." }, 502);
    }
  }

  // GET /api/quickdrop/file/:id — Owner-verified streaming download/preview from Admin Host Drive
  const fileMatch = pathname.match(/^\/api\/quickdrop\/file\/([^/]+)$/);
  if (fileMatch && request.method === "GET") {
    const itemId = decodeURIComponent(fileMatch[1]);
    let items = await getQuickDropItems(email, env);
    let target = items.find((it) => it.id === itemId);

    // Fallback recovery if KV cache was cold
    if (!target && items.length === 0) {
      const backup = await readUserJsonFromHostDrive(email, "quickdrop", "chat_history.json", env);
      if (Array.isArray(backup?.items) && backup.items.length > 0) {
        items = backup.items.map((x) => normalizeQuickDropItem(x)).filter((x) => x.text || x.file);
        await saveQuickDropItems(email, items, env);
        target = items.find((it) => it.id === itemId);
      }
    }

    if (!target || !target.file?.driveFileId) {
      return jsonRes({ ok: false, error: "Không tìm thấy tệp thuộc tài khoản của bạn." }, 404);
    }

    const driveRes = await streamHostDriveFile(
      target.file.driveFileId,
      request.headers.get("Range"),
      env
    );

    if (!driveRes.ok && driveRes.status !== 206) {
      const status = driveRes.status === 404 ? 404 : driveRes.status === 503 ? 503 : 502;
      return jsonRes(
        {
          ok: false,
          error:
            status === 404
              ? "Tệp không còn tồn tại trong kho lưu trữ."
              : "Không thể tải tệp từ kho lưu trữ lúc này."
        },
        status
      );
    }

    const asDownload = url?.searchParams?.get("download") === "1";
    const outHeaders = new Headers(CORS_HEADERS);
    outHeaders.set(
      "Content-Type",
      target.file.mimeType || driveRes.headers.get("Content-Type") || "application/octet-stream"
    );
    outHeaders.set("Accept-Ranges", "bytes");
    outHeaders.set("Cache-Control", "private, max-age=3600");
    outHeaders.set("Content-Disposition", buildSafeDisposition(target.file.name, asDownload));

    const contentLength = driveRes.headers.get("Content-Length");
    const contentRange = driveRes.headers.get("Content-Range");
    if (contentLength) outHeaders.set("Content-Length", contentLength);
    if (contentRange) outHeaders.set("Content-Range", contentRange);

    return new Response(driveRes.body, {
      status: driveRes.status,
      headers: outHeaders
    });
  }

  // GET /api/quickdrop — List all messages & file metadata permanently stored for this email
  if (pathname === "/api/quickdrop" && request.method === "GET") {
    let items = await getQuickDropItems(email, env);
    if (items.length === 0) {
      const backup = await readUserJsonFromHostDrive(email, "quickdrop", "chat_history.json", env);
      if (Array.isArray(backup?.items) && backup.items.length > 0) {
        items = backup.items.map((x) => normalizeQuickDropItem(x)).filter((x) => x.text || x.file);
        await saveQuickDropItems(email, items, env);
      }
    }
    const vault = await getHostVaultConfig(env);
    return jsonRes({
      authenticated: true,
      email,
      isAdmin: isAdminEmail(email),
      hostVaultReady: Boolean(vault.configured),
      count: items.length,
      items
    });
  }

  // POST /api/quickdrop — Append a new text/link message or Host Drive file metadata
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
        scheduleQuickDropDriveSync(ctx, email, nextList, env);
        return jsonRes({ ok: true, items: created, total: nextList.length });
      }

      const item = normalizeQuickDropItem(body);
      if (!item.text && !item.file) {
        return jsonRes({ ok: false, error: "Nội dung gửi không được để trống." }, 400);
      }

      const nextList = [...existing, item];
      await saveQuickDropItems(email, nextList, env);
      scheduleQuickDropDriveSync(ctx, email, nextList, env);
      return jsonRes({ ok: true, item, total: nextList.length });
    } catch {
      return jsonRes({ ok: false, error: "Không thể lưu tin nhắn lúc này." }, 500);
    }
  }

  // DELETE /api/quickdrop/:id — Permanently remove message & delete file from Admin Host Drive
  const idMatch = pathname.match(/^\/api\/quickdrop\/([^/]+)$/);
  if (idMatch && request.method === "DELETE") {
    const id = decodeURIComponent(idMatch[1]);
    const existing = await getQuickDropItems(email, env);
    const target = existing.find((it) => it.id === id);
    if (!target) {
      return jsonRes({ ok: false, error: "Không tìm thấy tin nhắn cần xóa." }, 404);
    }

    if (target.file?.driveFileId) {
      await deleteHostDriveFile(target.file.driveFileId, env);
    }

    const nextList = existing.filter((it) => it.id !== id);
    await saveQuickDropItems(email, nextList, env);
    scheduleQuickDropDriveSync(ctx, email, nextList, env);
    return jsonRes({ ok: true, id, deletedItem: target, count: nextList.length });
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
