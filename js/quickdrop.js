window.DhpQuickDropManager = (function () {
  // Strictly in-memory state — synced per Google email (no localStorage)
  let items = [];
  let isAuthenticated = false;
  let isAdmin = false;
  let hostVaultReady = true;
  let userEmail = "";
  let searchQuery = "";
  let uploadQueue = [];
  let isSendingText = false;
  let isFetching = false;
  let autoPollTimer = null;
  let lastSnapshotSig = "";
  let globalListenersBound = false;
  let dragDepth = 0;

  const AUTO_POLL_MS = 25000;

  const notify = (msg) => {
    if (window.DhpUtils?.showToast) window.DhpUtils.showToast(msg);
    else if (typeof window.showToast === "function") window.showToast(msg);
  };

  function isTabMounted() {
    return Boolean(document.getElementById("quickdropSection"));
  }

  function updateHeaderControls() {
    const pill = document.getElementById("qdAccountPill");
    const banner = document.getElementById("qdDriveScopeBanner");
    const bannerTitle = document.getElementById("qdScopeBannerTitle");
    const bannerDesc = document.getElementById("qdScopeBannerDesc");
    const grantBtn = document.getElementById("qdGrantDriveBtn");
    const input = document.getElementById("qdMessageInput");
    const sendBtn = document.getElementById("qdSendBtn");
    const fileInput = document.getElementById("qdFileInput");
    const auth = window.CalendarApi?.getAuthState?.();

    if (pill) {
      if (isAuthenticated) {
        pill.textContent = `☁️ ${userEmail || auth?.userEmail || "Đã đăng nhập"}`;
      } else {
        pill.textContent = "Chưa đăng nhập Google";
      }
    }

    if (banner) {
      const showSetupBanner = isAuthenticated && !hostVaultReady;
      banner.classList.toggle("hidden", !showSetupBanner);
      if (showSetupBanner) {
        if (isAdmin) {
          if (bannerTitle) bannerTitle.textContent = "Kích hoạt Kho Google Drive trung tâm (Admin)";
          if (bannerDesc) {
            bannerDesc.textContent =
              "Bấm kết nối 1 lần duy nhất để hệ thống tự động lưu toàn bộ tệp QuickDrop và dữ liệu vào thư mục Google Drive chỉ định của bạn.";
          }
          grantBtn?.classList.remove("hidden");
        } else {
          if (bannerTitle) bannerTitle.textContent = "Kho lưu trữ tệp đang được thiết lập";
          if (bannerDesc) {
            bannerDesc.textContent =
              "Bạn vẫn có thể gửi tin nhắn chữ và đường link bình thường. Tính năng gửi ảnh/tệp sẽ sẵn sàng ngay khi quản trị viên hoàn tất kết nối kho.";
          }
          grantBtn?.classList.add("hidden");
        }
      }
    }

    if (input) input.disabled = !isAuthenticated;
    if (sendBtn) sendBtn.disabled = !isAuthenticated || isSendingText;
    if (fileInput) fileInput.disabled = !isAuthenticated;
  }

  function buildSnapshotSig(list = []) {
    return list.map((x) => `${x.id}:${x.createdAt}`).join("|");
  }

  function render(scrollToBottom = false) {
    if (!isTabMounted()) return;
    updateHeaderControls();
    window.DhpQuickDropUI?.renderMessages?.({
      items,
      searchQuery,
      isAuthenticated,
      scrollToBottom,
      handlers: {
        onCopy: handleCopyMessage,
        onDownload: handleDownloadFile,
        onDelete: handleDeleteMessage
      }
    });
    window.DhpQuickDropUI?.renderUploadQueue?.(uploadQueue);
  }

  async function fetchMessages({ silent = false, scrollToBottom = false } = {}) {
    if (isFetching) return;
    isFetching = true;

    const refreshBtn = document.getElementById("qdRefreshBtn");
    if (refreshBtn && !silent) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Đang tải...";
    }

    try {
      const data = await window.DhpQuickDropApi.list();
      const prevEmail = userEmail;
      isAuthenticated = Boolean(data && data.authenticated);
      userEmail = data?.email || "";
      if (isAuthenticated) {
        const auth = window.CalendarApi?.getAuthState?.();
        isAdmin = Boolean(data?.isAdmin ?? auth?.isAdmin);
        hostVaultReady = Boolean(data?.hostVaultReady ?? auth?.hostVaultReady);
      }

      if (prevEmail && prevEmail !== userEmail) {
        window.DhpQuickDropDrive?.clearAccountCache?.();
      }

      const nextItems = Array.isArray(data?.items) ? data.items : [];
      const nextSig = buildSnapshotSig(nextItems);
      const changed = nextSig !== lastSnapshotSig;
      items = nextItems;
      lastSnapshotSig = nextSig;

      if (changed || !silent) {
        render(scrollToBottom || changed);
      } else {
        updateHeaderControls();
      }
    } catch {
      if (!silent) notify("Không tải được dữ liệu QuickDrop. Bạn thử lại nhé.");
    } finally {
      isFetching = false;
      if (refreshBtn && !silent) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "🔄 Làm mới";
      }
    }
  }

  function autoResizeTextarea(el) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(140, Math.max(44, el.scrollHeight))}px`;
  }

  async function handleSendText(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!isAuthenticated || isSendingText) return;

    const input = document.getElementById("qdMessageInput");
    const text = (input?.value || "").trim();
    if (!text) return;

    isSendingText = true;
    updateHeaderControls();

    try {
      const res = await window.DhpQuickDropApi.create({
        kind: "text",
        text
      });

      if (res?.ok && res.item) {
        if (input) {
          input.value = "";
          autoResizeTextarea(input);
        }
        items = [...items, res.item];
        lastSnapshotSig = buildSnapshotSig(items);
        render(true);
      } else {
        notify(res?.error || "Không gửi được tin nhắn lúc này.");
      }
    } catch {
      notify("Lỗi kết nối khi gửi tin nhắn.");
    } finally {
      isSendingText = false;
      updateHeaderControls();
      input?.focus();
    }
  }

  function removeUploadEntryLater(uploadId, delayMs = 1500) {
    setTimeout(() => {
      uploadQueue = uploadQueue.filter((u) => u.id !== uploadId);
      window.DhpQuickDropUI?.renderUploadQueue?.(uploadQueue);
    }, delayMs);
  }

  async function uploadSingleFile(file, captionText = "") {
    const uploadId = `up_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const entry = {
      id: uploadId,
      name: file.name || `anh_${Date.now()}.png`,
      size: Number(file.size) || 0,
      progress: 1,
      status: "uploading",
      error: ""
    };

    uploadQueue = [...uploadQueue, entry];
    window.DhpQuickDropUI?.renderUploadQueue?.(uploadQueue);

    try {
      const driveFile = await window.DhpQuickDropDrive.uploadFileResumable(file, {
        onProgress: (pct) => {
          entry.progress = pct;
          window.DhpQuickDropUI?.renderUploadQueue?.(uploadQueue);
        }
      });

      entry.progress = 100;
      entry.status = "saving";
      window.DhpQuickDropUI?.renderUploadQueue?.(uploadQueue);

      const isImage = /^image\//i.test(file.type || driveFile.mimeType || "");

      const saveRes = await window.DhpQuickDropApi.create({
        kind: isImage ? "image" : "file",
        text: captionText,
        file: {
          driveFileId: driveFile.id,
          name: driveFile.name || file.name,
          size: Number(driveFile.size) || file.size || 0,
          mimeType: driveFile.mimeType || file.type || "application/octet-stream",
          webViewLink: driveFile.webViewLink || ""
        }
      });

      if (!saveRes?.ok || !saveRes.item) {
        throw new Error(saveRes?.error || "Không lưu được thông tin tệp.");
      }

      if (isImage && saveRes.item.id) {
        window.DhpQuickDropDrive.preseedImagePreview(saveRes.item.id, file);
      }

      items = [...items, saveRes.item];
      lastSnapshotSig = buildSnapshotSig(items);
      uploadQueue = uploadQueue.filter((u) => u.id !== uploadId);
      render(true);
      notify(`✅ Đã gửi "${saveRes.item.file?.name || entry.name}"!`);
    } catch (err) {
      entry.status = "error";
      entry.error = err?.message || "Tải lên thất bại";
      window.DhpQuickDropUI?.renderUploadQueue?.(uploadQueue);

      if (err?.code === "HOST_VAULT_NOT_READY") {
        hostVaultReady = false;
        updateHeaderControls();
        notify(
          isAdmin
            ? "Vui lòng bấm \"Kết nối Kho Drive chủ\" 1 lần để kích hoạt lưu trữ tệp."
            : "Kho lưu trữ tệp đang chờ quản trị viên kích hoạt."
        );
      } else {
        notify(entry.error);
      }
      removeUploadEntryLater(uploadId, 5000);
    }
  }

  async function handleFilesSelected(fileList) {
    if (!isAuthenticated) {
      notify("Vui lòng đăng nhập Google trước khi gửi tệp.");
      return;
    }
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;

    // Attach current composer text as caption to the first file if present
    const input = document.getElementById("qdMessageInput");
    const pendingCaption = (input?.value || "").trim();
    if (pendingCaption && input) {
      input.value = "";
      autoResizeTextarea(input);
    }

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      // Give pasted screenshots without a proper name a timestamped filename
      let targetFile = f;
      if (!f.name || f.name === "image.png") {
        const ext = (f.type?.split("/")[1] || "png").replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "");
        const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        try {
          targetFile = new File([f], `QuickDrop_${ts}.${ext}`, { type: f.type || "image/png" });
        } catch {
          targetFile = f;
        }
      }
      await uploadSingleFile(targetFile, i === 0 ? pendingCaption : "");
    }
  }

  async function handleCopyMessage(id, btn) {
    const item = items.find((x) => x.id === id);
    if (!item?.text) return;
    try {
      await navigator.clipboard.writeText(item.text);
      if (btn) {
        const old = btn.textContent;
        btn.textContent = "✓ Đã chép";
        setTimeout(() => {
          btn.textContent = old;
        }, 1400);
      }
      notify("Đã sao chép vào bộ nhớ tạm!");
    } catch {
      notify("Trình duyệt không cho phép sao chép tự động.");
    }
  }

  async function handleDownloadFile(itemId, fileName, btn) {
    if (!itemId) return;
    const oldText = btn?.textContent || "⬇️ Tải về";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Đang tải...";
    }
    try {
      await window.DhpQuickDropDrive.downloadOriginalFile(itemId, fileName, {
        onProgress: (pct) => {
          if (btn) btn.textContent = `⏳ ${pct}%`;
        }
      });
      notify(`⬇️ Đã tải xuống "${fileName || "tệp"}"!`);
    } catch (err) {
      notify(err?.message || "Không thể tải tệp xuống lúc này.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    }
  }

  async function handleDeleteMessage(id, btn) {
    const item = items.find((x) => x.id === id);
    if (!item) return;

    const label = item.file?.name ? `tệp "${item.file.name}"` : "tin nhắn này";
    if (!window.confirm(`Xóa vĩnh viễn ${label} khỏi QuickDrop?`)) {
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Đang xóa...";
    }

    try {
      window.DhpQuickDropDrive?.revokePreview?.(id);
      const res = await window.DhpQuickDropApi.remove(id);
      if (!res?.ok) {
        notify(res?.error || "Không thể xóa tin nhắn lúc này.");
        if (btn) {
          btn.disabled = false;
          btn.textContent = "🗑️ Xóa";
        }
        return;
      }

      items = items.filter((x) => x.id !== id);
      lastSnapshotSig = buildSnapshotSig(items);
      render(false);
      notify("🗑️ Đã xóa vĩnh viễn.");
    } catch {
      notify("Lỗi kết nối khi xóa.");
      if (btn) {
        btn.disabled = false;
        btn.textContent = "🗑️ Xóa";
      }
    }
  }

  function handleDocumentPaste(e) {
    if (!isTabMounted() || !isAuthenticated) return;
    const clip = e.clipboardData;
    if (!clip) return;

    const pastedFiles = [];
    if (clip.items && clip.items.length) {
      for (const item of clip.items) {
        if (item.kind === "file") {
          const f = item.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
    } else if (clip.files && clip.files.length) {
      for (const f of clip.files) pastedFiles.push(f);
    }

    if (pastedFiles.length > 0) {
      e.preventDefault();
      handleFilesSelected(pastedFiles);
    }
  }

  function startAutoPoll() {
    stopAutoPoll();
    autoPollTimer = setInterval(() => {
      if (!isTabMounted() || document.hidden || !isAuthenticated) return;
      fetchMessages({ silent: true, scrollToBottom: false });
    }, AUTO_POLL_MS);
  }

  function stopAutoPoll() {
    if (autoPollTimer) {
      clearInterval(autoPollTimer);
      autoPollTimer = null;
    }
  }

  function bindGlobalListenersOnce() {
    if (globalListenersBound) return;
    globalListenersBound = true;

    window.addEventListener("dhp:auth-updated", (e) => {
      const st = e?.detail || window.CalendarApi?.getAuthState?.();
      if (!st?.isLoggedIn) {
        isAuthenticated = false;
        isAdmin = false;
        userEmail = "";
        items = [];
        lastSnapshotSig = "";
        window.DhpQuickDropDrive?.clearAccountCache?.();
        if (isTabMounted()) render(false);
      } else if (isTabMounted()) {
        fetchMessages({ silent: true, scrollToBottom: false });
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && isTabMounted() && isAuthenticated) {
        fetchMessages({ silent: true, scrollToBottom: false });
      }
    });
  }

  function bindSectionEvents() {
    const form = document.getElementById("qdComposerForm");
    const input = document.getElementById("qdMessageInput");
    const fileInput = document.getElementById("qdFileInput");
    const searchInput = document.getElementById("qdSearchInput");
    const refreshBtn = document.getElementById("qdRefreshBtn");
    const grantBtn = document.getElementById("qdGrantDriveBtn");
    const dropZone = document.getElementById("qdDropZone");
    const dropOverlay = document.getElementById("qdDropOverlay");

    if (form) form.onsubmit = handleSendText;

    if (input) {
      input.oninput = () => autoResizeTextarea(input);
      input.onkeydown = (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          handleSendText(e);
        }
      };
    }

    if (fileInput) {
      fileInput.onchange = (e) => {
        const files = e.target.files;
        if (files && files.length > 0) {
          handleFilesSelected(files);
        }
        fileInput.value = "";
      };
    }

    if (searchInput) {
      searchInput.value = searchQuery;
      searchInput.oninput = (e) => {
        searchQuery = e.target.value || "";
        render(false);
      };
    }

    if (refreshBtn) {
      refreshBtn.onclick = () => fetchMessages({ silent: false, scrollToBottom: true });
    }

    if (grantBtn) {
      grantBtn.onclick = () => window.CalendarApi?.connectHostDriveVault?.("quickdrop");
    }

    if (dropZone && dropOverlay) {
      dragDepth = 0;
      const showOverlay = () => {
        dropZone.classList.add("is-drag-over");
        dropOverlay.classList.remove("hidden");
      };
      const hideOverlay = () => {
        dragDepth = 0;
        dropZone.classList.remove("is-drag-over");
        dropOverlay.classList.add("hidden");
      };

      dropZone.ondragenter = (e) => {
        if (!e.dataTransfer?.types?.includes("Files")) return;
        e.preventDefault();
        dragDepth++;
        showOverlay();
      };

      dropZone.ondragover = (e) => {
        if (!e.dataTransfer?.types?.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      };

      dropZone.ondragleave = (e) => {
        if (!e.dataTransfer?.types?.includes("Files")) return;
        e.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) hideOverlay();
      };

      dropZone.ondrop = (e) => {
        e.preventDefault();
        hideOverlay();
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
          handleFilesSelected(files);
        }
      };
    }
  }

  async function initTab() {
    bindGlobalListenersOnce();
    bindSectionEvents();

    document.removeEventListener("paste", handleDocumentPaste);
    document.addEventListener("paste", handleDocumentPaste);

    const auth = window.CalendarApi?.getAuthState?.();
    isAuthenticated = Boolean(auth?.isLoggedIn);
    isAdmin = Boolean(auth?.isAdmin);
    hostVaultReady = Boolean(auth?.hostVaultReady ?? true);
    userEmail = auth?.userEmail || "";
    render(true);

    if (window.CalendarApi?.getAuthState?.()?.isLoggedIn && !window.CalendarApi?.getAuthState?.()?.accessToken) {
      await window.CalendarApi.refreshSession?.();
    }

    await fetchMessages({ silent: false, scrollToBottom: true });
    startAutoPoll();
  }

  function unmountTab() {
    stopAutoPoll();
    document.removeEventListener("paste", handleDocumentPaste);
  }

  return {
    initTab,
    unmountTab,
    fetchMessages
  };
})();
