window.SecondBrainApi = (function () {
  async function checkHealth() {
    return window.DhpApi.request("/api/brain/health");
  }

  async function listItems() {
    return window.DhpApi.request("/api/brain");
  }

  async function getItem(id) {
    return window.DhpApi.request(`/api/brain/item/${encodeURIComponent(id)}`);
  }

  async function ingestItem(payload) {
    return window.DhpApi.request("/api/brain", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  async function saveManual(payload) {
    return ingestItem({ ...payload, skipAi: true, sourceType: "manual" });
  }

  async function updateItem(id, payload) {
    return window.DhpApi.request(`/api/brain/item/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  }

  async function askBrain(question, history = []) {
    return window.DhpApi.request("/api/brain/ask", {
      method: "POST",
      body: JSON.stringify({
        question,
        history,
        today: window.DhpUtils?.getTodayIso ? window.DhpUtils.getTodayIso() : "",
        timezone: window.DhpUtils?.getTimezone ? window.DhpUtils.getTimezone() : "Asia/Ho_Chi_Minh"
      })
    });
  }

  async function deleteItem(id) {
    return window.DhpApi.request(`/api/brain/item/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  async function uploadLargeMedia(file, onProgress) {
    const mimeType =
      (file.type || "").toLowerCase() ||
      (/\.(mp4|m4v)$/i.test(file.name)
        ? "video/mp4"
        : /\.webm$/i.test(file.name)
        ? "video/webm"
        : /\.mov$/i.test(file.name)
        ? "video/quicktime"
        : /\.3gp$/i.test(file.name)
        ? "video/3gpp"
        : /\.m4a$/i.test(file.name)
        ? "audio/mp4"
        : /\.mp3$/i.test(file.name)
        ? "audio/mpeg"
        : /\.wav$/i.test(file.name)
        ? "audio/wav"
        : /\.pdf$/i.test(file.name)
        ? "application/pdf"
        : "application/octet-stream");

    const initRes = await window.DhpApi.request("/api/brain/media/init", {
      method: "POST",
      body: JSON.stringify({
        fileName: file.name || "video.mp4",
        mimeType,
        fileSize: file.size
      })
    });

    if (!initRes || !initRes.ok || !initRes.uploadId) {
      return {
        ok: false,
        authenticated: initRes?.authenticated,
        error: initRes?.error || "Không thể khởi tạo phiên tải tệp lên."
      };
    }

    const chunkSize = Number(initRes.chunkSize) || 4 * 1024 * 1024;
    let offset = 0;
    let uploadedFile = null;

    while (offset < file.size) {
      const end = Math.min(file.size, offset + chunkSize);
      const isFinal = end >= file.size;
      const slice = file.slice(offset, end);

      const url = `/api/brain/media/chunk?uploadId=${encodeURIComponent(initRes.uploadId)}&offset=${offset}&final=${
        isFinal ? "1" : "0"
      }`;
      const res = await fetch(url, {
        method: "PUT",
        credentials: "include",
        cache: "no-store",
        headers: window.DhpApi.getAuthHeaders({ "Content-Type": "application/octet-stream" }),
        body: slice
      });

      const text = await res.text();
      let chunkJson = null;
      try {
        chunkJson = JSON.parse(text);
      } catch {
        chunkJson = { ok: false, error: text || `HTTP ${res.status}` };
      }

      if (!res.ok || !chunkJson?.ok) {
        return { ok: false, error: chunkJson?.error || `Lỗi tải dữ liệu (${res.status}).` };
      }

      offset = end;
      if (typeof onProgress === "function") {
        onProgress(Math.min(100, Math.round((offset / file.size) * 100)), offset, file.size);
      }

      if (isFinal) {
        uploadedFile = chunkJson.file;
      }
    }

    if (!uploadedFile || !uploadedFile.uri) {
      return { ok: false, error: "Tải tệp xong nhưng không nhận được mã tệp tạm." };
    }

    return {
      ok: true,
      file: {
        name: uploadedFile.name,
        uri: uploadedFile.uri,
        mimeType: uploadedFile.mimeType || mimeType,
        fileName: file.name || "media"
      }
    };
  }

  async function listChatThreads() {
    return window.DhpApi.request("/api/brain/chats");
  }

  async function saveChatThreads(threads = []) {
    return window.DhpApi.request("/api/brain/chats", {
      method: "POST",
      body: JSON.stringify({ threads })
    });
  }

  return {
    checkHealth,
    listItems,
    getItem,
    ingestItem,
    saveManual,
    updateItem,
    askBrain,
    deleteItem,
    uploadLargeMedia,
    listChatThreads,
    saveChatThreads
  };
})();
