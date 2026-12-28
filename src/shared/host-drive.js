import { corsPreflight, jsonRes } from "./http.js";
import { resolveUserEmail } from "./session.js";

export const GOOGLE_CLIENT_ID = "645926964017-6hqgk9jf1umh6qu1tc6vu0ec5c233pta.apps.googleusercontent.com";
export const DEFAULT_HOST_ROOT_FOLDER_ID = "1j82Cu0s-cMwbNFlFx7fiWxw2IcmqJ63V";
export const HOST_VAULT_KV_KEY = "system:host_drive_vault";
export const ADMIN_EMAILS = new Set([
  "dhphuc2212@gmail.com",
  "dhphuc2212@dinhhuuphuc.com"
]);

const FOLDER_MIME = "application/vnd.google-apps.folder";

export function isAdminEmail(email = "") {
  return ADMIN_EMAILS.has(String(email || "").toLowerCase().trim());
}

export function extractDriveFolderId(raw = "") {
  const text = String(raw || "").trim();
  if (!text) return "";
  const patterns = [
    /\/folders\/([-\w]{10,})/i,
    /\/drive\/u\/\d+\/folders\/([-\w]{10,})/i,
    /[?&]id=([-\w]{10,})/i,
    /^([-\w]{10,})$/
  ];
  for (const pat of patterns) {
    const m = text.match(pat);
    if (m && m[1]) return m[1];
  }
  return "";
}

function escapeDriveQ(val = "") {
  return String(val || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function sanitizeSegment(raw = "") {
  return String(raw || "")
    .trim()
    .replace(/[\\/\r\n\t]+/g, "_")
    .slice(0, 140);
}

export async function getHostVaultConfig(env) {
  if (!env?.AUTH_SESSIONS) {
    return {
      configured: false,
      rootFolderId: DEFAULT_HOST_ROOT_FOLDER_ID,
      hostEmail: ""
    };
  }
  try {
    const raw = await env.AUTH_SESSIONS.get(HOST_VAULT_KV_KEY);
    if (!raw) {
      return {
        configured: false,
        rootFolderId: DEFAULT_HOST_ROOT_FOLDER_ID,
        hostEmail: ""
      };
    }
    const parsed = JSON.parse(raw);
    return {
      ...parsed,
      configured: Boolean(parsed.refreshToken),
      rootFolderId: parsed.rootFolderId || DEFAULT_HOST_ROOT_FOLDER_ID,
      hostEmail: parsed.hostEmail || ""
    };
  } catch {
    return {
      configured: false,
      rootFolderId: DEFAULT_HOST_ROOT_FOLDER_ID,
      hostEmail: ""
    };
  }
}

export async function saveHostVaultConfig(patch, env) {
  if (!env?.AUTH_SESSIONS) return null;
  const current = await getHostVaultConfig(env);
  const next = {
    refreshToken: patch.refreshToken !== undefined ? patch.refreshToken : current.refreshToken || null,
    accessToken: patch.accessToken !== undefined ? patch.accessToken : current.accessToken || "",
    accessExpiresAt: patch.accessExpiresAt !== undefined ? patch.accessExpiresAt : current.accessExpiresAt || 0,
    hostEmail: patch.hostEmail !== undefined ? patch.hostEmail : current.hostEmail || "",
    rootFolderId:
      (patch.rootFolderId ? extractDriveFolderId(patch.rootFolderId) : "") ||
      current.rootFolderId ||
      DEFAULT_HOST_ROOT_FOLDER_ID,
    updatedAt: new Date().toISOString()
  };
  await env.AUTH_SESSIONS.put(HOST_VAULT_KV_KEY, JSON.stringify(next));
  return { ...next, configured: Boolean(next.refreshToken) };
}

export async function getHostDriveAccessToken(env, forceRefresh = false) {
  const vault = await getHostVaultConfig(env);
  if (!vault.configured || !vault.refreshToken) {
    return { ok: false, reason: "host_vault_not_configured", rootFolderId: vault.rootFolderId };
  }

  if (!forceRefresh && vault.accessToken && Number(vault.accessExpiresAt) > Date.now() + 120000) {
    return {
      ok: true,
      accessToken: vault.accessToken,
      rootFolderId: vault.rootFolderId,
      hostEmail: vault.hostEmail
    };
  }

  if (!env?.GOOGLE_CLIENT_SECRET) {
    return { ok: false, reason: "missing_client_secret", rootFolderId: vault.rootFolderId };
  }

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        refresh_token: vault.refreshToken,
        grant_type: "refresh_token"
      })
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      return {
        ok: false,
        reason: data?.error || "host_refresh_failed",
        rootFolderId: vault.rootFolderId
      };
    }

    const expiresIn = Math.max(120, Number(data.expires_in) || 3600);
    await saveHostVaultConfig(
      {
        accessToken: data.access_token,
        accessExpiresAt: Date.now() + expiresIn * 1000,
        ...(data.refresh_token ? { refreshToken: data.refresh_token } : {})
      },
      env
    );

    return {
      ok: true,
      accessToken: data.access_token,
      rootFolderId: vault.rootFolderId,
      hostEmail: vault.hostEmail
    };
  } catch {
    return { ok: false, reason: "network_error", rootFolderId: vault.rootFolderId };
  }
}

export async function hostDriveFetch(url, options = {}, env = {}) {
  let tk = await getHostDriveAccessToken(env, false);
  if (!tk.ok) return { ok: false, status: 503, hostAuthError: tk.reason, json: async () => ({}) };

  const makeReq = (accessToken) =>
    fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${accessToken}`
      }
    });

  let res = await makeReq(tk.accessToken);
  if (res.status === 401) {
    tk = await getHostDriveAccessToken(env, true);
    if (tk.ok) res = await makeReq(tk.accessToken);
  }
  return res;
}

const inFlightFolders = new Map();

async function listMatchingChildFolders(parentId, folderName, env) {
  const safeName = sanitizeSegment(folderName);
  const q = encodeURIComponent(
    `name = '${escapeDriveQ(safeName)}' and mimeType = '${FOLDER_MIME}' and '${escapeDriveQ(parentId)}' in parents and trashed = false`
  );
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime%20asc&fields=files(id,name,createdTime)&pageSize=20&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const listRes = await hostDriveFetch(listUrl, { method: "GET" }, env);
  if (!listRes.ok) return null;
  const listData = await listRes.json();
  const files = Array.isArray(listData.files) ? listData.files.filter((f) => f && f.id) : [];
  files.sort((a, b) => {
    const tCmp = String(a.createdTime || "").localeCompare(String(b.createdTime || ""));
    if (tCmp !== 0) return tCmp;
    return String(a.id).localeCompare(String(b.id));
  });
  return files;
}

async function listFolderChildren(folderId, env) {
  const q = encodeURIComponent(`'${escapeDriveQ(folderId)}' in parents and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const res = await hostDriveFetch(url, { method: "GET" }, env);
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.files) ? data.files.filter((f) => f && f.id) : [];
}

async function moveDriveItemToParent(itemId, fromParentId, toParentId, env) {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    itemId
  )}?addParents=${encodeURIComponent(toParentId)}&removeParents=${encodeURIComponent(
    fromParentId
  )}&supportsAllDrives=true&fields=id,parents`;
  const res = await hostDriveFetch(url, { method: "PATCH" }, env);
  return Boolean(res.ok);
}

async function mergeFoldersIntoCanonical(canonicalId, duplicateIds = [], env = {}, depth = 0) {
  let mergedCount = 0;
  if (!canonicalId || !Array.isArray(duplicateIds) || duplicateIds.length === 0 || depth > 5) {
    return mergedCount;
  }

  for (const dupId of duplicateIds) {
    if (!dupId || dupId === canonicalId) continue;
    try {
      const children = await listFolderChildren(dupId, env);
      let allMoved = true;

      for (const child of children) {
        if (child.mimeType === FOLDER_MIME && depth < 5) {
          const existingMatches = await listMatchingChildFolders(canonicalId, child.name, env);
          if (existingMatches && existingMatches.length > 0) {
            const targetSubId = existingMatches[0].id;
            const extraSubs = existingMatches.slice(1).map((f) => f.id);
            await mergeFoldersIntoCanonical(targetSubId, [...extraSubs, child.id], env, depth + 1);
            continue;
          }
        }
        const moved = await moveDriveItemToParent(child.id, dupId, canonicalId, env);
        if (!moved) allMoved = false;
      }

      if (allMoved) {
        const remaining = await listFolderChildren(dupId, env);
        if (remaining.length === 0) {
          const delRes = await hostDriveFetch(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(dupId)}?supportsAllDrives=true`,
            { method: "DELETE" },
            env
          );
          if (delRes.ok || delRes.status === 204 || delRes.status === 404) {
            mergedCount++;
          }
        }
      }
    } catch {}
  }

  return mergedCount;
}

export async function cleanupDuplicateHostFolders(env) {
  const vault = await getHostVaultConfig(env);
  if (!vault.configured) {
    return { ok: false, mergedCount: 0, canonicalUsersId: "" };
  }
  const rootId = vault.rootFolderId || DEFAULT_HOST_ROOT_FOLDER_ID;
  const usersMatches = await listMatchingChildFolders(rootId, "users", env);
  if (!usersMatches || usersMatches.length === 0) {
    return { ok: true, mergedCount: 0, canonicalUsersId: "" };
  }

  const canonicalUsersId = usersMatches[0].id;
  let mergedCount = 0;

  if (usersMatches.length > 1) {
    mergedCount += await mergeFoldersIntoCanonical(
      canonicalUsersId,
      usersMatches.slice(1).map((f) => f.id),
      env,
      0
    );
  }

  // Also deduplicate any duplicate <email> folders directly inside canonical users/
  const emailChildren = await listFolderChildren(canonicalUsersId, env);
  const byEmailName = new Map();
  for (const ch of emailChildren) {
    if (ch.mimeType !== FOLDER_MIME) continue;
    const key = String(ch.name || "").toLowerCase().trim();
    if (!key) continue;
    if (!byEmailName.has(key)) byEmailName.set(key, []);
    byEmailName.get(key).push(ch);
  }

  for (const [emailName, group] of byEmailName.entries()) {
    const canonicalEmailId = group[0].id;
    if (group.length > 1) {
      mergedCount += await mergeFoldersIntoCanonical(
        canonicalEmailId,
        group.slice(1).map((f) => f.id),
        env,
        1
      );
    }
    if (env?.AUTH_SESSIONS) {
      try {
        await env.AUTH_SESSIONS.put(`host_folder:${rootId}:users/${emailName}`, canonicalEmailId);
        // Also refresh feature subfolder caches (quickdrop, ai-chat, second-brain, tracker)
        const subChildren = await listFolderChildren(canonicalEmailId, env);
        for (const sub of subChildren) {
          if (sub.mimeType !== FOLDER_MIME) continue;
          const subName = sanitizeSegment(sub.name || "");
          if (subName) {
            await env.AUTH_SESSIONS.put(`host_folder:${rootId}:users/${emailName}/${subName}`, sub.id);
          }
        }
      } catch {}
    }
  }

  if (env?.AUTH_SESSIONS) {
    try {
      await env.AUTH_SESSIONS.put(`host_folder:${rootId}:users`, canonicalUsersId);
      await env.AUTH_SESSIONS.put(`host_folder:${rootId}:dedup_v1`, "1");
    } catch {}
  }

  return { ok: true, mergedCount, canonicalUsersId };
}

async function findChildFolderReadOnly(parentId, folderName, env) {
  const files = await listMatchingChildFolders(parentId, folderName, env);
  if (!files || files.length === 0) return "";
  return files[0].id;
}

async function findOrCreateChildFolder(parentId, folderName, env) {
  const safeName = sanitizeSegment(folderName);
  const lockKey = `${parentId}::${safeName}`;
  if (inFlightFolders.has(lockKey)) {
    return inFlightFolders.get(lockKey);
  }

  const task = (async () => {
    const existing = await listMatchingChildFolders(parentId, safeName, env);
    if (existing === null) return "";
    if (existing.length >= 1) {
      const canonicalId = existing[0].id;
      if (existing.length > 1) {
        await mergeFoldersIntoCanonical(
          canonicalId,
          existing.slice(1).map((f) => f.id),
          env,
          0
        );
      }
      return canonicalId;
    }

    const createRes = await hostDriveFetch(
      "https://www.googleapis.com/drive/v3/files?fields=id,name,createdTime&supportsAllDrives=true",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: safeName,
          mimeType: FOLDER_MIME,
          parents: [parentId]
        })
      },
      env
    );
    if (!createRes.ok) return "";
    const created = await createRes.json();
    const createdId = created?.id || "";
    if (!createdId) return "";

    // Post-create race reconciliation across distributed isolates:
    // If another isolate created the same folder simultaneously, converge on the oldest canonical folder and merge/delete duplicates.
    const after = await listMatchingChildFolders(parentId, safeName, env);
    if (after && after.length > 1) {
      const canonicalId = after[0].id;
      await mergeFoldersIntoCanonical(
        canonicalId,
        after.slice(1).map((f) => f.id),
        env,
        0
      );
      return canonicalId;
    }

    return createdId;
  })().finally(() => {
    inFlightFolders.delete(lockKey);
  });

  inFlightFolders.set(lockKey, task);
  return task;
}

export async function findHostFolderPath(segments = [], env = {}) {
  const vault = await getHostVaultConfig(env);
  if (!vault.configured) return "";

  const cleanSegs = segments.map(sanitizeSegment).filter(Boolean);
  const rootId = vault.rootFolderId || DEFAULT_HOST_ROOT_FOLDER_ID;
  const cacheKey = `host_folder:${rootId}:${cleanSegs.join("/")}`;

  if (env?.AUTH_SESSIONS) {
    try {
      const cached = await env.AUTH_SESSIONS.get(cacheKey);
      if (cached) return cached;
    } catch {}
  }

  let parentId = rootId;
  let runningPath = "";
  for (const seg of cleanSegs) {
    runningPath = runningPath ? `${runningPath}/${seg}` : seg;
    const stepKey = `host_folder:${rootId}:${runningPath}`;
    let stepId = "";
    if (env?.AUTH_SESSIONS) {
      try {
        stepId = (await env.AUTH_SESSIONS.get(stepKey)) || "";
      } catch {}
    }
    if (!stepId) {
      stepId = await findChildFolderReadOnly(parentId, seg, env);
      if (!stepId) return "";
      if (env?.AUTH_SESSIONS) {
        try {
          await env.AUTH_SESSIONS.put(stepKey, stepId);
        } catch {}
      }
    }
    parentId = stepId;
  }

  return parentId;
}

export async function ensureHostFolderPath(segments = [], env = {}, bypassCache = false) {
  const vault = await getHostVaultConfig(env);
  if (!vault.configured) return "";

  const cleanSegs = segments.map(sanitizeSegment).filter(Boolean);
  const rootId = vault.rootFolderId || DEFAULT_HOST_ROOT_FOLDER_ID;

  // One-time self-healing cleanup to merge any legacy duplicate `users` folders automatically
  if (env?.AUTH_SESSIONS && cleanSegs[0] === "users") {
    try {
      const dedupDone = await env.AUTH_SESSIONS.get(`host_folder:${rootId}:dedup_v1`);
      if (!dedupDone) {
        await cleanupDuplicateHostFolders(env);
      }
    } catch {}
  }

  const cacheKey = `host_folder:${rootId}:${cleanSegs.join("/")}`;

  if (!bypassCache && env?.AUTH_SESSIONS) {
    try {
      const cached = await env.AUTH_SESSIONS.get(cacheKey);
      if (cached) return cached;
    } catch {}
  }

  let parentId = rootId;
  let runningPath = "";
  for (const seg of cleanSegs) {
    runningPath = runningPath ? `${runningPath}/${seg}` : seg;
    const stepKey = `host_folder:${rootId}:${runningPath}`;
    let stepId = "";
    if (!bypassCache && env?.AUTH_SESSIONS) {
      try {
        stepId = (await env.AUTH_SESSIONS.get(stepKey)) || "";
      } catch {}
    }
    if (!stepId) {
      stepId = await findOrCreateChildFolder(parentId, seg, env);
      if (!stepId) return "";
      if (env?.AUTH_SESSIONS) {
        try {
          await env.AUTH_SESSIONS.put(stepKey, stepId);
        } catch {}
      }
    }
    parentId = stepId;
  }

  return parentId;
}

export async function writeUserJsonToHostDrive(email, subFolder, fileName, dataObj, env) {
  const cleanEmail = String(email || "").toLowerCase().trim();
  if (!cleanEmail || !env?.AUTH_SESSIONS) return false;
  const vault = await getHostVaultConfig(env);
  if (!vault.configured) return false;

  const rootId = vault.rootFolderId || DEFAULT_HOST_ROOT_FOLDER_ID;
  const fileCacheKey = `host_file:${rootId}:${cleanEmail}:${subFolder}:${fileName}`;
  const jsonText = JSON.stringify(dataObj, null, 2);

  // Fast path: PATCH cached file ID directly
  let cachedFileId = "";
  try {
    cachedFileId = (await env.AUTH_SESSIONS.get(fileCacheKey)) || "";
  } catch {}

  if (cachedFileId) {
    const patchRes = await hostDriveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(cachedFileId)}?uploadType=media&supportsAllDrives=true`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: jsonText
      },
      env
    );
    if (patchRes.ok) return true;
    if (patchRes.status === 404) {
      try {
        await env.AUTH_SESSIONS.delete(fileCacheKey);
      } catch {}
      cachedFileId = "";
    }
  }

  let folderId = await ensureHostFolderPath(["users", cleanEmail, subFolder], env, false);
  if (!folderId) {
    folderId = await ensureHostFolderPath(["users", cleanEmail, subFolder], env, true);
  }
  if (!folderId) return false;

  // Check if file already exists in folder
  const q = encodeURIComponent(
    `name = '${escapeDriveQ(fileName)}' and '${escapeDriveQ(folderId)}' in parents and trashed = false`
  );
  const findRes = await hostDriveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { method: "GET" },
    env
  );
  if (findRes.ok) {
    const found = await findRes.json();
    const existingId = found?.files?.[0]?.id || "";
    if (existingId) {
      const updRes = await hostDriveFetch(
        `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=media&supportsAllDrives=true`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json; charset=UTF-8" },
          body: jsonText
        },
        env
      );
      if (updRes.ok) {
        try {
          await env.AUTH_SESSIONS.put(fileCacheKey, existingId);
        } catch {}
        return true;
      }
    }
  }

  // Create new JSON file via multipart upload
  const boundary = `dhp_json_${Date.now().toString(36)}`;
  const metadata = JSON.stringify({
    name: fileName,
    mimeType: "application/json",
    parents: [folderId]
  });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${jsonText}\r\n--${boundary}--`;

  const createRes = await hostDriveFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name",
    {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body
    },
    env
  );

  if (createRes.ok) {
    const created = await createRes.json();
    if (created?.id) {
      try {
        await env.AUTH_SESSIONS.put(fileCacheKey, created.id);
      } catch {}
    }
    return true;
  }

  return false;
}

export async function readUserJsonFromHostDrive(email, subFolder, fileName, env) {
  const cleanEmail = String(email || "").toLowerCase().trim();
  if (!cleanEmail || !env?.AUTH_SESSIONS) return null;
  const vault = await getHostVaultConfig(env);
  if (!vault.configured) return null;

  const rootId = vault.rootFolderId || DEFAULT_HOST_ROOT_FOLDER_ID;
  const fileCacheKey = `host_file:${rootId}:${cleanEmail}:${subFolder}:${fileName}`;
  let fileId = "";

  try {
    fileId = (await env.AUTH_SESSIONS.get(fileCacheKey)) || "";
  } catch {}

  if (!fileId) {
    const folderId = await findHostFolderPath(["users", cleanEmail, subFolder], env);
    if (!folderId) return null;
    const q = encodeURIComponent(
      `name = '${escapeDriveQ(fileName)}' and '${escapeDriveQ(folderId)}' in parents and trashed = false`
    );
    const findRes = await hostDriveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`,
      { method: "GET" },
      env
    );
    if (!findRes.ok) return null;
    const found = await findRes.json();
    fileId = found?.files?.[0]?.id || "";
    if (!fileId) return null;
    try {
      await env.AUTH_SESSIONS.put(fileCacheKey, fileId);
    } catch {}
  }

  const dlRes = await hostDriveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { method: "GET" },
    env
  );
  if (!dlRes.ok) {
    if (dlRes.status === 404) {
      try {
        await env.AUTH_SESSIONS.delete(fileCacheKey);
      } catch {}
    }
    return null;
  }
  try {
    return await dlRes.json();
  } catch {
    return null;
  }
}

export async function initHostResumableUpload({ email, name, size, mimeType, origin }, env) {
  const cleanEmail = String(email || "").toLowerCase().trim();
  if (!cleanEmail) return { ok: false, error: "Vui lòng đăng nhập Google trước." };

  const tk = await getHostDriveAccessToken(env, false);
  if (!tk.ok) {
    return {
      ok: false,
      code: "HOST_VAULT_NOT_READY",
      error: "Kho lưu trữ trung tâm chưa được kích hoạt. Quản trị viên cần kết nối Kho Drive chủ 1 lần."
    };
  }

  let folderId = await ensureHostFolderPath(["users", cleanEmail, "quickdrop", "files"], env, false);
  if (!folderId) {
    folderId = await ensureHostFolderPath(["users", cleanEmail, "quickdrop", "files"], env, true);
  }
  if (!folderId) {
    return {
      ok: false,
      code: "FOLDER_ACCESS_FAILED",
      error: "Không truy cập được thư mục lưu trữ trên Google Drive."
    };
  }

  const safeName = String(name || "tep-quickdrop").trim().slice(0, 240) || "tep-quickdrop";
  const safeMime = String(mimeType || "application/octet-stream").trim().slice(0, 140);
  const safeSize = Math.max(0, Number(size) || 0);

  const reqHeaders = {
    "Content-Type": "application/json; charset=UTF-8",
    "X-Upload-Content-Type": safeMime,
    "X-Upload-Content-Length": String(safeSize)
  };
  if (origin && /^https?:\/\//i.test(origin)) {
    reqHeaders.Origin = origin;
  }

  const initRes = await hostDriveFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,size,mimeType,webViewLink",
    {
      method: "POST",
      headers: reqHeaders,
      body: JSON.stringify({
        name: safeName,
        parents: [folderId]
      })
    },
    env
  );

  if (!initRes.ok) {
    // If cached folder was trashed/invalid, retry once with fresh folder lookup
    if (initRes.status === 404) {
      const freshFolderId = await ensureHostFolderPath(["users", cleanEmail, "quickdrop", "files"], env, true);
      if (freshFolderId) {
        const retryRes = await hostDriveFetch(
          "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,size,mimeType,webViewLink",
          {
            method: "POST",
            headers: reqHeaders,
            body: JSON.stringify({ name: safeName, parents: [freshFolderId] })
          },
          env
        );
        if (retryRes.ok) {
          const uri = retryRes.headers.get("Location");
          if (uri) return { ok: true, sessionUri: uri, folderId: freshFolderId };
        }
      }
    }
    return {
      ok: false,
      code: "UPLOAD_INIT_FAILED",
      error: "Không thể khởi tạo phiên tải tệp lên kho lưu trữ."
    };
  }

  const sessionUri = initRes.headers.get("Location");
  if (!sessionUri) {
    return { ok: false, code: "UPLOAD_INIT_FAILED", error: "Không nhận được phiên tải lên từ kho lưu trữ." };
  }

  return { ok: true, sessionUri, folderId };
}

export async function streamHostDriveFile(driveFileId, rangeHeader, env) {
  const headers = {};
  if (rangeHeader) headers.Range = rangeHeader;
  return hostDriveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media&supportsAllDrives=true`,
    { method: "GET", headers },
    env
  );
}

export async function deleteHostDriveFile(driveFileId, env) {
  if (!driveFileId) return { ok: true };
  try {
    const res = await hostDriveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?supportsAllDrives=true`,
      { method: "DELETE" },
      env
    );
    return { ok: Boolean(res.ok || res.status === 204 || res.status === 404) };
  } catch {
    return { ok: false };
  }
}

export async function verifyHostDriveFolderAccess(env) {
  const vault = await getHostVaultConfig(env);
  if (!vault.configured) {
    return {
      ok: false,
      connected: false,
      hostEmail: vault.hostEmail || "",
      rootFolderId: vault.rootFolderId,
      folderUrl: `https://drive.google.com/drive/folders/${vault.rootFolderId}`,
      folderName: ""
    };
  }

  const res = await hostDriveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(vault.rootFolderId)}?fields=id,name,mimeType,trashed&supportsAllDrives=true`,
    { method: "GET" },
    env
  );
  if (!res.ok) {
    return {
      ok: false,
      connected: false,
      hostEmail: vault.hostEmail || "",
      rootFolderId: vault.rootFolderId,
      folderUrl: `https://drive.google.com/drive/folders/${vault.rootFolderId}`,
      folderName: "",
      error: "Không truy cập được thư mục gốc. Hãy bấm Kết nối lại Kho Drive chủ hoặc kiểm tra Folder ID."
    };
  }
  const meta = await res.json();
  if (meta.trashed || meta.mimeType !== FOLDER_MIME) {
    return {
      ok: false,
      connected: false,
      hostEmail: vault.hostEmail || "",
      rootFolderId: vault.rootFolderId,
      folderUrl: `https://drive.google.com/drive/folders/${vault.rootFolderId}`,
      folderName: meta.name || "",
      error: "ID đã nhập không phải thư mục Google Drive hợp lệ."
    };
  }

  return {
    ok: true,
    connected: true,
    hostEmail: vault.hostEmail || "",
    rootFolderId: vault.rootFolderId,
    folderUrl: `https://drive.google.com/drive/folders/${vault.rootFolderId}`,
    folderName: meta.name || "Thư mục lưu trữ"
  };
}

export function scheduleBackground(ctx, promise) {
  if (!promise) return;
  const safePromise = Promise.resolve(promise).catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(safePromise);
  }
}

export async function handleAdminHostDriveRoutes(pathname, request, env) {
  if (pathname !== "/api/admin/host-drive" && pathname !== "/api/admin/host-drive/cleanup") return null;
  if (request.method === "OPTIONS") return corsPreflight();

  const email = await resolveUserEmail(request, env);
  if (!email || !isAdminEmail(email)) {
    return jsonRes({ ok: false, error: "Chỉ tài khoản quản trị mới có quyền truy cập cấu hình này." }, 403);
  }

  if (pathname === "/api/admin/host-drive/cleanup" && request.method === "POST") {
    try {
      const result = await cleanupDuplicateHostFolders(env);
      return jsonRes(result, 200);
    } catch {
      return jsonRes({ ok: false, error: "Không thể gộp thư mục trùng lúc này." }, 500);
    }
  }

  if (request.method === "GET") {
    const status = await verifyHostDriveFolderAccess(env);
    if (status.connected) {
      const cleaned = await cleanupDuplicateHostFolders(env).catch(() => ({ mergedCount: 0 }));
      if (cleaned?.mergedCount > 0) {
        status.mergedDuplicates = cleaned.mergedCount;
      }
    }
    return jsonRes(status, 200);
  }

  if (request.method === "POST") {
    try {
      const body = await request.json();
      const folderId = extractDriveFolderId(body.folderUrl || body.rootFolderId || "");
      if (!folderId) {
        return jsonRes({ ok: false, error: "Link hoặc ID thư mục Google Drive không hợp lệ." }, 400);
      }
      await saveHostVaultConfig({ rootFolderId: folderId }, env);
      const status = await verifyHostDriveFolderAccess(env);
      return jsonRes(status, 200);
    } catch {
      return jsonRes({ ok: false, error: "Không thể cập nhật cấu hình thư mục lưu trữ." }, 500);
    }
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
