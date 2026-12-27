window.DhpQuickDropDrive = (function () {
  const FOLDER_NAME = "DHP_QuickDrop";
  const FOLDER_MIME = "application/vnd.google-apps.folder";
  // 4 MB chunks — exact multiple of 256 KB as required by Google Drive Resumable Upload API
  const CHUNK_SIZE = 4 * 1024 * 1024;
  const MAX_CHUNK_RETRIES = 2;

  // Strictly in-memory caches (zero localStorage)
  let cachedFolderEmail = "";
  let cachedFolderId = "";
  const previewUrlCache = new Map();
  const previewInFlight = new Map();

  function createDriveError(code, message) {
    const err = new Error(message || "Lỗi kết nối Google Drive.");
    err.code = code;
    return err;
  }

  function clearAccountCache() {
    cachedFolderEmail = "";
    cachedFolderId = "";
    for (const url of previewUrlCache.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    previewUrlCache.clear();
    previewInFlight.clear();
  }

  function revokePreview(driveFileId) {
    if (!driveFileId) return;
    const existing = previewUrlCache.get(driveFileId);
    if (existing) {
      try {
        URL.revokeObjectURL(existing);
      } catch {}
      previewUrlCache.delete(driveFileId);
    }
  }

  function preseedImagePreview(driveFileId, fileOrBlob) {
    if (!driveFileId || !fileOrBlob) return "";
    revokePreview(driveFileId);
    try {
      const objUrl = URL.createObjectURL(fileOrBlob);
      previewUrlCache.set(driveFileId, objUrl);
      return objUrl;
    } catch {
      return "";
    }
  }

  function getCachedPreviewUrl(driveFileId) {
    return previewUrlCache.get(driveFileId) || "";
  }

  async function requireFreshToken(forceRefresh = false) {
    const Api = window.CalendarApi;
    if (!Api) throw createDriveError("AUTH_REQUIRED", "Vui lòng đăng nhập Google trước.");
    const token = await Api.ensureValidAccessToken(forceRefresh);
    if (!token) {
      throw createDriveError("AUTH_REQUIRED", "Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.");
    }
    return token;
  }

  function isInsufficientScopeResponse(status, errJson) {
    if (status !== 403) return false;
    const reason = errJson?.error?.errors?.[0]?.reason || "";
    const msg = String(errJson?.error?.message || "").toLowerCase();
    return (
      reason === "insufficientPermissions" ||
      reason === "forbidden" ||
      msg.includes("insufficient") ||
      msg.includes("scope") ||
      msg.includes("permission")
    );
  }

  async function ensureQuickDropFolder() {
    const auth = window.CalendarApi?.getAuthState?.();
    const email = (auth?.userEmail || "").toLowerCase();
    if (cachedFolderId && cachedFolderEmail && cachedFolderEmail === email) {
      return cachedFolderId;
    }

    await requireFreshToken(false);

    const q = encodeURIComponent(
      `name = '${FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`
    );
    const listUrl = `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name)&pageSize=5`;
    const listRes = await window.CalendarApi.googleApiFetch(listUrl, { method: "GET" });

    if (!listRes.ok) {
      const errJson = await listRes.json().catch(() => ({}));
      if (isInsufficientScopeResponse(listRes.status, errJson)) {
        throw createDriveError(
          "MISSING_DRIVE_SCOPE",
          "Tài khoản chưa cấp quyền lưu tệp trên Google Drive. Hãy bấm nút Kết nối Google Drive ở trên."
        );
      }
      throw createDriveError("DRIVE_ERROR", "Không thể truy cập thư mục DHP_QuickDrop trên Google Drive.");
    }

    const listData = await listRes.json();
    if (Array.isArray(listData.files) && listData.files.length > 0 && listData.files[0].id) {
      cachedFolderId = listData.files[0].id;
      cachedFolderEmail = email;
      return cachedFolderId;
    }

    // Create dedicated DHP_QuickDrop folder on user's Google Drive
    const createRes = await window.CalendarApi.googleApiFetch(
      "https://www.googleapis.com/drive/v3/files?fields=id,name",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: FOLDER_NAME,
          mimeType: FOLDER_MIME
        })
      }
    );

    if (!createRes.ok) {
      const errJson = await createRes.json().catch(() => ({}));
      if (isInsufficientScopeResponse(createRes.status, errJson)) {
        throw createDriveError(
          "MISSING_DRIVE_SCOPE",
          "Tài khoản chưa cấp quyền tạo thư mục trên Google Drive. Hãy bấm nút Kết nối Google Drive."
        );
      }
      throw createDriveError("DRIVE_ERROR", "Không thể tạo thư mục DHP_QuickDrop trên Google Drive.");
    }

    const created = await createRes.json();
    cachedFolderId = created.id;
    cachedFolderEmail = email;
    return cachedFolderId;
  }

  async function initResumableSession(file, folderId, mimeType) {
    const startUpload = async (token) => {
      return fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,mimeType,webViewLink",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": mimeType,
            "X-Upload-Content-Length": String(file.size || 0)
          },
          body: JSON.stringify({
            name: file.name || "tep-quickdrop",
            parents: [folderId]
          })
        }
      );
    };

    let token = await requireFreshToken(false);
    let res = await startUpload(token);

    if (res.status === 401) {
      token = await requireFreshToken(true);
      res = await startUpload(token);
    }

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      if (isInsufficientScopeResponse(res.status, errJson)) {
        throw createDriveError(
          "MISSING_DRIVE_SCOPE",
          "Chưa có quyền lưu tệp lên Google Drive. Hãy bấm nút Kết nối Google Drive ở trên."
        );
      }
      throw createDriveError("UPLOAD_INIT_FAILED", "Không thể khởi tạo phiên tải tệp lên Google Drive.");
    }

    const sessionUri = res.headers.get("Location");
    if (!sessionUri) {
      throw createDriveError("UPLOAD_INIT_FAILED", "Không nhận được địa chỉ tải lên từ Google Drive.");
    }
    return sessionUri;
  }

  function putChunkXhr({ sessionUri, chunkBlob, contentRange, mimeType, token, onChunkProgress }) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", sessionUri, true);
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      if (mimeType) xhr.setRequestHeader("Content-Type", mimeType);
      if (contentRange) xhr.setRequestHeader("Content-Range", contentRange);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && typeof onChunkProgress === "function") {
          onChunkProgress(ev.loaded);
        }
      };

      xhr.onload = () => {
        resolve({
          status: xhr.status,
          rangeHeader: xhr.getResponseHeader("Range") || "",
          responseText: xhr.responseText || ""
        });
      };

      xhr.onerror = () => reject(new Error("NETWORK_ERROR"));
      xhr.onabort = () => reject(new Error("ABORTED"));
      xhr.send(chunkBlob);
    });
  }

  async function probeResumableOffset(sessionUri, totalSize, token) {
    try {
      const res = await putChunkXhr({
        sessionUri,
        chunkBlob: null,
        contentRange: `bytes */${totalSize}`,
        mimeType: "",
        token
      });
      if (res.status === 308 && res.rangeHeader) {
        const m = res.rangeHeader.match(/bytes=0-(\d+)/i);
        if (m) return Number(m[1]) + 1;
      }
      if (res.status === 200 || res.status === 201) {
        return { done: true, responseText: res.responseText };
      }
    } catch {}
    return null;
  }

  async function uploadFileResumable(file, { onProgress } = {}) {
    if (!file) throw createDriveError("INVALID_FILE", "Không có tệp hợp lệ để tải lên.");

    // Always verify & refresh access token before starting upload
    await requireFreshToken(false);
    const folderId = await ensureQuickDropFolder();
    const mimeType = file.type || "application/octet-stream";
    const totalSize = Number(file.size) || 0;

    if (typeof onProgress === "function") onProgress(1);

    const sessionUri = await initResumableSession(file, folderId, mimeType);

    // Handle 0-byte empty files cleanly
    if (totalSize === 0) {
      const token = await requireFreshToken(false);
      const res = await putChunkXhr({
        sessionUri,
        chunkBlob: new Blob([]),
        contentRange: "",
        mimeType,
        token
      });
      if (res.status !== 200 && res.status !== 201) {
        throw createDriveError("UPLOAD_FAILED", "Tải tệp rỗng lên Google Drive không thành công.");
      }
      if (typeof onProgress === "function") onProgress(100);
      return JSON.parse(res.responseText);
    }

    let offset = 0;
    let attempt = 0;

    while (offset < totalSize) {
      const end = Math.min(offset + CHUNK_SIZE, totalSize);
      const chunk = file.slice(offset, end);
      const contentRange = `bytes ${offset}-${end - 1}/${totalSize}`;
      const token = await requireFreshToken(false);

      try {
        const res = await putChunkXhr({
          sessionUri,
          chunkBlob: chunk,
          contentRange,
          mimeType,
          token,
          onChunkProgress: (loadedInChunk) => {
            if (typeof onProgress === "function") {
              const pct = Math.min(99, Math.max(1, Math.round(((offset + loadedInChunk) / totalSize) * 100)));
              onProgress(pct);
            }
          }
        });

        if (res.status === 200 || res.status === 201) {
          if (typeof onProgress === "function") onProgress(100);
          return JSON.parse(res.responseText);
        }

        if (res.status === 308) {
          attempt = 0;
          const m = res.rangeHeader.match(/bytes=0-(\d+)/i);
          offset = m ? Number(m[1]) + 1 : end;
          if (typeof onProgress === "function") {
            onProgress(Math.min(99, Math.round((offset / totalSize) * 100)));
          }
          continue;
        }

        if (res.status === 401 && attempt < MAX_CHUNK_RETRIES) {
          attempt++;
          await requireFreshToken(true);
          continue;
        }

        if ((res.status >= 500 || res.status === 429) && attempt < MAX_CHUNK_RETRIES) {
          attempt++;
          await new Promise((r) => setTimeout(r, 800 * attempt));
          const probed = await probeResumableOffset(sessionUri, totalSize, await requireFreshToken(false));
          if (probed && typeof probed === "object" && probed.done) {
            if (typeof onProgress === "function") onProgress(100);
            return JSON.parse(probed.responseText);
          }
          if (typeof probed === "number" && probed > offset) offset = probed;
          continue;
        }

        throw createDriveError("UPLOAD_FAILED", `Tải tệp thất bại (mã ${res.status}).`);
      } catch (err) {
        if (err?.code) throw err;
        if (attempt < MAX_CHUNK_RETRIES) {
          attempt++;
          await new Promise((r) => setTimeout(r, 900 * attempt));
          const probed = await probeResumableOffset(sessionUri, totalSize, await requireFreshToken(false));
          if (probed && typeof probed === "object" && probed.done) {
            if (typeof onProgress === "function") onProgress(100);
            return JSON.parse(probed.responseText);
          }
          if (typeof probed === "number" && probed > offset) offset = probed;
          continue;
        }
        throw createDriveError("UPLOAD_FAILED", "Mất kết nối mạng trong lúc tải tệp lên Google Drive.");
      }
    }

    throw createDriveError("UPLOAD_FAILED", "Không hoàn tất được quá trình tải tệp.");
  }

  async function fetchImagePreviewUrl(driveFileId) {
    if (!driveFileId) return "";
    if (previewUrlCache.has(driveFileId)) {
      return previewUrlCache.get(driveFileId);
    }
    if (previewInFlight.has(driveFileId)) {
      return previewInFlight.get(driveFileId);
    }

    const promise = (async () => {
      try {
        const res = await window.CalendarApi.googleApiFetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
          { method: "GET" }
        );
        if (!res.ok) return "";
        const blob = await res.blob();
        if (!blob || blob.size === 0) return "";
        const objUrl = URL.createObjectURL(blob);
        previewUrlCache.set(driveFileId, objUrl);
        return objUrl;
      } catch {
        return "";
      } finally {
        previewInFlight.delete(driveFileId);
      }
    })();

    previewInFlight.set(driveFileId, promise);
    return promise;
  }

  async function downloadOriginalFile(driveFileId, fileName = "quickdrop-file", { onProgress } = {}) {
    if (!driveFileId) throw createDriveError("INVALID_FILE", "Thiếu mã tệp cần tải.");
    await requireFreshToken(false);

    const res = await window.CalendarApi.googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
      { method: "GET" }
    );

    if (!res.ok) {
      if (res.status === 404) {
        throw createDriveError("FILE_NOT_FOUND", "Tệp không còn tồn tại trên Google Drive.");
      }
      throw createDriveError("DOWNLOAD_FAILED", "Không thể tải tệp từ Google Drive lúc này.");
    }

    let blob;
    const total = Number(res.headers.get("Content-Length") || 0);
    if (res.body && typeof res.body.getReader === "function" && total > 0 && typeof onProgress === "function") {
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        onProgress(Math.min(100, Math.round((received / total) * 100)));
      }
      blob = new Blob(chunks, { type: res.headers.get("Content-Type") || "application/octet-stream" });
    } else {
      blob = await res.blob();
      if (typeof onProgress === "function") onProgress(100);
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName || "quickdrop-file";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 4000);
    return true;
  }

  async function deleteDriveFile(driveFileId) {
    if (!driveFileId) return { ok: true };
    revokePreview(driveFileId);
    try {
      const res = await window.CalendarApi.googleApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}`,
        { method: "DELETE" }
      );
      if (res.ok || res.status === 204 || res.status === 404) {
        return { ok: true };
      }
      return { ok: false, status: res.status };
    } catch {
      return { ok: false };
    }
  }

  return {
    FOLDER_NAME,
    clearAccountCache,
    preseedImagePreview,
    getCachedPreviewUrl,
    revokePreview,
    ensureQuickDropFolder,
    uploadFileResumable,
    fetchImagePreviewUrl,
    downloadOriginalFile,
    deleteDriveFile
  };
})();
