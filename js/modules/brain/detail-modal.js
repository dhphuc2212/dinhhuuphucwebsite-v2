window.SecondBrainDetailModal = (function () {
  const CATEGORY_META = {
    idea: { icon: "💡", label: "Ý tưởng" },
    youtube: { icon: "▶️", label: "YouTube" },
    facebook: { icon: "📘", label: "Facebook" },
    tiktok: { icon: "🎵", label: "TikTok" },
    article: { icon: "🌐", label: "Bài viết" },
    media: { icon: "📎", label: "Media / File" },
    note: { icon: "📝", label: "Ghi chú" }
  };

  function getCategoryBadge(cat = "idea") {
    const meta = CATEGORY_META[String(cat || "").toLowerCase()] || CATEGORY_META.idea;
    return `${meta.icon} ${meta.label}`;
  }

  async function open(itemId, { esc, onUpdated, onDeleted, notify }) {
    document.getElementById("dhpBrainDetailModal")?.remove();

    const modal = document.createElement("div");
    modal.id = "dhpBrainDetailModal";
    modal.className = "modal-backdrop";
    modal.innerHTML = `
      <div class="modal-card sb-detail-modal" role="dialog" aria-modal="true">
        <div class="sb-detail-head">
          <span class="modal-badge">SECOND BRAIN</span>
          <button type="button" id="sbDetailCloseTop" class="btn btn-outline btn-sm">✕</button>
        </div>
        <div id="sbDetailBody" class="sb-detail-body">
          <p style="color:var(--text-secondary);">Đang tải chi tiết ghi nhớ...</p>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => modal.remove();
    modal.querySelector("#sbDetailCloseTop")?.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });

    let fullItem = null;
    try {
      const res = await window.SecondBrainApi.getItem(itemId);
      if (res?.ok && res.item) {
        fullItem = res.item;
      }
    } catch {}

    const bodyEl = modal.querySelector("#sbDetailBody");
    if (!fullItem || !bodyEl) {
      if (bodyEl) bodyEl.innerHTML = `<p style="color:#e11d48;">Không tải được nội dung chi tiết.</p>`;
      return;
    }

    function renderReadView() {
      const dateStr = fullItem.updatedAt || fullItem.createdAt
        ? new Date(fullItem.updatedAt || fullItem.createdAt).toLocaleString("vi-VN")
        : "";
      const tagsHtml = (fullItem.tags || [])
        .map((t) => `<span class="dhp-brain-tag">#${esc(t)}</span>`)
        .join("");
      const safeLink = /^https?:\/\//i.test(fullItem.sourceUrl || "");

      bodyEl.innerHTML = `
        <div class="sb-detail-meta-row">
          <span class="sb-cat-badge">${esc(getCategoryBadge(fullItem.category))}</span>
          ${fullItem.aiProvider ? `<span class="dhp-brain-tag">AI: ${esc(fullItem.aiProvider)}</span>` : ""}
          ${dateStr ? `<span class="sb-detail-date">${esc(dateStr)}</span>` : ""}
        </div>
        <h3 class="sb-detail-title">${esc(fullItem.title || "Ghi nhớ")}</h3>
        ${safeLink ? `<a href="${esc(fullItem.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="sb-detail-link">🔗 ${esc(fullItem.sourceUrl)}</a>` : ""}
        <div class="sb-detail-content">${esc(fullItem.summary || "")}</div>
        ${tagsHtml ? `<div class="dhp-brain-tags" style="margin-top:10px;">${tagsHtml}</div>` : ""}
        <div class="sb-detail-actions">
          <button type="button" id="sbDetailDeleteBtn" class="btn btn-outline btn-sm" style="color:#fb7185;border-color:rgba(244,63,94,0.35);">🗑️ Xóa</button>
          <div style="display:flex;gap:8px;margin-left:auto;">
            <button type="button" id="sbDetailCopyBtn" class="btn btn-outline btn-sm">📋 Copy</button>
            <button type="button" id="sbDetailEditBtn" class="btn btn-primary btn-sm">✏️ Chỉnh sửa</button>
          </div>
        </div>
      `;

      bodyEl.querySelector("#sbDetailEditBtn")?.addEventListener("click", renderEditView);
      bodyEl.querySelector("#sbDetailCopyBtn")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(`${fullItem.title}\n\n${fullItem.summary}`);
          notify?.("Đã sao chép nội dung ghi nhớ!", "success");
        } catch {}
      });
      bodyEl.querySelector("#sbDetailDeleteBtn")?.addEventListener("click", async () => {
        if (!window.confirm("Xóa vĩnh viễn ghi nhớ này khỏi Second Brain?")) return;
        const delRes = await window.SecondBrainApi.deleteItem(fullItem.id);
        if (delRes?.ok) {
          closeModal();
          notify?.("Đã xóa ghi nhớ.", "success");
          onDeleted?.();
        }
      });
    }

    function renderEditView() {
      const catOptions = Object.entries(CATEGORY_META)
        .map(
          ([k, m]) =>
            `<option value="${k}" ${(fullItem.category || "idea") === k ? "selected" : ""}>${m.icon} ${m.label}</option>`
        )
        .join("");

      bodyEl.innerHTML = `
        <form id="sbDetailEditForm" class="sb-detail-edit-form">
          <label class="tool-field-label">Tiêu đề</label>
          <input type="text" id="sbEditTitle" class="dhp-brain-input" value="${esc(fullItem.title || "")}" required />

          <div class="tool-row-2">
            <div class="tool-field-group">
              <label class="tool-field-label">Phân loại</label>
              <select id="sbEditCategory" class="dhp-brain-input">${catOptions}</select>
            </div>
            <div class="tool-field-group">
              <label class="tool-field-label">Từ khóa (cách nhau bằng dấu phẩy)</label>
              <input type="text" id="sbEditTags" class="dhp-brain-input" value="${esc((fullItem.tags || []).join(", "))}" />
            </div>
          </div>

          <label class="tool-field-label">Link nguồn (tùy chọn)</label>
          <input type="url" id="sbEditUrl" class="dhp-brain-input" value="${esc(fullItem.sourceUrl || "")}" placeholder="https://..." />

          <label class="tool-field-label">Nội dung đã phân tích / Ghi chú</label>
          <textarea id="sbEditSummary" class="dhp-brain-textarea" style="min-height:220px;">${esc(fullItem.summary || "")}</textarea>

          <div class="sb-detail-actions">
            <button type="button" id="sbEditCancelBtn" class="btn btn-outline btn-sm">Hủy</button>
            <button type="submit" id="sbEditSaveBtn" class="btn btn-primary btn-sm" style="margin-left:auto;">💾 Lưu thay đổi</button>
          </div>
        </form>
      `;

      bodyEl.querySelector("#sbEditCancelBtn")?.addEventListener("click", renderReadView);
      bodyEl.querySelector("#sbDetailEditForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const saveBtn = bodyEl.querySelector("#sbEditSaveBtn");
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.textContent = "Đang lưu...";
        }
        try {
          const payload = {
            title: bodyEl.querySelector("#sbEditTitle")?.value.trim() || "",
            category: bodyEl.querySelector("#sbEditCategory")?.value || "idea",
            sourceUrl: bodyEl.querySelector("#sbEditUrl")?.value.trim() || "",
            tags: (bodyEl.querySelector("#sbEditTags")?.value || "")
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            summary: bodyEl.querySelector("#sbEditSummary")?.value.trim() || ""
          };
          const updRes = await window.SecondBrainApi.updateItem(fullItem.id, payload);
          if (updRes?.ok && updRes.item) {
            fullItem = updRes.item;
            notify?.("✅ Đã cập nhật ghi nhớ trong Cloudflare KV!", "success");
            onUpdated?.();
            renderReadView();
          } else {
            notify?.(updRes?.error || "Không thể lưu thay đổi.", "error");
          }
        } catch {
          notify?.("Lỗi kết nối khi cập nhật ghi nhớ.", "error");
        } finally {
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = "💾 Lưu thay đổi";
          }
        }
      });
    }

    renderReadView();
  }

  return {
    CATEGORY_META,
    getCategoryBadge,
    open
  };
})();
