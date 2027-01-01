const GEMINI_API_BASE = "https://generativelanguage.googleapis.com";

export const MAX_CLIENT_MEDIA_BYTES = 200 * 1024 * 1024; // 200 MB via chunked resumable upload
export const MAX_AUTO_FETCH_VIDEO_BYTES = 60 * 1024 * 1024; // 60 MB cap for server-side auto-fetched social videos
export const CLIENT_UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB (multiple of 256 KB required by Google resumable upload)

export async function initGeminiResumableUpload({ fileName = "media.mp4", mimeType = "video/mp4", fileSize = 0, apiKey }) {
  if (!apiKey) throw new Error("Thiếu GEMINI_API_KEY");
  const sizeNum = Number(fileSize) || 0;
  if (sizeNum <= 0) throw new Error("Dung lượng tệp không hợp lệ.");

  const startUrl = `${GEMINI_API_BASE}/upload/v1beta/files?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(startUrl, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(sizeNum),
      "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      file: {
        display_name: String(fileName || "media").slice(0, 160)
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Không thể khởi tạo phiên tải lên (${res.status}): ${errText.slice(0, 180)}`);
  }

  const uploadUrl = res.headers.get("x-goog-upload-url") || res.headers.get("X-Goog-Upload-URL");
  if (!uploadUrl) {
    throw new Error("Không nhận được đường dẫn phiên tải lên.");
  }
  return uploadUrl;
}

export async function uploadChunkToGemini({ uploadUrl, bodyStream, contentLength, offset = 0, isFinal = false }) {
  if (!uploadUrl) throw new Error("Thiếu uploadUrl");
  const len = Number(contentLength) || 0;
  if (len <= 0) throw new Error("Kích thước gói dữ liệu không hợp lệ.");

  const command = isFinal ? "upload, finalize" : "upload";
  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "Content-Length": String(len),
      "X-Goog-Upload-Offset": String(Math.max(0, Number(offset) || 0)),
      "X-Goog-Upload-Command": command
    },
    body: bodyStream
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Lỗi gửi dữ liệu tải lên (${res.status}): ${errText.slice(0, 200)}`);
  }

  if (!isFinal) {
    return {
      done: false,
      uploadStatus: res.headers.get("x-goog-upload-status") || "active"
    };
  }

  const data = await res.json();
  const file = data?.file || data;
  if (!file?.uri || !file?.name) {
    throw new Error("Phản hồi tải tệp hoàn tất không hợp lệ.");
  }
  return {
    done: true,
    file: {
      name: file.name,
      uri: file.uri,
      mimeType: file.mimeType || "",
      state: file.state || "PROCESSING",
      sizeBytes: Number(file.sizeBytes) || 0
    }
  };
}

export async function uploadRemoteVideoToGemini({ videoUrl, mimeType = "video/mp4", displayName = "social_video.mp4", headers = {}, apiKey }) {
  if (!videoUrl || !apiKey) return { ok: false, error: "Thiếu đường dẫn video hoặc khóa AI." };

  const controller = new AbortController();
  const fetchTimer = setTimeout(() => controller.abort(), 25000);

  try {
    const videoRes = await fetch(videoUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
        Accept: "*/*",
        ...headers
      }
    });
    clearTimeout(fetchTimer);

    if (!videoRes.ok || !videoRes.body) {
      return { ok: false, error: `Không tải được luồng video (HTTP ${videoRes.status}).` };
    }

    const resMime = (videoRes.headers.get("content-type") || mimeType || "video/mp4").split(";")[0].trim().toLowerCase();
    if (!/^(video|audio)\//i.test(resMime) && resMime !== "application/octet-stream") {
      return { ok: false, error: `Nguồn trả về không phải video/audio (${resMime}).` };
    }
    const finalMime = resMime === "application/octet-stream" ? (mimeType || "video/mp4") : resMime;

    let contentLength = Number(videoRes.headers.get("content-length") || "0") || 0;
    let bodyToSend = videoRes.body;

    if (contentLength > MAX_AUTO_FETCH_VIDEO_BYTES) {
      try { await videoRes.body.cancel(); } catch {}
      return {
        ok: false,
        tooLarge: true,
        error: `Video quá nặng (${(contentLength / (1024 * 1024)).toFixed(1)} MB, giới hạn tự tải 60 MB).`
      };
    }

    // If upstream omitted Content-Length, buffer carefully up to MAX_AUTO_FETCH_VIDEO_BYTES
    if (contentLength <= 0) {
      const reader = videoRes.body.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_AUTO_FETCH_VIDEO_BYTES) {
          try { await reader.cancel(); } catch {}
          return {
            ok: false,
            tooLarge: true,
            error: "Video vượt quá giới hạn tự tải 60 MB."
          };
        }
        chunks.push(value);
      }
      if (total <= 0) {
        return { ok: false, error: "Luồng video rỗng." };
      }
      const merged = new Uint8Array(total);
      let pos = 0;
      for (const c of chunks) {
        merged.set(c, pos);
        pos += c.byteLength;
      }
      contentLength = total;
      bodyToSend = merged;
    }

    const uploadUrl = await initGeminiResumableUpload({
      fileName: displayName,
      mimeType: finalMime,
      fileSize: contentLength,
      apiKey
    });

    const uploaded = await uploadChunkToGemini({
      uploadUrl,
      bodyStream: bodyToSend,
      contentLength,
      offset: 0,
      isFinal: true
    });

    return {
      ok: true,
      file: {
        ...uploaded.file,
        mimeType: uploaded.file.mimeType || finalMime,
        sizeBytes: uploaded.file.sizeBytes || contentLength
      }
    };
  } catch (err) {
    clearTimeout(fetchTimer);
    return { ok: false, error: err?.message || "Lỗi tải luồng video sang AI." };
  }
}

export async function waitForGeminiFileActive(fileName, apiKey, maxWaitMs = 45000) {
  if (!fileName || !apiKey) return { ok: false, error: "Thiếu thông tin tệp AI." };
  const normalizedName = fileName.startsWith("files/") ? fileName : `files/${fileName}`;
  const statusUrl = `${GEMINI_API_BASE}/v1beta/${normalizedName}?key=${encodeURIComponent(apiKey)}`;

  const deadline = Date.now() + maxWaitMs;
  let lastState = "PROCESSING";

  while (Date.now() < deadline) {
    try {
      const res = await fetch(statusUrl);
      if (res.ok) {
        const data = await res.json();
        const file = data?.file || data;
        lastState = file?.state || "ACTIVE";
        if (lastState === "ACTIVE") {
          return {
            ok: true,
            file: {
              name: file.name || normalizedName,
              uri: file.uri,
              mimeType: file.mimeType || "",
              state: "ACTIVE"
            }
          };
        }
        if (lastState === "FAILED") {
          return { ok: false, error: file?.error?.message || "AI không giải mã được định dạng video này." };
        }
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 1800));
  }

  return { ok: false, error: `Video đang xử lý quá lâu (trạng thái: ${lastState}). Bạn thử lại sau ít giây nhé.` };
}

export async function deleteGeminiFile(fileName, apiKey) {
  if (!fileName || !apiKey) return false;
  try {
    const normalizedName = fileName.startsWith("files/") ? fileName : `files/${fileName}`;
    const delUrl = `${GEMINI_API_BASE}/v1beta/${normalizedName}?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(delUrl, { method: "DELETE" });
    return res.ok;
  } catch {
    return false;
  }
}
