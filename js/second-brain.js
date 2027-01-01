window.SecondBrainManager = (function () {
  const MAX_MEDIA_BYTES = 200 * 1024 * 1024; // 200MB via chunked resumable upload
  const INLINE_MEDIA_LIMIT_BYTES = 4 * 1024 * 1024; // ≤4MB images/PDFs go inline; videos/audio & larger files stream in 4MB chunks

  let itemsCache = [];
  let sbHistory = [];
  let isAuthenticated = false;
  let isSending = false;
  let isIngesting = false;
  let activeCategory = "all";
  let pendingMedia = null; // { file, mimeType, fileName, size, useChunked }
  let pendingCaptured = null; // { sourceUrl, title, category, capturedText }
  let authListenerBound = false;

  const esc = (s) =>
    window.DhpUtils?.escapeHtml
      ? window.DhpUtils.escapeHtml(s)
      : String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

  function setFeedback(msg, type = "info") {
    if (msg) {
      if (window.DhpUtils?.showToast) {
        window.DhpUtils.showToast(msg);
      } else if (typeof window.showToast === "function") {
        window.showToast(msg);
      }
    }

    const form = document.getElementById("sbQuickIngestForm");
    if (!form) return;

    let fb = document.getElementById("sbIngestFeedback");
    if (!fb) {
      fb = document.createElement("div");
      fb.id = "sbIngestFeedback";
      fb.className = "sb-feedback-box";
      form.appendChild(fb);
    }

    if (!msg) {
      fb.classList.add("hidden");
      fb.textContent = "";
      return;
    }

    fb.classList.remove("hidden", "is-error", "is-success", "is-info");
    fb.classList.add(type === "error" ? "is-error" : type === "success" ? "is-success" : "is-info");
    fb.textContent = msg;
  }

  function setUploadProgress(visible, pct = 0, label = "") {
    const wrap = document.getElementById("sbUploadProgressWrap");
    const bar = document.getElementById("sbUploadProgressBar");
    const pctEl = document.getElementById("sbUploadProgressPct");
    const lblEl = document.getElementById("sbUploadProgressLabel");
    if (!wrap) return;
    if (!visible) {
      wrap.classList.add("hidden");
      if (bar) bar.style.width = "0%";
      if (pctEl) pctEl.textContent = "0%";
      return;
    }
    const safePct = Math.max(0, Math.min(100, Math.round(pct)));
    wrap.classList.remove("hidden");
    if (bar) bar.style.width = `${safePct}%`;
    if (pctEl) pctEl.textContent = `${safePct}%`;
    if (lblEl && label) lblEl.textContent = label;
  }

  function setAccountStatusText(text) {
    const statusEl = document.getElementById("sbAccountStatus");
    if (statusEl) statusEl.textContent = text;
  }

  function isSafeHttpUrl(raw = "") {
    return /^https?:\/\//i.test(String(raw || "").trim());
  }

  function formatBytes(bytes = 0) {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function detectFileMime(file) {
    const t = String(file?.type || "").toLowerCase().trim();
    if (t) return t;
    const name = String(file?.name || "").toLowerCase();
    if (/\.(mp4|m4v)$/.test(name)) return "video/mp4";
    if (/\.webm$/.test(name)) return "video/webm";
    if (/\.mov$/.test(name)) return "video/quicktime";
    if (/\.3gp$/.test(name)) return "video/3gpp";
    if (/\.m4a$/.test(name)) return "audio/mp4";
    if (/\.mp3$/.test(name)) return "audio/mpeg";
    if (/\.wav$/.test(name)) return "audio/wav";
    if (/\.ogg$/.test(name)) return "audio/ogg";
    if (/\.aac$/.test(name)) return "audio/aac";
    if (/\.pdf$/.test(name)) return "application/pdf";
    if (/\.png$/.test(name)) return "image/png";
    if (/\.(jpe?g)$/.test(name)) return "image/jpeg";
    if (/\.webp$/.test(name)) return "image/webp";
    return "";
  }

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        resolve(dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl);
      };
      reader.onerror = () => reject(new Error("Không đọc được tệp đính kèm."));
      reader.readAsDataURL(file);
    });
  }

  function renderMediaChip() {
    const chip = document.getElementById("sbMediaPreviewChip");
    if (!chip) return;
    if (!pendingMedia) {
      chip.classList.add("hidden");
      chip.innerHTML = "";
      return;
    }
    const icon = pendingMedia.mimeType.startsWith("image/")
      ? "🖼️"
      : pendingMedia.mimeType.startsWith("audio/")
      ? "🎙️"
      : pendingMedia.mimeType.startsWith("video/")
      ? "🎬"
      : "📄";
    chip.classList.remove("hidden");
    chip.innerHTML = `
      <span>${icon} <strong>${esc(pendingMedia.fileName)}</strong> (${formatBytes(pendingMedia.size)})</span>
      <button type="button" id="sbClearMediaBtn" aria-label="Gỡ tệp đính kèm">✕</button>
    `;
    chip.querySelector("#sbClearMediaBtn")?.addEventListener("click", () => {
      pendingMedia = null;
      const inp = document.getElementById("sbMediaFileInput");
      if (inp) inp.value = "";
      renderMediaChip();
    });
  }

  function attachMediaFile(file) {
    if (!file) return;
    const mimeType = detectFileMime(file);
    const allowed = /^(image\/(png|jpeg|webp)|audio\/|video\/(mp4|webm|quicktime|3gpp)|application\/pdf)$/i;
    if (!allowed.test(mimeType)) {
      setFeedback(`Định dạng tệp chưa hỗ trợ (${mimeType || file.name}). Hãy chọn Ảnh, Audio, Video (MP4/MOV/WebM) hoặc PDF.`, "error");
      return;
    }
    if (file.size > MAX_MEDIA_BYTES) {
      setFeedback(`Tệp quá lớn (${formatBytes(file.size)}). Vui lòng chọn tệp ≤ 200MB.`, "error");
      return;
    }

    const useChunked = /^(video|audio)\//i.test(mimeType) || file.size > INLINE_MEDIA_LIMIT_BYTES;
    pendingMedia = {
      file,
      mimeType,
      fileName: file.name || `capture_${Date.now()}.${(mimeType.split("/")[1] || "bin").replace("jpeg", "jpg")}`,
      size: file.size,
      useChunked
    };
    renderMediaChip();
    setFeedback(`Đã đính kèm ${pendingMedia.fileName} (${formatBytes(pendingMedia.size)}) — bấm "Phân tích & Lưu" để AI xử lý.`, "info");
  }

  async function fetchBrainList() {
    setAccountStatusText("Đang kiểm tra tài khoản...");
    try {
      const data = await window.SecondBrainApi.listItems();
      isAuthenticated = Boolean(data && data.authenticated);
      itemsCache = Array.isArray(data && data.items) ? data.items : [];

      if (isAuthenticated) {
        setAccountStatusText(`☁️ Đã đồng bộ: ${data.email || "Google"}`);
      } else {
        setAccountStatusText("Chưa đăng nhập Google");
      }

      const countEl = document.getElementById("sbTotalCount");
      if (countEl) countEl.textContent = String(itemsCache.length);
      return data || { authenticated: false, items: [] };
    } catch {
      isAuthenticated = false;
      itemsCache = [];
      setAccountStatusText("Chưa đăng nhập Google");
      const countEl = document.getElementById("sbTotalCount");
      if (countEl) countEl.textContent = "0";
      return { authenticated: false, items: [] };
    }
  }

  function renderList(keyword = "") {
    const box = document.getElementById("dhpBrainListContainer");
    if (!box) return;

    if (!isAuthenticated) {
      box.innerHTML = `<div class="calendar-empty-state">Hãy nhấn <strong>Đăng nhập Google</strong> ở góc trên để lưu và đồng bộ Bộ Não Thứ 2 của riêng bạn.</div>`;
      return;
    }

    const kw = keyword.toLowerCase().trim();
    const filtered = itemsCache.filter((it) => {
      const cat = String(it.category || "idea").toLowerCase();
      if (activeCategory !== "all" && cat !== activeCategory) return false;
      if (!kw) return true;
      return `${it.title || ""} ${it.preview || ""} ${cat} ${(it.tags || []).join(" ")}`
        .toLowerCase()
        .includes(kw);
    });

    if (filtered.length === 0) {
      box.innerHTML = `<div class="calendar-empty-state">${
        itemsCache.length === 0
          ? "Kho tri thức đang trống. Hãy nhập ý tưởng, dán link YouTube/TikTok/Web hoặc dùng nút Lưu nhanh Facebook/TikTok để lưu!"
          : "Không có mục nào khớp với bộ lọc hiện tại."
      }</div>`;
      return;
    }

    const getBadge = window.SecondBrainDetailModal?.getCategoryBadge || ((c) => c);

    box.innerHTML = filtered
      .map((it) => {
        const dateStr = it.createdAt ? new Date(it.createdAt).toLocaleDateString("vi-VN") : "";
        const tagsHtml = (it.tags || [])
          .map((t) => `<span class="dhp-brain-tag">#${esc(t)}</span>`)
          .join("");
        const linkHtml = isSafeHttpUrl(it.sourceUrl)
          ? `<a href="${esc(it.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="sb-item-source-link">🔗 Nguồn gốc</a>`
          : "";

        return `
          <div class="dhp-brain-item">
            <div style="flex:1;min-width:0;">
              <div class="sb-item-top-meta">
                <span class="sb-cat-badge">${esc(getBadge(it.category || "idea"))}</span>
                <span class="sb-item-date">${dateStr}</span>
              </div>
              <div class="dhp-brain-item-title sb-open-detail-trigger" data-brain-open="${esc(it.id)}" role="button" tabindex="0">${esc(
                it.title || "Ghi nhớ"
              )}</div>
              <div class="dhp-brain-item-preview">${esc(it.preview || "")}</div>
              <div class="sb-item-links-row">
                ${linkHtml}
              </div>
              ${tagsHtml ? `<div class="dhp-brain-tags">${tagsHtml}</div>` : ""}
            </div>
            <div class="sb-item-btns">
              <button type="button" class="btn btn-outline btn-sm dhp-brain-view-btn" data-brain-open="${esc(it.id)}">Xem / Sửa</button>
              <button type="button" class="btn btn-outline btn-sm dhp-brain-del-btn" data-brain-id="${esc(it.id)}">Xóa</button>
            </div>
          </div>
        `;
      })
      .join("");

    const refreshCurrent = async () => {
      await fetchBrainList();
      renderList(document.getElementById("dhpBrainSearchInput")?.value || "");
    };

    box.querySelectorAll("[data-brain-open]").forEach((el) => {
      el.addEventListener("click", () => {
        window.SecondBrainDetailModal?.open?.(el.dataset.brainOpen, {
          esc,
          notify: setFeedback,
          onUpdated: refreshCurrent,
          onDeleted: refreshCurrent
        });
      });
    });

    box.querySelectorAll(".dhp-brain-del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Xóa kiến thức này khỏi Bộ não thứ 2?")) return;
        try {
          const data = await window.SecondBrainApi.deleteItem(btn.dataset.brainId);
          if (data && data.ok) {
            setFeedback("Đã xóa khỏi Bộ não thứ 2.", "success");
            await refreshCurrent();
          }
        } catch {
          setFeedback("Lỗi kết nối khi xóa mục.", "error");
        }
      });
    });
  }

  function appendChatBubble(role, text) {
    const box = document.getElementById("sbChatMessages");
    if (!box) return;
    const isUser = role === "user";
    const row = document.createElement("div");
    row.className = isUser ? "chat-row user" : "chat-row bot";
    const senderText = isUser ? "Bạn" : "Second Brain AI";
    row.innerHTML = `
      <span class="chat-sender">${esc(senderText)}</span>
      <div class="chat-bubble ${isUser ? "user" : "bot"}">${esc(text)}</div>
    `;
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
  }

  async function handleQuickIngestSubmit(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isIngesting) return;

    const input = document.getElementById("sbQuickIngestInput");
    const btn = document.getElementById("sbQuickIngestBtn");
    const rawText = input ? input.value.trim() : "";

    if (!rawText && !pendingMedia && !pendingCaptured) {
      setFeedback("Vui lòng gõ ý tưởng, dán link hoặc đính kèm ảnh/audio/video.", "error");
      input?.focus();
      return;
    }

    isIngesting = true;
    const oldBtnText = btn ? btn.textContent : "⚡ Phân tích & Lưu";
    const urlMatch = rawText.match(/https?:\/\/[^\s)]+/i);
    const detectedUrl = pendingCaptured?.sourceUrl || (urlMatch ? urlMatch[0] : "");
    const isSocialVideoUrl = /(facebook\.com|fb\.watch|tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com|youtube\.com|youtu\.be)/i.test(
      detectedUrl
    );

    if (btn) {
      btn.disabled = true;
      btn.textContent = pendingMedia?.useChunked ? "Đang tải tệp..." : "Đang phân tích & lưu...";
    }
    setFeedback(
      pendingMedia
        ? pendingMedia.useChunked
          ? `Đang tải ${pendingMedia.fileName} (${formatBytes(pendingMedia.size)}) lên hệ thống...`
          : "AI đang đọc/nghe tệp đính kèm và lưu vào bộ nhớ..."
        : isSocialVideoUrl
        ? "Đang tự tải video & cho AI xem/nghe phân tích (có thể mất 10–25 giây)..."
        : "AI đang phân tích nội dung và lưu lại...",
      "info"
    );

    try {
      let inlineMedia = null;
      let geminiFile = null;

      if (pendingMedia) {
        if (pendingMedia.useChunked) {
          setUploadProgress(true, 1, `Đang tải ${pendingMedia.fileName}...`);
          const upRes = await window.SecondBrainApi.uploadLargeMedia(pendingMedia.file, (pct) => {
            setUploadProgress(true, pct, `Đang tải ${pendingMedia.fileName}...`);
            if (btn) btn.textContent = `Đang tải ${pct}%...`;
          });

          if (!upRes || !upRes.ok) {
            if (upRes?.authenticated === false) {
              isAuthenticated = false;
              setAccountStatusText("Chưa đăng nhập Google");
              renderList("");
            }
            setFeedback(upRes?.error || "Không thể tải tệp lên lúc này.", "error");
            return;
          }

          geminiFile = upRes.file;
          setUploadProgress(true, 100, "Tải xong — AI đang xem/nghe và tóm tắt...");
          if (btn) btn.textContent = "AI đang phân tích...";
          setFeedback("Đã tải tệp xong — AI đang xem/nghe và tóm tắt nội dung...", "info");
        } else {
          const base64 = await readFileAsBase64(pendingMedia.file);
          inlineMedia = {
            base64,
            mimeType: pendingMedia.mimeType,
            fileName: pendingMedia.fileName
          };
        }
      }

      const payload = {
        title: pendingCaptured?.title || "",
        sourceUrl: detectedUrl,
        category: pendingCaptured?.category || "",
        capturedText: pendingCaptured?.capturedText || "",
        sourceType: pendingMedia ? "ai_media" : pendingCaptured ? "bookmarklet" : undefined,
        summary: rawText,
        tags: [],
        media: inlineMedia,
        geminiFile
      };

      const data = await window.SecondBrainApi.ingestItem(payload);

      if (data && data.ok && data.item) {
        if (input) input.value = "";
        pendingMedia = null;
        pendingCaptured = null;
        window.SecondBrainBookmarklet?.clearPendingCapture?.();
        const fileInp = document.getElementById("sbMediaFileInput");
        if (fileInp) fileInp.value = "";
        renderMediaChip();
        document.getElementById("sbCaptureNotice")?.classList.add("hidden");

        await fetchBrainList();
        renderList(document.getElementById("dhpBrainSearchInput")?.value || "");

        const successMsg = data.videoAnalyzed
          ? `🎬 AI đã xem/nghe trọn video & lưu: ${data.item.title}`
          : data.videoNote
          ? `🧠 Đã lưu: ${data.item.title} (${data.videoNote})`
          : `🧠 Đã phân tích & lưu: ${data.item.title}`;
        setFeedback(successMsg, "success");
        return;
      }

      if (data && data.authenticated === false) {
        isAuthenticated = false;
        setAccountStatusText("Chưa đăng nhập Google");
        renderList("");
        setFeedback(data.error || "Vui lòng đăng nhập Google ở góc trên để lưu thông tin.", "error");
        return;
      }

      setFeedback((data && data.error) || "Không thể lưu thông tin lúc này.", "error");
    } catch (err) {
      console.error("Quick ingest error:", err);
      setFeedback("Lỗi kết nối khi nạp thông tin. Vui lòng thử lại.", "error");
    } finally {
      isIngesting = false;
      setUploadProgress(false);
      if (btn) {
        btn.disabled = false;
        btn.textContent = oldBtnText || "⚡ Phân tích & Lưu";
      }
    }
  }

  async function handleBrainChatSubmit(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSending) return;

    const input = document.getElementById("sbChatInput");
    const sendBtn = document.getElementById("sbChatSendBtn");
    const message = input?.value.trim() || "";
    if (!message) return;

    isSending = true;
    input.value = "";
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = "Đang tìm...";
    }

    appendChatBubble("user", message);
    const recent = sbHistory.slice(-8);
    sbHistory.push({ role: "user", text: message });

    try {
      const data = await window.SecondBrainApi.askBrain(message, recent);
      const reply =
        (data && data.reply) ||
        (data && data.error) ||
        "Thông tin này hiện chưa có trong kho Bộ Não Thứ 2 của bạn.";
      sbHistory.push({ role: "bot", text: reply });
      appendChatBubble("bot", reply);
    } catch {
      appendChatBubble("bot", "Lỗi kết nối khi tra cứu Bộ Não Thứ 2. Bạn thử lại nhé!");
    } finally {
      isSending = false;
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = "Hỏi AI →";
      }
      input.focus();
    }
  }

  async function processPendingBookmarkletCapture() {
    const cap = window.SecondBrainBookmarklet?.peekPendingCapture?.();
    if (!cap) return;
    pendingCaptured = cap;

    const notice = document.getElementById("sbCaptureNotice");
    const input = document.getElementById("sbQuickIngestInput");
    const badge = window.SecondBrainDetailModal?.getCategoryBadge?.(cap.category) || cap.category;

    if (notice) {
      notice.classList.remove("hidden");
      notice.innerHTML = `🔖 Đã thu thập từ <strong>${esc(badge)}</strong>: ${esc(cap.title || cap.sourceUrl)} ${
        cap.capturedText ? `(${cap.capturedText.length} ký tự)` : ""
      }`;
    }

    if (input) {
      input.value = [cap.sourceUrl, cap.capturedText].filter(Boolean).join("\n\n");
    }

    if (isAuthenticated) {
      await handleQuickIngestSubmit();
    } else {
      setFeedback("Đã nhận nội dung từ nút Lưu nhanh! Hãy Đăng nhập Google ở góc trên, sau đó bấm Phân tích & Lưu.", "info");
    }
  }

  function bindControls() {
    document.querySelectorAll("[data-ingest-mode]").forEach((btn) => {
      btn.onclick = () => {
        const mode = btn.dataset.ingestMode;
        document
          .querySelectorAll("[data-ingest-mode]")
          .forEach((b) => b.classList.toggle("active", b === btn));
        document.getElementById("sbQuickIngestForm")?.classList.toggle("hidden", mode !== "quick");
        document.getElementById("sbManualIngestBox")?.classList.toggle("hidden", mode !== "manual");
        document.getElementById("sbBookmarkletBox")?.classList.toggle("hidden", mode !== "bookmarklet");
      };
    });

    const quickForm = document.getElementById("sbQuickIngestForm");
    if (quickForm) quickForm.onsubmit = handleQuickIngestSubmit;

    const quickInput = document.getElementById("sbQuickIngestInput");
    if (quickInput) {
      quickInput.onkeydown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          handleQuickIngestSubmit(e);
        }
      };
      quickInput.onpaste = (e) => {
        const files = e.clipboardData?.files;
        if (files && files.length > 0) {
          const mediaFile = Array.from(files).find((f) => /^(image|audio|video)\//i.test(f.type));
          if (mediaFile) {
            e.preventDefault();
            attachMediaFile(mediaFile);
          }
        }
      };
    }

    const mediaInput = document.getElementById("sbMediaFileInput");
    if (mediaInput) {
      mediaInput.onchange = (e) => {
        const f = e.target.files?.[0];
        if (f) attachMediaFile(f);
      };
    }

    document.querySelectorAll("[data-brain-cat]").forEach((btn) => {
      btn.onclick = () => {
        activeCategory = btn.dataset.brainCat || "all";
        document.querySelectorAll("[data-brain-cat]").forEach((b) => b.classList.toggle("active", b === btn));
        renderList(document.getElementById("dhpBrainSearchInput")?.value || "");
      };
    });

    const searchInput = document.getElementById("dhpBrainSearchInput");
    if (searchInput) {
      searchInput.oninput = (e) => renderList(e.target.value);
    }

    const manualBtn = document.getElementById("dhpBrainSaveManualBtn");
    if (manualBtn) {
      manualBtn.onclick = async () => {
        const title = document.getElementById("dhpBrainNewTitle")?.value.trim() || "";
        const category = document.getElementById("dhpBrainNewCategory")?.value || "idea";
        const sourceUrl = document.getElementById("dhpBrainNewUrl")?.value.trim() || "";
        const summary = document.getElementById("dhpBrainNewContent")?.value.trim() || "";
        const tags = (document.getElementById("dhpBrainNewTags")?.value || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);

        if (!summary && !sourceUrl) {
          setFeedback("Vui lòng nhập nội dung hoặc đường dẫn cần lưu.", "error");
          return;
        }

        manualBtn.disabled = true;
        manualBtn.textContent = "Đang lưu...";

        try {
          const data = await window.SecondBrainApi.saveManual({ title, category, sourceUrl, summary, tags });
          if (data && data.ok) {
            ["dhpBrainNewTitle", "dhpBrainNewUrl", "dhpBrainNewContent", "dhpBrainNewTags"].forEach((id) => {
              const el = document.getElementById(id);
              if (el) el.value = "";
            });
            setFeedback("✅ Đã lưu ghi nhớ!", "success");
            await fetchBrainList();
            renderList("");
          } else {
            setFeedback((data && data.error) || "Không thể lưu (hãy kiểm tra đăng nhập Google).", "error");
          }
        } catch {
          setFeedback("Lỗi kết nối khi lưu vào Bộ não thứ 2.", "error");
        } finally {
          manualBtn.disabled = false;
          manualBtn.textContent = "💾 Lưu";
        }
      };
    }

    const chatForm = document.getElementById("sbChatForm");
    if (chatForm) chatForm.onsubmit = handleBrainChatSubmit;

    const clearBtn = document.getElementById("sbClearChatBtn");
    if (clearBtn) {
      clearBtn.onclick = () => {
        sbHistory = [];
        const box = document.getElementById("sbChatMessages");
        if (box) {
          box.innerHTML = `<div class="chat-row bot"><span class="chat-sender">Second Brain AI</span><div class="chat-bubble bot">Đã làm mới phiên hỏi-đáp. Bạn muốn tra cứu thông tin nào trong kho đã lưu?</div></div>`;
        }
      };
    }

    window.SecondBrainBookmarklet?.bindBookmarkletUI?.(setFeedback);
  }

  function bindAuthSync() {
    if (authListenerBound) return;
    authListenerBound = true;
    window.addEventListener("dhp:auth-updated", async () => {
      if (!document.getElementById("sbAccountStatus")) return;
      await fetchBrainList();
      renderList(document.getElementById("dhpBrainSearchInput")?.value || "");
    });
  }

  async function initTab() {
    activeCategory = "all";
    bindAuthSync();
    bindControls();
    renderMediaChip();
    await fetchBrainList();
    renderList("");
    await processPendingBookmarkletCapture();
  }

  return { initTab, fetchBrainList };
})();
