const VALID_KINDS = new Set(["text", "image", "file"]);

function kvKey(email) {
  return `quickdrop_items:${String(email || "").toLowerCase().trim()}`;
}

function extractExtension(fileName = "", mimeType = "") {
  const cleanName = String(fileName || "").trim();
  const dotIdx = cleanName.lastIndexOf(".");
  if (dotIdx > 0 && dotIdx < cleanName.length - 1) {
    const ext = cleanName.slice(dotIdx + 1).replace(/[^a-z0-9]/gi, "").toUpperCase();
    if (ext && ext.length <= 8) return ext;
  }
  const mimePart = String(mimeType || "").split("/")[1] || "";
  if (mimePart) {
    return mimePart.replace(/^x-/, "").split("+")[0].replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 8) || "FILE";
  }
  return "FILE";
}

function inferKind(rawKind, fileMeta) {
  if (VALID_KINDS.has(rawKind)) return rawKind;
  if (fileMeta && fileMeta.driveFileId) {
    return /^image\//i.test(fileMeta.mimeType || "") ? "image" : "file";
  }
  return "text";
}

export function normalizeQuickDropItem(raw = {}) {
  const nowIso = new Date().toISOString();

  let file = null;
  if (raw.file && typeof raw.file === "object" && String(raw.file.driveFileId || "").trim()) {
    const name = String(raw.file.name || "tep-dinh-kem").trim().slice(0, 240) || "tep-dinh-kem";
    const mimeType = String(raw.file.mimeType || "application/octet-stream").trim().slice(0, 140);
    const parsedSize = Number(raw.file.size);
    const size = Number.isFinite(parsedSize) && parsedSize >= 0 ? Math.round(parsedSize) : 0;
    const driveFileId = String(raw.file.driveFileId || "").trim().slice(0, 200);
    const webViewLink = String(raw.file.webViewLink || "").trim().slice(0, 500);

    file = {
      driveFileId,
      name,
      size,
      mimeType,
      ext: extractExtension(name, mimeType),
      webViewLink: /^https?:\/\//i.test(webViewLink) ? webViewLink : ""
    };
  }

  const kind = inferKind(raw.kind, file);
  const text = String(raw.text || "").trim().slice(0, 16000);

  const id =
    raw.id && /^qd_[a-z0-9_]+$/i.test(String(raw.id))
      ? String(raw.id)
      : `qd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    kind,
    text,
    file,
    createdAt: raw.createdAt || nowIso
  };
}

export async function getQuickDropItems(email, env) {
  if (!email || !env?.AUTH_SESSIONS) return [];
  try {
    const raw = await env.AUTH_SESSIONS.get(kvKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
    return list
      .filter((x) => x && typeof x === "object" && x.id)
      .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
  } catch {
    return [];
  }
}

export async function saveQuickDropItems(email, items, env) {
  if (!email || !env?.AUTH_SESSIONS) return false;
  // Permanent storage without expirationTtl — only deleted manually by user
  await env.AUTH_SESSIONS.put(
    kvKey(email),
    JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      items: Array.isArray(items) ? items : []
    })
  );
  return true;
}
