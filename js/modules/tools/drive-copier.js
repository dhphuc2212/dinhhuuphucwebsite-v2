window.DhpToolsDriveCopier = (function () {
  const S = window.DhpToolsShared;
  const { notify } = S;

  /* =========================================================
     NHÓM 6: SAO CHÉP THƯ MỤC GOOGLE DRIVE -> GOOGLE DRIVE
     ========================================================= */
  const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
  const DRIVE_SHORTCUT_MIME = "application/vnd.google-apps.shortcut";
  const DRIVE_RETRY_REASONS = new Set([
    "userRateLimitExceeded",
    "rateLimitExceeded",
    "sharingRateLimitExceeded",
    "backendError",
    "internalError"
  ]);

  let driveCopyState = {
    running: false,
    paused: false,
    stopRequested: false,
    copied: 0,
    skipped: 0,
    errors: 0,
    discoveredFiles: 0,
    processedFiles: 0,
    totalBytes: 0,
    logs: []
  };
  let driveAuthListenerBound = false;

  function escapeDriveQuery(val = "") {
    return String(val || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  }

  function extractDriveIdFromUrl(raw = "") {
    const text = String(raw || "").trim();
    if (!text) return "";

    const patterns = [
      /\/folders\/([-\w]{10,})/i,
      /\/drive\/u\/\d+\/folders\/([-\w]{10,})/i,
      /\/file\/d\/([-\w]{10,})/i,
      /[?&]id=([-\w]{10,})/i,
      /^([-\w]{10,})$/
    ];
    for (const pat of patterns) {
      const m = text.match(pat);
      if (m && m[1]) return m[1];
    }
    const fallback = text.match(/([-\w]{19,})/);
    return fallback ? fallback[1] : "";
  }

  function formatDriveBytes(bytes = 0) {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function updateDriveCopyAuthBadge() {
    const badge = document.getElementById("driveCopyAuthBadge");
    const grantBtn = document.getElementById("driveCopyGrantBtn");
    if (!badge) return;

    const auth = window.CalendarApi?.getAuthState?.();
    if (auth?.isLoggedIn && auth?.hasDriveScope) {
      badge.textContent = `✅ Đã cấp quyền Drive (${auth.userEmail || "Google"})`;
      if (grantBtn) grantBtn.textContent = "🔄 Cấp lại quyền Google Drive";
    } else if (auth?.isLoggedIn) {
      badge.textContent = "⚠️ Đã đăng nhập nhưng chưa cấp quyền Drive";
      if (grantBtn) grantBtn.textContent = "🔑 Cấp quyền Google Drive";
    } else {
      badge.textContent = "🔒 Chưa đăng nhập Google";
      if (grantBtn) grantBtn.textContent = "🔑 Đăng nhập & Cấp quyền Drive";
    }
  }

  function setDriveCopyStatus(msg) {
    const el = document.getElementById("driveCopyStatusText");
    if (el) el.textContent = msg;
  }

  function appendDriveCopyLog(line) {
    const ts = new Date().toTimeString().slice(0, 8);
    driveCopyState.logs.push(`[${ts}] ${line}`);
    if (driveCopyState.logs.length > 400) {
      driveCopyState.logs = driveCopyState.logs.slice(-400);
    }
    const box = document.getElementById("driveCopyLogBox");
    if (box) {
      box.textContent = driveCopyState.logs.join("\n");
      box.scrollTop = box.scrollHeight;
    }
  }

  function syncDriveCopyUi() {
    const copiedEl = document.getElementById("driveCopyStatCopied");
    const skippedEl = document.getElementById("driveCopyStatSkipped");
    const errorsEl = document.getElementById("driveCopyStatErrors");
    const sizeEl = document.getElementById("driveCopyStatSize");
    const barFill = document.getElementById("driveCopyBarFill");
    const startBtn = document.getElementById("driveCopyStartBtn");
    const pauseBtn = document.getElementById("driveCopyPauseBtn");
    const stopBtn = document.getElementById("driveCopyStopBtn");

    if (copiedEl) copiedEl.textContent = `${driveCopyState.copied} file`;
    if (skippedEl) skippedEl.textContent = `${driveCopyState.skipped} file`;
    if (errorsEl) errorsEl.textContent = `${driveCopyState.errors} file`;
    if (sizeEl) sizeEl.textContent = formatDriveBytes(driveCopyState.totalBytes);

    if (barFill) {
      const pct =
        driveCopyState.discoveredFiles > 0
          ? Math.min(100, Math.round((driveCopyState.processedFiles / driveCopyState.discoveredFiles) * 100))
          : driveCopyState.running
            ? 8
            : 0;
      barFill.style.width = `${pct}%`;
    }

    if (startBtn) startBtn.disabled = driveCopyState.running;
    if (pauseBtn) {
      pauseBtn.classList.toggle("hidden", !driveCopyState.running);
      pauseBtn.textContent = driveCopyState.paused ? "▶ Tiếp tục" : "⏸ Tạm dừng";
    }
    if (stopBtn) stopBtn.classList.toggle("hidden", !driveCopyState.running);
  }

  async function waitIfDrivePaused() {
    while (driveCopyState.paused && !driveCopyState.stopRequested) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async function driveApiRequest(url, options = {}, maxRetries = 5) {
    let delayMs = 1200;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      await waitIfDrivePaused();
      if (driveCopyState.stopRequested) throw new Error("JOB_STOPPED");

      const res = await window.CalendarApi.googleApiFetch(url, options);
      if (res.ok) {
        return await res.json();
      }

      const errPayload = await res.json().catch(() => ({}));
      const errObj = errPayload?.error || {};
      const errReason = errObj?.errors?.[0]?.reason || errObj?.status || "";
      const errMsg = errObj?.message || `HTTP ${res.status}`;

      if (
        res.status === 401 ||
        errReason === "insufficientPermissions" ||
        errReason === "PERMISSION_DENIED" && /insufficient authentication scopes/i.test(errMsg) ||
        /insufficient authentication scopes/i.test(errMsg)
      ) {
        const scopeErr = new Error("INSUFFICIENT_DRIVE_SCOPE");
        scopeErr.detail = errMsg;
        throw scopeErr;
      }

      const retryable =
        res.status === 429 ||
        res.status >= 500 ||
        (res.status === 403 && DRIVE_RETRY_REASONS.has(errReason));

      if (retryable && attempt < maxRetries - 1) {
        appendDriveCopyLog(`⏳ Google giới hạn tốc độ (${res.status} ${errReason || ""}). Thử lại sau ${(delayMs / 1000).toFixed(1)}s...`);
        await new Promise((r) => setTimeout(r, delayMs));
        delayMs = Math.min(delayMs * 2, 16000);
        continue;
      }

      const apiErr = new Error(errMsg);
      apiErr.status = res.status;
      apiErr.reason = errReason;
      throw apiErr;
    }
    throw new Error("Quá số lần thử lại với Google Drive API.");
  }

  async function driveGetMeta(fileId) {
    const qs = new URLSearchParams({
      supportsAllDrives: "true",
      fields: "id,name,mimeType,size,shortcutDetails(targetId,targetMimeType)"
    });
    return driveApiRequest(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${qs.toString()}`);
  }

  async function driveListChildren(folderId, excludedStrings = []) {
    const items = [];
    let pageToken = "";
    let query = `'${escapeDriveQuery(folderId)}' in parents and trashed = false`;
    if (excludedStrings.length > 0) {
      const clauses = excludedStrings.map((s) => `not name contains '${escapeDriveQuery(s)}'`);
      query += ` and (${clauses.join(" and ")})`;
    }

    while (true) {
      const qs = new URLSearchParams({
        q: query,
        orderBy: "folder,name,createdTime",
        pageSize: "100",
        fields: "files(id,name,mimeType,size,shortcutDetails(targetId,targetMimeType)),nextPageToken",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true"
      });
      if (pageToken) qs.set("pageToken", pageToken);

      const data = await driveApiRequest(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`);
      if (Array.isArray(data.files)) items.push(...data.files);
      pageToken = data.nextPageToken || "";
      if (!pageToken) break;
    }
    return items;
  }

  async function driveFindExistingItem(parentId, name, isFolder) {
    const mimeCond = isFolder ? `mimeType = '${DRIVE_FOLDER_MIME}'` : `mimeType != '${DRIVE_FOLDER_MIME}'`;
    const query = `'${escapeDriveQuery(parentId)}' in parents and name = '${escapeDriveQuery(name)}' and ${mimeCond} and trashed = false`;
    const qs = new URLSearchParams({
      q: query,
      pageSize: "1",
      fields: "files(id,name)",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true"
    });
    const data = await driveApiRequest(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`);
    return data.files?.[0]?.id || "";
  }

  async function driveEnsureFolder(parentId, folderName) {
    const existingId = await driveFindExistingItem(parentId, folderName, true);
    if (existingId) return existingId;

    const created = await driveApiRequest("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: folderName,
        mimeType: DRIVE_FOLDER_MIME,
        parents: [parentId]
      })
    });
    return created.id;
  }

  async function runDriveCopyJob() {
    if (driveCopyState.running) return;

    const auth = window.CalendarApi?.getAuthState?.();
    if (!auth?.isLoggedIn) {
      notify("Vui lòng đăng nhập và cấp quyền Google Drive trước.");
      window.CalendarApi?.loginWithDrive?.(true, "drive");
      return;
    }
    if (!auth?.hasDriveScope) {
      notify("Tài khoản chưa có quyền Google Drive đầy đủ. Đang chuyển tới màn hình cấp quyền...");
      window.CalendarApi?.loginWithDrive?.(true, "drive");
      return;
    }

    const srcRaw = document.getElementById("driveCopySourceInput")?.value || "";
    const destRaw = document.getElementById("driveCopyDestInput")?.value || "";
    const excludeRaw = document.getElementById("driveCopyExcludeInput")?.value || "";
    const limitGb = Math.max(0, Number(document.getElementById("driveCopyLimitGbInput")?.value || 700) || 700);
    const wrapRoot = Boolean(document.getElementById("driveCopyWrapRootCheck")?.checked);

    const sourceId = extractDriveIdFromUrl(srcRaw);
    const destId = extractDriveIdFromUrl(destRaw);
    if (!sourceId) return notify("Link / ID Shared Drive nguồn không hợp lệ.");
    if (!destId) return notify("Link / ID thư mục Google Drive đích không hợp lệ.");
    if (sourceId === destId) return notify("Thư mục nguồn và thư mục đích không thể trùng nhau.");

    const excludedStrings = excludeRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    driveCopyState = {
      running: true,
      paused: false,
      stopRequested: false,
      copied: 0,
      skipped: 0,
      errors: 0,
      discoveredFiles: 0,
      processedFiles: 0,
      totalBytes: 0,
      logs: []
    };
    syncDriveCopyUi();
    setDriveCopyStatus("🔎 Đang kiểm tra thư mục nguồn và đích...");
    appendDriveCopyLog(`Bắt đầu kiểm tra nguồn (${sourceId}) -> đích (${destId})...`);

    const limitBytes = limitGb > 0 ? limitGb * 1024 * 1024 * 1024 : Infinity;
    const visitedFolders = new Set();
    const startMs = Date.now();
    let limitReached = false;

    async function processItem(item, targetParentId, pathPrefix) {
      await waitIfDrivePaused();
      if (driveCopyState.stopRequested || limitReached) return;

      let itemId = item.id;
      let itemName = item.name || item.id;
      let itemMime = item.mimeType || "";

      if (itemMime === DRIVE_SHORTCUT_MIME) {
        const targetId = item.shortcutDetails?.targetId;
        const targetMime = item.shortcutDetails?.targetMimeType;
        if (!targetId) {
          driveCopyState.skipped++;
          driveCopyState.processedFiles++;
          appendDriveCopyLog(`⚠️ Bỏ qua shortcut lỗi: ${pathPrefix}${itemName}`);
          syncDriveCopyUi();
          return;
        }
        itemId = targetId;
        itemMime = targetMime || itemMime;
      }

      if (itemMime === DRIVE_FOLDER_MIME) {
        if (visitedFolders.has(itemId)) {
          appendDriveCopyLog(`⚠️ Bỏ qua thư mục vòng lặp: ${pathPrefix}${itemName}`);
          return;
        }
        visitedFolders.add(itemId);
        setDriveCopyStatus(`📁 Đang quét thư mục: ${pathPrefix}${itemName}`);
        appendDriveCopyLog(`📁 Vào thư mục: ${pathPrefix}${itemName}`);

        const subDestId = await driveEnsureFolder(targetParentId, itemName);
        const children = await driveListChildren(itemId, excludedStrings);
        const fileCountInFolder = children.filter((c) => {
          const m = c.mimeType === DRIVE_SHORTCUT_MIME ? c.shortcutDetails?.targetMimeType : c.mimeType;
          return m !== DRIVE_FOLDER_MIME;
        }).length;
        driveCopyState.discoveredFiles += fileCountInFolder;
        syncDriveCopyUi();

        for (const child of children) {
          await processItem(child, subDestId, `${pathPrefix}${itemName}/`);
          if (driveCopyState.stopRequested || limitReached) break;
        }
        return;
      }

      try {
        const existingId = await driveFindExistingItem(targetParentId, itemName, false);
        if (existingId) {
          driveCopyState.skipped++;
          driveCopyState.processedFiles++;
          appendDriveCopyLog(`⏭️ [Đã tồn tại] ${pathPrefix}${itemName}`);
          syncDriveCopyUi();
          return;
        }

        setDriveCopyStatus(`⚡ Đang copy: ${pathPrefix}${itemName}`);
        const t0 = performance.now();
        await driveApiRequest(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(itemId)}/copy?supportsAllDrives=true&fields=id,name,size`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: itemName,
              parents: [targetParentId]
            })
          }
        );

        const elapsedSec = Math.max((performance.now() - t0) / 1000, 0.001);
        const sizeBytes = Number(item.size || 0) || 0;
        const sizeMb = sizeBytes / (1024 * 1024);
        driveCopyState.totalBytes += sizeBytes;
        driveCopyState.copied++;
        driveCopyState.processedFiles++;

        appendDriveCopyLog(
          `✅ [${driveCopyState.copied}] ${pathPrefix}${itemName} (${sizeMb.toFixed(2)} MB • ${(sizeMb / elapsedSec).toFixed(1)} MB/s)`
        );
        syncDriveCopyUi();

        if (driveCopyState.totalBytes >= limitBytes) {
          limitReached = true;
          appendDriveCopyLog(`🛑 Đã chạm giới hạn ${limitGb} GB đã cài đặt — tự động dừng an toàn.`);
        }
      } catch (err) {
        if (err?.message === "JOB_STOPPED" || err?.message === "INSUFFICIENT_DRIVE_SCOPE") throw err;
        driveCopyState.errors++;
        driveCopyState.processedFiles++;
        const reasonTag = err?.reason ? ` [${err.reason}]` : "";
        appendDriveCopyLog(`❌ Lỗi copy ${pathPrefix}${itemName}${reasonTag}: ${err?.message || err}`);
        syncDriveCopyUi();
      }
    }

    try {
      const [sourceMeta, destMeta] = await Promise.all([driveGetMeta(sourceId), driveGetMeta(destId)]);
      if (destMeta.mimeType !== DRIVE_FOLDER_MIME) {
        throw new Error("Link đích không phải là một thư mục Google Drive hợp lệ.");
      }

      appendDriveCopyLog(`📂 Nguồn: "${sourceMeta.name}" | Đích: "${destMeta.name}"`);
      let rootDestId = destId;
      if (wrapRoot && sourceMeta.mimeType === DRIVE_FOLDER_MIME) {
        rootDestId = await driveEnsureFolder(destId, sourceMeta.name);
        appendDriveCopyLog(`📁 Đã chuẩn bị thư mục gốc "${sourceMeta.name}" trong đích.`);
      }

      visitedFolders.add(sourceId);
      if (sourceMeta.mimeType === DRIVE_FOLDER_MIME) {
        const rootChildren = await driveListChildren(sourceId, excludedStrings);
        driveCopyState.discoveredFiles += rootChildren.filter((c) => {
          const m = c.mimeType === DRIVE_SHORTCUT_MIME ? c.shortcutDetails?.targetMimeType : c.mimeType;
          return m !== DRIVE_FOLDER_MIME;
        }).length;
        appendDriveCopyLog(`📦 Tìm thấy ${rootChildren.length} mục ở thư mục gốc. Bắt đầu sao chép...`);
        syncDriveCopyUi();

        for (const child of rootChildren) {
          await processItem(child, rootDestId, "");
          if (driveCopyState.stopRequested || limitReached) break;
        }
      } else {
        driveCopyState.discoveredFiles = 1;
        syncDriveCopyUi();
        await processItem(sourceMeta, rootDestId, "");
      }

      const elapsedSec = Math.max((Date.now() - startMs) / 1000, 0.001);
      const totalMb = driveCopyState.totalBytes / (1024 * 1024);
      const avgSpeed = totalMb / elapsedSec;

      if (driveCopyState.stopRequested) {
        setDriveCopyStatus("⏹ Đã dừng sao chép theo yêu cầu.");
        appendDriveCopyLog(`⏹ Dừng bởi người dùng sau ${Math.round(elapsedSec)}s. Có thể bấm chạy lại để tiếp tục (tự bỏ qua file đã copy).`);
      } else {
        const barFill = document.getElementById("driveCopyBarFill");
        if (barFill) barFill.style.width = "100%";
        setDriveCopyStatus(
          `🎉 Hoàn tất! Đã copy ${driveCopyState.copied} file (${formatDriveBytes(driveCopyState.totalBytes)}) trong ${Math.round(elapsedSec)}s.`
        );
        appendDriveCopyLog(
          `🎉 XONG! Copy: ${driveCopyState.copied} • Bỏ qua: ${driveCopyState.skipped} • Lỗi: ${driveCopyState.errors} • Tổng: ${formatDriveBytes(driveCopyState.totalBytes)} • TB: ${avgSpeed.toFixed(1)} MB/s`
        );
        notify(`Hoàn tất sao chép ${driveCopyState.copied} file sang Google Drive!`);
      }
    } catch (err) {
      if (err?.message === "JOB_STOPPED") {
        setDriveCopyStatus("⏹ Đã dừng sao chép.");
        appendDriveCopyLog("⏹ Tiến trình đã dừng an toàn.");
      } else if (err?.message === "INSUFFICIENT_DRIVE_SCOPE") {
        setDriveCopyStatus("🔒 Cần cấp quyền Google Drive để thực hiện sao chép.");
        appendDriveCopyLog("🔒 Token hiện tại chưa có quyền Google Drive đầy đủ. Vui lòng bấm nút '🔑 Cấp quyền Google Drive' ở phía trên.");
        notify("Vui lòng bấm 'Cấp quyền Google Drive' rồi thử lại.");
      } else {
        setDriveCopyStatus(`❌ Lỗi: ${err?.message || "Không thể kết nối Google Drive."}`);
        appendDriveCopyLog(`❌ Dừng do lỗi: ${err?.message || err}`);
        notify(`Lỗi Google Drive: ${err?.message || "Không thể sao chép."}`);
      }
    } finally {
      driveCopyState.running = false;
      driveCopyState.paused = false;
      driveCopyState.stopRequested = false;
      syncDriveCopyUi();
    }
  }


  function bindEvents() {
    // Google Drive Folder Copier events
    document.getElementById("driveCopyGrantBtn")?.addEventListener("click", () => {
      window.CalendarApi?.loginWithDrive?.(true, "drive");
    });
    document.getElementById("driveCopyStartBtn")?.addEventListener("click", runDriveCopyJob);
    document.getElementById("driveCopyPauseBtn")?.addEventListener("click", () => {
      if (!driveCopyState.running) return;
      driveCopyState.paused = !driveCopyState.paused;
      setDriveCopyStatus(driveCopyState.paused ? "⏸ Đang tạm dừng sao chép..." : "▶ Đang tiếp tục sao chép...");
      appendDriveCopyLog(driveCopyState.paused ? "⏸ Người dùng tạm dừng." : "▶ Tiếp tục sao chép.");
      syncDriveCopyUi();
    });
    document.getElementById("driveCopyStopBtn")?.addEventListener("click", () => {
      if (!driveCopyState.running) return;
      driveCopyState.stopRequested = true;
      driveCopyState.paused = false;
      setDriveCopyStatus("⏹ Đang dừng tiến trình...");
      syncDriveCopyUi();
    });
    document.getElementById("driveCopyClearLogBtn")?.addEventListener("click", () => {
      driveCopyState.logs = [];
      const box = document.getElementById("driveCopyLogBox");
      if (box) box.textContent = "Chưa có nhật ký sao chép.";
    });

  }

  return {
    updateDriveCopyAuthBadge,
    syncDriveCopyUi,
    bindEvents
  };
})();
