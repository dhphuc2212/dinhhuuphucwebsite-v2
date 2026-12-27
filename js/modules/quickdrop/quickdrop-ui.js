window.DhpQuickDropUI = (function () {
  let imageObserver = null;

  const esc = (s) =>
    window.DhpUtils?.escapeHtml
      ? window.DhpUtils.escapeHtml(s)
      : String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

  function formatBytes(bytes = 0) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatTime(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function getDateKey(iso) {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    } catch {
      return "";
    }
  }

  function formatDateDivider(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    const now = new Date();
    const todayKey = getDateKey(now.toISOString());
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yestKey = getDateKey(yest.toISOString());
    const key = getDateKey(iso);
    if (key === todayKey) return "Hôm nay";
    if (key === yestKey) return "Hôm qua";
    return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function getFileIcon(ext = "", mime = "") {
    const e = String(ext || "").toUpperCase();
    const m = String(mime || "").toLowerCase();
    if (m.startsWith("image/")) return "🖼️";
    if (m.startsWith("video/") || ["MP4", "MOV", "MKV", "WEBM", "AVI"].includes(e)) return "🎬";
    if (m.startsWith("audio/") || ["MP3", "WAV", "M4A", "OGG", "FLAC"].includes(e)) return "🎵";
    if (e === "PDF" || m.includes("pdf")) return "📕";
    if (["DOC", "DOCX", "RTF", "ODT"].includes(e) || m.includes("word")) return "📘";
    if (["XLS", "XLSX", "CSV", "ODS"].includes(e) || m.includes("sheet") || m.includes("excel")) return "📗";
    if (["PPT", "PPTX", "KEY"].includes(e) || m.includes("presentation")) return "📙";
    if (["ZIP", "RAR", "7Z", "TAR", "GZ"].includes(e) || m.includes("zip") || m.includes("compressed")) return "🗜️";
    if (["TXT", "MD", "JSON", "XML", "HTML", "CSS", "JS"].includes(e)) return "📝";
    return "📄";
  }

  function linkifyText(rawText = "") {
    const safe = esc(rawText);
    const urlRegex = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;
    return safe.replace(urlRegex, (match) => {
      let cleanUrl = match;
      let trailing = "";
      while (/[.,!?;:)\]]$/.test(cleanUrl)) {
        trailing = cleanUrl.slice(-1) + trailing;
        cleanUrl = cleanUrl.slice(0, -1);
      }
      const href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="qd-msg-link">${cleanUrl}</a>${trailing}`;
    });
  }

  function bindLazyImageLoader(feedEl, handlers) {
    if (imageObserver) {
      imageObserver.disconnect();
      imageObserver = null;
    }

    const targets = feedEl.querySelectorAll(".qd-image-wrap[data-drive-id]");
    if (!targets.length) return;

    const loadOne = async (wrap) => {
      if (wrap.dataset.loaded === "1" || wrap.dataset.loading === "1") return;
      const driveId = wrap.dataset.driveId;
      const fileName = wrap.dataset.fileName || "image";
      const fileSize = Number(wrap.dataset.fileSize || 0);
      wrap.dataset.loading = "1";

      const url = await window.DhpQuickDropDrive?.fetchImagePreviewUrl?.(driveId);
      wrap.dataset.loading = "0";

      if (url && document.body.contains(wrap)) {
        wrap.dataset.loaded = "1";
        wrap.innerHTML = `<img src="${url}" alt="${esc(fileName)}" class="qd-image-preview" />`;
        wrap.querySelector(".qd-image-preview")?.addEventListener("click", () => {
          openImageLightbox({
            src: url,
            name: fileName,
            size: fileSize,
            driveFileId: driveId,
            onDownload: handlers?.onDownload
          });
        });
      } else if (document.body.contains(wrap)) {
        wrap.innerHTML = `<div class="qd-image-placeholder"><span>🖼️ Không tải được ảnh xem trước</span><span>Bạn vẫn có thể bấm "Tải ảnh gốc" bên dưới.</span></div>`;
      }
    };

    if ("IntersectionObserver" in window) {
      imageObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              imageObserver?.unobserve(entry.target);
              loadOne(entry.target);
            }
          });
        },
        { root: feedEl, rootMargin: "220px 0px" }
      );
      targets.forEach((el) => {
        const cached = window.DhpQuickDropDrive?.getCachedPreviewUrl?.(el.dataset.driveId);
        if (cached) {
          loadOne(el);
        } else {
          imageObserver.observe(el);
        }
      });
    } else {
      targets.forEach((el) => loadOne(el));
    }
  }

  function openImageLightbox({ src, name, size, driveFileId, onDownload }) {
    document.getElementById("qdImageLightbox")?.remove();
    const modal = document.createElement("div");
    modal.id = "qdImageLightbox";
    modal.className = "qd-lightbox-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.innerHTML = `
      <div class="qd-lightbox-card">
        <div class="qd-lightbox-head">
          <div class="qd-lightbox-title">${esc(name || "Ảnh gốc")}</div>
          <button type="button" id="qdLightboxClose" class="btn btn-outline btn-sm">✕ Đóng</button>
        </div>
        <img src="${src}" alt="${esc(name || "Ảnh gốc")}" class="qd-lightbox-img" />
        <div class="qd-lightbox-foot">
          <span class="qd-file-sub">Dung lượng gốc: <strong>${esc(formatBytes(size))}</strong></span>
          <button type="button" id="qdLightboxDownload" class="btn btn-primary btn-sm">⬇️ Tải ảnh gốc</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.querySelector("#qdLightboxClose")?.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    modal.querySelector("#qdLightboxDownload")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      if (onDownload) await onDownload(driveFileId, name, btn);
    });
  }

  function renderMessages({ items = [], searchQuery = "", isAuthenticated = false, scrollToBottom = false, handlers = {} }) {
    const feed = document.getElementById("qdMessagesFeed");
    if (!feed) return;

    if (!isAuthenticated) {
      feed.innerHTML = `
        <div class="qd-empty-state">
          <span class="qd-empty-icon">⚡</span>
          <h3>Chưa đăng nhập tài khoản Google</h3>
          <p>Đăng nhập Google để đồng bộ tin nhắn, liên kết, ảnh gốc và tài liệu trực tiếp giữa máy tính và điện thoại của riêng bạn.</p>
          <button type="button" id="qdLoginEmptyBtn" class="btn btn-primary btn-sm">Đăng nhập Google →</button>
        </div>`;
      feed.querySelector("#qdLoginEmptyBtn")?.addEventListener("click", () => {
        window.CalendarApi?.loginForQuickDrop?.(true);
      });
      return;
    }

    const q = String(searchQuery || "").trim().toLowerCase();
    const filtered = q
      ? items.filter((it) => {
          const haystack = `${it.text || ""} ${it.file?.name || ""} ${it.file?.ext || ""}`.toLowerCase();
          return haystack.includes(q);
        })
      : items;

    if (!filtered.length) {
      feed.innerHTML = q
        ? `
          <div class="qd-empty-state">
            <span class="qd-empty-icon">🔍</span>
            <h3>Không tìm thấy kết quả</h3>
            <p>Không có tin nhắn hoặc tệp nào khớp với từ khóa "<strong>${esc(searchQuery)}</strong>".</p>
          </div>`
        : `
          <div class="qd-empty-state">
            <span class="qd-empty-icon">⚡</span>
            <h3>QuickDrop sẵn sàng!</h3>
            <p>Gửi bất kỳ đoạn chữ, đường link, ảnh gốc hoặc tài liệu nào để mở ngay trên thiết bị khác.</p>
            <div class="qd-empty-tips">
              <span class="qd-tip-chip">Enter để gửi nhanh</span>
              <span class="qd-tip-chip">Ctrl+V dán ảnh chụp</span>
              <span class="qd-tip-chip">Kéo-thả nhiều tệp</span>
            </div>
          </div>`;
      return;
    }

    let html = "";
    let lastDateKey = "";

    for (const item of filtered) {
      const dKey = getDateKey(item.createdAt);
      if (dKey && dKey !== lastDateKey) {
        lastDateKey = dKey;
        html += `<div class="qd-date-divider"><span>${esc(formatDateDivider(item.createdAt))}</span></div>`;
      }

      const timeStr = formatTime(item.createdAt);
      let bodyHtml = "";
      let copyActionHtml = "";

      if (item.kind === "image" && item.file?.driveFileId) {
        const f = item.file;
        bodyHtml = `
          <div class="qd-image-wrap" data-drive-id="${esc(f.driveFileId)}" data-file-name="${esc(f.name)}" data-file-size="${Number(f.size) || 0}">
            <div class="qd-image-placeholder">⏳ Đang tải ảnh xem trước...</div>
          </div>
          <div class="qd-image-meta-row">
            <div class="qd-file-name-wrap">
              <div class="qd-file-name" title="${esc(f.name)}">${esc(f.name)}</div>
              <div class="qd-file-sub">
                <span class="qd-ext-badge">${esc(f.ext || "IMG")}</span>
                <span>Ảnh gốc • ${esc(formatBytes(f.size))}</span>
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-sm qd-download-btn" data-qd-download="${esc(f.driveFileId)}" data-qd-filename="${esc(f.name)}">
              ⬇️ Tải ảnh gốc
            </button>
          </div>
          ${item.text ? `<div class="qd-msg-text">${linkifyText(item.text)}</div>` : ""}
        `;
      } else if (item.kind === "file" && item.file?.driveFileId) {
        const f = item.file;
        const icon = getFileIcon(f.ext, f.mimeType);
        bodyHtml = `
          <div class="qd-file-card">
            <div class="qd-file-icon-box" aria-hidden="true">${icon}</div>
            <div class="qd-file-name-wrap">
              <div class="qd-file-name" title="${esc(f.name)}">${esc(f.name)}</div>
              <div class="qd-file-sub">
                <span class="qd-ext-badge">${esc(f.ext || "FILE")}</span>
                <span>${esc(formatBytes(f.size))}</span>
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-sm qd-download-btn" data-qd-download="${esc(f.driveFileId)}" data-qd-filename="${esc(f.name)}">
              ⬇️ Tải về
            </button>
          </div>
          ${item.text ? `<div class="qd-msg-text">${linkifyText(item.text)}</div>` : ""}
        `;
      } else {
        bodyHtml = `<div class="qd-msg-text">${linkifyText(item.text || "")}</div>`;
        copyActionHtml = `<button type="button" class="qd-act-btn" data-qd-copy="${esc(item.id)}" title="Sao chép nội dung">📋 Sao chép</button>`;
      }

      if (item.text && item.kind !== "text") {
        copyActionHtml = `<button type="button" class="qd-act-btn" data-qd-copy="${esc(item.id)}" title="Sao chép ghi chú">📋 Sao chép</button>`;
      }

      html += `
        <div class="qd-msg-row" data-qd-id="${esc(item.id)}">
          <div class="qd-msg-bubble">
            ${bodyHtml}
            <div class="qd-msg-footer">
              <span class="qd-msg-time">${esc(timeStr)}</span>
              <div class="qd-msg-actions">
                ${copyActionHtml}
                <button type="button" class="qd-act-btn is-danger" data-qd-delete="${esc(item.id)}" title="Xóa tin nhắn này">🗑️ Xóa</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    feed.innerHTML = html;

    feed.querySelectorAll("[data-qd-copy]").forEach((btn) => {
      btn.addEventListener("click", () => handlers?.onCopy?.(btn.dataset.qdCopy, btn));
    });

    feed.querySelectorAll("[data-qd-download]").forEach((btn) => {
      btn.addEventListener("click", () =>
        handlers?.onDownload?.(btn.dataset.qdDownload, btn.dataset.qdFilename, btn)
      );
    });

    feed.querySelectorAll("[data-qd-delete]").forEach((btn) => {
      btn.addEventListener("click", () => handlers?.onDelete?.(btn.dataset.qdDelete, btn));
    });

    bindLazyImageLoader(feed, handlers);

    if (scrollToBottom) {
      requestAnimationFrame(() => {
        feed.scrollTop = feed.scrollHeight;
      });
    }
  }

  function renderUploadQueue(queue = []) {
    const box = document.getElementById("qdUploadQueue");
    if (!box) return;
    if (!queue.length) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    box.classList.remove("hidden");
    box.innerHTML = queue
      .map((u) => {
        const isErr = u.status === "error";
        const pctLabel = isErr
          ? `Lỗi: ${esc(u.error || "Tải lên thất bại")}`
          : u.status === "saving"
          ? "Đang lưu..."
          : `${Math.max(0, Math.min(100, u.progress || 0))}%`;
        return `
          <div class="qd-upload-item ${isErr ? "is-error" : ""}">
            <div class="qd-upload-head">
              <span class="qd-upload-name" title="${esc(u.name)}">⬆️ ${esc(u.name)} (${esc(formatBytes(u.size))})</span>
              <span class="qd-upload-pct">${pctLabel}</span>
            </div>
            <div class="qd-progress-track">
              <div class="qd-progress-fill" style="width:${isErr ? 100 : Math.max(3, Math.min(100, u.progress || 0))}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  return {
    formatBytes,
    renderMessages,
    renderUploadQueue
  };
})();
