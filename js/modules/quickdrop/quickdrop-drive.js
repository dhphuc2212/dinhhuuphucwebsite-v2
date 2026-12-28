window.DhpQuickDropDrive = (function () {
  // 4 MB chunks — exact multiple of 256 KB as required by Google Drive Resumable Upload API
  const CHUNK_SIZE = 4 * 1024 * 1024;
  const MAX_CHUNK_RETRIES = 2;

  // Strictly in-memory caches (zero localStorage)
  const previewUrlCache = new Map();
  const previewInFlight = new Map();

  function createStorageError(code, message) {
    const err = new Error(message || "Không thể kết nối kho lưu trữ lúc này.");
    err.code = code;
    return err;
  }

  function clearAccountCache() {
    for (const url of previewUrlCache.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    previewUrlCache.clear();
    previewInFlight.clear();
  }

  function revokePreview(cacheKey) {
    if (!cacheKey) return;
    const existing = previewUrlCache.get(cacheKey);
    if (existing) {
      try {
        URL.revokeObjectURL(existing);
      } catch {}
      previewUrlCache.delete(cacheKey);
    }
  }

  function preseedImagePreview(cacheKey, fileOrBlob) {
    if (!cacheKey || !fileOrBlob) return "";
    revokePreview(cacheKey);
    try {
      const objUrl = URL.createObjectURL(fileOrBlob);
      previewUrlCache.set(cacheKey, objUrl);
      return objUrl;
    } catch {
      return "";
    }
  }

  function getCachedPreviewUrl(cacheKey) {
    return previewUrlCache.get(cacheKey) || "";
  }

  function getAuthHeaders() {
    return window.DhpApi?.getAuthHeaders ? window.DhpApi.getAuthHeaders() : {};
  }

  function putChunkDirectXhr({ sessionUri, chunkBlob, contentRange, mimeType, onChunkProgress }) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", sessionUri, true);
      if (mimeType) xhr.setRequestHeader("Content-Type", mimeType);
      if (contentRange) xhr.setRequestHeader("Content-Range", contentRange);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && typeof onChunkProgress === "function") {
          onChunkProgress(ev.loaded);
        }
      };

      xhr.onload = () => {
        if (xhr.status === 0) {
          reject(new Error("CORS_OR_NETWORK"));
          return;
        }
        resolve({
          status: xhr.status,
          rangeHeader: xhr.getResponseHeader("Range") || "",
          responseText: xhr.responseText || ""
        });
      };

      xhr.onerror = () => reject(new Error("CORS_OR_NETWORK"));
      xhr.onabort = () => reject(new Error("ABORTED"));
      xhr.send(chunkBlob);
    });
  }

  function putChunkViaProxyXhr({ sessionUri, chunkBlob, contentRange, mimeType, onChunkProgress }) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", "/api/quickdrop/upload-chunk", true);
      xhr.withCredentials = true;

      const authHeaders = getAuthHeaders();
      Object.entries(authHeaders).forEach(([k, v]) => {
        if (v) xhr.setRequestHeader(k, v);
      });
      xhr.setRequestHeader("X-Upload-Uri", sessionUri);
      if (mimeType) xhr.setRequestHeader("Content-Type", mimeType);
      if (contentRange) xhr.setRequestHeader("Content-Range", contentRange);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && typeof onChunkProgress === "function") {
          onChunkProgress(ev.loaded);
        }
      };

      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) {
          resolve({
            status: xhr.status || 502,
            rangeHeader: "",
            responseText: xhr.responseText || ""
          });
          return;
        }
        try {
          const parsed = JSON.parse(xhr.responseText || "{}");
          resolve({
            status: Number(parsed.status) || 502,
            rangeHeader: parsed.rangeHeader || "",
            responseText: parsed.responseText || ""
          });
        } catch {
          resolve({ status: 502, rangeHeader: "", responseText: "" });
        }
      };

      xhr.onerror = () => reject(new Error("NETWORK_ERROR"));
      xhr.onabort = () => reject(new Error("ABORTED"));
      xhr.send(chunkBlob);
    });
  }

  async function probeResumableOffset(sessionUri, totalSize, useProxy) {
    try {
      const fn = useProxy ? putChunkViaProxyXhr : putChunkDirectXhr;
      const res = await fn({
        sessionUri,
        chunkBlob: null,
        contentRange: `bytes */${totalSize}`,
        mimeType: ""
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
    if (!file) throw createStorageError("INVALID_FILE", "Không có tệp hợp lệ để tải lên.");

    const mimeType = file.type || "application/octet-stream";
    const totalSize = Number(file.size) || 0;

    if (typeof onProgress === "function") onProgress(1);

    const init = await window.DhpQuickDropApi.initUpload({
      name: file.name || "tep-quickdrop",
      size: totalSize,
      mimeType
    });

    if (!init?.ok || !init.sessionUri) {
      throw createStorageError(
        init?.code || "UPLOAD_INIT_FAILED",
        init?.error || "Không thể khởi tạo phiên tải tệp lên kho lưu trữ."
      );
    }

    const sessionUri = init.sessionUri;
    let useProxyFallback = false;

    const sendChunk = async (opts) => {
      if (!useProxyFallback) {
        try {
          return await putChunkDirectXhr(opts);
        } catch (err) {
          if (err?.message === "ABORTED") throw err;
          // Transparently fall back to streaming chunk relay if direct browser PUT is blocked by CORS/network
          useProxyFallback = true;
        }
      }
      return await putChunkViaProxyXhr(opts);
    };

    // Handle 0-byte empty files cleanly
    if (totalSize === 0) {
      const res = await sendChunk({
        sessionUri,
        chunkBlob: new Blob([]),
        contentRange: "",
        mimeType
      });
      if (res.status !== 200 && res.status !== 201) {
        throw createStorageError("UPLOAD_FAILED", "Tải tệp rỗng lên không thành công.");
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

      try {
        const res = await sendChunk({
          sessionUri,
          chunkBlob: chunk,
          contentRange,
          mimeType,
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

        if ((res.status >= 500 || res.status === 429) && attempt < MAX_CHUNK_RETRIES) {
          attempt++;
          await new Promise((r) => setTimeout(r, 800 * attempt));
          const probed = await probeResumableOffset(sessionUri, totalSize, useProxyFallback);
          if (probed && typeof probed === "object" && probed.done) {
            if (typeof onProgress === "function") onProgress(100);
            return JSON.parse(probed.responseText);
          }
          if (typeof probed === "number" && probed > offset) offset = probed;
          continue;
        }

        throw createStorageError("UPLOAD_FAILED", `Tải tệp thất bại (mã ${res.status}).`);
      } catch (err) {
        if (err?.code) throw err;
        if (attempt < MAX_CHUNK_RETRIES) {
          attempt++;
          await new Promise((r) => setTimeout(r, 900 * attempt));
          const probed = await probeResumableOffset(sessionUri, totalSize, useProxyFallback);
          if (probed && typeof probed === "object" && probed.done) {
            if (typeof onProgress === "function") onProgress(100);
            return JSON.parse(probed.responseText);
          }
          if (typeof probed === "number" && probed > offset) offset = probed;
          continue;
        }
        throw createStorageError("UPLOAD_FAILED", "Mất kết nối mạng trong lúc tải tệp lên.");
      }
    }

    throw createStorageError("UPLOAD_FAILED", "Không hoàn tất được quá trình tải tệp.");
  }

  async function fetchImagePreviewUrl(itemId) {
    if (!itemId) return "";
    if (previewUrlCache.has(itemId)) {
      return previewUrlCache.get(itemId);
    }
    if (previewInFlight.has(itemId)) {
      return previewInFlight.get(itemId);
    }

    const promise = (async () => {
      try {
        const res = await fetch(window.DhpQuickDropApi.getFileUrl(itemId, false), {
          method: "GET",
          credentials: "include",
          headers: getAuthHeaders()
        });
        if (!res.ok) return "";
        const blob = await res.blob();
        if (!blob || blob.size === 0) return "";
        const objUrl = URL.createObjectURL(blob);
        previewUrlCache.set(itemId, objUrl);
        return objUrl;
      } catch {
        return "";
      } finally {
        previewInFlight.delete(itemId);
      }
    })();

    previewInFlight.set(itemId, promise);
    return promise;
  }

  async function downloadOriginalFile(itemId, fileName = "quickdrop-file", { onProgress } = {}) {
    if (!itemId) throw createStorageError("INVALID_FILE", "Thiếu mã tệp cần tải.");

    const res = await fetch(window.DhpQuickDropApi.getFileUrl(itemId, true), {
      method: "GET",
      credentials: "include",
      headers: getAuthHeaders()
    });

    if (!res.ok) {
      if (res.status === 404) {
        throw createStorageError("FILE_NOT_FOUND", "Tệp không còn tồn tại trong kho lưu trữ.");
      }
      throw createStorageError("DOWNLOAD_FAILED", "Không thể tải tệp xuống lúc này.");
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

  return {
    clearAccountCache,
    preseedImagePreview,
    getCachedPreviewUrl,
    revokePreview,
    uploadFileResumable,
    fetchImagePreviewUrl,
    downloadOriginalFile
  };
})();
