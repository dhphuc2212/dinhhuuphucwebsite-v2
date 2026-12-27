window.DhpTrackerManager = (function () {
  const AUTO_SYNC_INTERVAL_MS = 60 * 1000;
  const FOCUS_SYNC_MIN_GAP_MS = 12 * 1000;

  // Strictly in-memory state — synced directly with Cloudflare KV by Google email (no browser storage)
  let items = [];
  let isAuthenticated = false;
  let statusFilter = "active";
  let kindFilter = "all";
  let isSyncing = false;
  let globalListenersBound = false;
  let autoSyncTimer = null;
  let lastSyncAtMs = 0;

  const notify = (msg) => {
    if (window.DhpUtils?.showToast) window.DhpUtils.showToast(msg);
    else if (typeof window.showToast === "function") window.showToast(msg);
  };

  function updateAutoSyncStatus(state = "idle") {
    const el = document.getElementById("trackerAutoSyncStatus");
    if (!el) return;
    if (!isAuthenticated) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    if (state === "syncing") {
      el.textContent = "🔄 Đang tự đồng bộ KV & Calendar...";
      return;
    }
    if (lastSyncAtMs > 0) {
      const timeStr = new Date(lastSyncAtMs).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
      el.textContent = `🟢 Tự đồng bộ mỗi 60s • Cập nhật ${timeStr}`;
    } else {
      el.textContent = "🟢 Tự đồng bộ mỗi 60s";
    }
  }

  function render() {
    window.DhpTrackerUI?.renderList?.({
      items,
      isAuthenticated,
      statusFilter,
      kindFilter,
      handlers: { onAction: handleItemAction }
    });
    updateAutoSyncStatus(isSyncing ? "syncing" : "idle");
  }

  function refreshMainCalendarSilently() {
    if (typeof window.GoogleCalendarManager?.loadEvents === "function") {
      window.GoogleCalendarManager.loadEvents({ skipRefresh: true }).catch(() => {});
    }
  }

  function canRunBackgroundSync() {
    if (!isAuthenticated || isSyncing) return false;
    if (document.visibilityState !== "visible") return false;
    if (!document.getElementById("subscriptionTrackerSection")) return false;
    // Pause background DOM refresh while user is editing inside a modal
    if (document.getElementById("dhpTrackerItemModal") || document.getElementById("dhpTrackerPoModal")) {
      return false;
    }
    return true;
  }

  function stopAutoSyncTimer() {
    if (autoSyncTimer) {
      clearInterval(autoSyncTimer);
      autoSyncTimer = null;
    }
  }

  function ensureAutoSyncTimer() {
    stopAutoSyncTimer();
    if (!isAuthenticated) return;
    autoSyncTimer = setInterval(() => {
      if (canRunBackgroundSync()) {
        syncWithCalendar({ silent: true, pullKv: true });
      }
    }, AUTO_SYNC_INTERVAL_MS);
  }

  async function fetchFromKv({ autoReconcile = true } = {}) {
    try {
      const res = await window.DhpTrackerApi.list();
      isAuthenticated = Boolean(res && res.authenticated);
      items = Array.isArray(res?.items) ? res.items : [];
      if (isAuthenticated) {
        lastSyncAtMs = Date.now();
        ensureAutoSyncTimer();
      } else {
        stopAutoSyncTimer();
      }
      render();

      if (isAuthenticated && autoReconcile && items.length > 0) {
        await syncWithCalendar({ silent: true, pullKv: false });
      }
    } catch {
      isAuthenticated = false;
      items = [];
      stopAutoSyncTimer();
      render();
    }
  }

  async function syncWithCalendar({ silent = false, pullKv = true } = {}) {
    if (isSyncing || !isAuthenticated) return;
    isSyncing = true;
    updateAutoSyncStatus("syncing");

    const syncBtn = document.getElementById("trackerSyncCalBtn");
    if (syncBtn && !silent) {
      syncBtn.disabled = true;
      syncBtn.textContent = "Đang đồng bộ...";
    }

    try {
      let kvChanged = false;
      if (pullKv) {
        const kvLatest = await window.DhpTrackerApi.list();
        if (kvLatest?.authenticated === false) {
          isAuthenticated = false;
          items = [];
          stopAutoSyncTimer();
          render();
          return;
        }
        if (kvLatest && Array.isArray(kvLatest.items)) {
          const prevSig = JSON.stringify(items);
          const nextSig = JSON.stringify(kvLatest.items);
          if (prevSig !== nextSig) {
            items = kvLatest.items;
            kvChanged = true;
          }
        }
      }

      const Cal = window.DhpTrackerCalendar;
      const result = await Cal.reconcileFromCalendar(items);
      lastSyncAtMs = Date.now();

      if (!result.ok) {
        if (kvChanged) render();
        if (!silent) notify("Chưa thể kết nối Google Calendar (hãy thử làm mới phiên đăng nhập).");
        return;
      }

      if (result.updates.length > 0) {
        const kvRes = await window.DhpTrackerApi.syncBatch(result.updates);
        if (kvRes?.ok && Array.isArray(kvRes.items)) {
          items = kvRes.items;
        }
        render();
        refreshMainCalendarSilently();
        const msgs = [];
        if (result.modifiedCount > 0) msgs.push(`cập nhật ${result.modifiedCount} mục từ Calendar`);
        if (result.unlinkedCount > 0) msgs.push(`${result.unlinkedCount} mục mất liên kết Calendar`);
        notify(`🔄 Đồng bộ 2 chiều xong: ${msgs.join(", ")}.`);
      } else {
        if (kvChanged) render();
        else updateAutoSyncStatus("idle");
        if (!silent) {
          notify("✅ Đã đồng bộ xong với Cloudflare KV & Google Calendar.");
        }
      }
    } catch {
      if (!silent) notify("Lỗi đồng bộ 2 chiều với Google Calendar.");
    } finally {
      isSyncing = false;
      updateAutoSyncStatus("idle");
      if (syncBtn && !silent) {
        syncBtn.disabled = false;
        syncBtn.textContent = "🔄 Đồng bộ ngay";
      }
    }
  }

  async function saveItem(payload, existingItem = null) {
    const Api = window.DhpTrackerApi;
    const Cal = window.DhpTrackerCalendar;

    try {
      if (!existingItem) {
        // 1) Create in Cloudflare KV first to obtain stable trk_* ID
        const createdRes = await Api.create({
          ...payload,
          status: "active",
          calendarSyncStatus: payload.syncCalendar ? "pending" : "disabled"
        });
        if (!createdRes?.ok || !createdRes.item) {
          notify(createdRes?.error || "Không thể lưu mục mới lên Cloudflare KV.");
          return false;
        }

        let item = createdRes.item;
        // 2) Push to Google Calendar with private tracker tag
        if (item.syncCalendar) {
          const calRes = await Cal.upsertCalendarEvent(item);
          if (calRes.ok) {
            const upd = await Api.update(item.id, calRes);
            if (upd?.ok && upd.item) item = upd.item;
          }
        }

        items = [item, ...items.filter((x) => x.id !== item.id)];
        statusFilter = "active";
        syncTabButtons();
        render();
        refreshMainCalendarSilently();
        notify(
          item.calendarSyncStatus === "synced"
            ? `✅ Đã lưu "${item.name}" vào KV & đồng bộ Google Calendar!`
            : `✅ Đã lưu "${item.name}" vào Cloudflare KV!`
        );
        return true;
      }

      // Edit existing item
      let nextPatch = { ...payload };
      if (existingItem.status === "active") {
        if (payload.syncCalendar) {
          const calRes = await Cal.upsertCalendarEvent({ ...existingItem, ...payload });
          if (calRes.ok) {
            nextPatch = { ...nextPatch, ...calRes };
          }
        } else if (existingItem.calendarEventId) {
          await Cal.deleteCalendarEvent(existingItem.calendarEventId);
          nextPatch = {
            ...nextPatch,
            calendarEventId: "",
            calendarEtag: "",
            calendarUpdatedAt: "",
            calendarSyncStatus: "disabled"
          };
        }
      }

      const updRes = await Api.update(existingItem.id, nextPatch);
      if (!updRes?.ok || !updRes.item) {
        notify(updRes?.error || "Không thể cập nhật mục trên Cloudflare KV.");
        return false;
      }

      items = items.map((x) => (x.id === existingItem.id ? updRes.item : x));
      render();
      refreshMainCalendarSilently();
      notify(`✅ Đã cập nhật "${updRes.item.name}".`);
      return true;
    } catch {
      notify("Lỗi kết nối khi lưu mục theo dõi.");
      return false;
    }
  }

  async function savePoBatch(selectedDrafts = []) {
    const Api = window.DhpTrackerApi;
    const Cal = window.DhpTrackerCalendar;
    try {
      const batchRes = await Api.createBatch(
        selectedDrafts.map((d) => ({
          ...d,
          status: "active",
          remindDaysBefore: 3,
          calendarSyncStatus: d.syncCalendar ? "pending" : "disabled"
        }))
      );
      if (!batchRes?.ok || !Array.isArray(batchRes.items)) {
        notify(batchRes?.error || "Không thể lưu các mốc PO vào Cloudflare KV.");
        return false;
      }

      const calSyncPatches = [];
      let syncedCount = 0;
      for (const created of batchRes.items) {
        if (!created.syncCalendar) continue;
        const calRes = await Cal.upsertCalendarEvent(created);
        if (calRes.ok) {
          syncedCount++;
          calSyncPatches.push({ id: created.id, ...calRes });
        }
      }

      if (calSyncPatches.length > 0) {
        const syncedKv = await Api.syncBatch(calSyncPatches);
        if (syncedKv?.ok && Array.isArray(syncedKv.items)) {
          items = syncedKv.items;
        } else {
          await fetchFromKv({ autoReconcile: false });
        }
      } else {
        await fetchFromKv({ autoReconcile: false });
      }

      statusFilter = "active";
      syncTabButtons();
      render();
      refreshMainCalendarSilently();
      notify(`✅ Đã lưu ${batchRes.items.length} mốc PO vào KV & đặt nhắc trước 3 ngày (${syncedCount} sự kiện Calendar)!`);
      return true;
    } catch {
      notify("Lỗi khi lưu các mốc PO.");
      return false;
    }
  }

  async function handleItemAction(action, id) {
    const item = items.find((x) => x.id === id);
    if (!item) return;

    const Api = window.DhpTrackerApi;
    const Cal = window.DhpTrackerCalendar;

    if (action === "edit") {
      window.DhpTrackerUI.openItemModal({ item, onSave: saveItem });
      return;
    }

    if (action === "relink") {
      const calRes = await Cal.upsertCalendarEvent({ ...item, calendarEventId: "" });
      if (!calRes.ok) {
        notify("Không tạo lại được sự kiện trên Google Calendar.");
        return;
      }
      const upd = await Api.update(item.id, { ...calRes, syncCalendar: true });
      if (upd?.ok && upd.item) {
        items = items.map((x) => (x.id === item.id ? upd.item : x));
        render();
        refreshMainCalendarSilently();
        notify(`📅 Đã tạo lại liên kết Calendar cho "${item.name}".`);
      }
      return;
    }

    if (action === "toggle-status") {
      const nextStatus = item.status === "archived" ? "active" : "archived";
      let patch = { status: nextStatus };

      if (nextStatus === "archived") {
        // Archive -> remove future Calendar event so it stops reminding
        if (item.calendarEventId) {
          await Cal.deleteCalendarEvent(item.calendarEventId);
        }
        patch = {
          ...patch,
          calendarEventId: "",
          calendarEtag: "",
          calendarUpdatedAt: "",
          calendarSyncStatus: item.syncCalendar ? "pending" : "disabled"
        };
      } else if (item.syncCalendar) {
        // Restore -> recreate Calendar event
        const calRes = await Cal.upsertCalendarEvent({ ...item, status: "active", calendarEventId: "" });
        if (calRes.ok) patch = { ...patch, ...calRes };
      }

      const upd = await Api.update(item.id, patch);
      if (upd?.ok && upd.item) {
        items = items.map((x) => (x.id === item.id ? upd.item : x));
        render();
        refreshMainCalendarSilently();
        notify(
          nextStatus === "archived"
            ? `📦 Đã lưu trữ "${item.name}" và gỡ nhắc trên Calendar.`
            : `✅ Đã khôi phục "${item.name}" và đồng bộ lại Calendar.`
        );
      }
      return;
    }

    if (action === "delete") {
      if (!window.confirm(`Xóa vĩnh viễn "${item.name}" khỏi danh sách và Google Calendar?`)) return;
      if (item.calendarEventId) {
        await Cal.deleteCalendarEvent(item.calendarEventId);
      }
      const delRes = await Api.remove(item.id);
      if (delRes?.ok) {
        items = items.filter((x) => x.id !== item.id);
        render();
        refreshMainCalendarSilently();
        notify(`🗑️ Đã xóa "${item.name}".`);
      }
    }
  }

  function syncTabButtons() {
    document.querySelectorAll("[data-tracker-status]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.trackerStatus === statusFilter);
    });
    document.querySelectorAll("[data-tracker-kind]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.trackerKind === kindFilter);
    });
  }

  function bindSectionEvents() {
    if (!document.getElementById("subscriptionTrackerSection")) return;

    document.getElementById("trackerAddBtn")?.addEventListener("click", () => {
      window.DhpTrackerUI.openItemModal({ onSave: saveItem });
    });

    document.getElementById("trackerPoAiBtn")?.addEventListener("click", () => {
      window.DhpTrackerUI.openPoAiModal({ onConfirmSave: savePoBatch, notify });
    });

    document.getElementById("trackerSyncCalBtn")?.addEventListener("click", () => {
      syncWithCalendar({ silent: false });
    });

    document.querySelectorAll("[data-tracker-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        statusFilter = btn.dataset.trackerStatus || "active";
        syncTabButtons();
        render();
      });
    });

    document.querySelectorAll("[data-tracker-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        kindFilter = btn.dataset.trackerKind || "all";
        syncTabButtons();
        render();
      });
    });

    if (!globalListenersBound) {
      globalListenersBound = true;
      window.addEventListener("dhp:auth-updated", (e) => {
        const loggedIn = Boolean(e?.detail?.isLoggedIn);
        if (!loggedIn) {
          isAuthenticated = false;
          items = [];
          lastSyncAtMs = 0;
          stopAutoSyncTimer();
          render();
        } else if (document.getElementById("subscriptionTrackerSection")) {
          fetchFromKv({ autoReconcile: true });
        }
      });

      const maybeSyncOnReturn = () => {
        if (!canRunBackgroundSync()) return;
        if (Date.now() - lastSyncAtMs >= FOCUS_SYNC_MIN_GAP_MS) {
          syncWithCalendar({ silent: true, pullKv: true });
        }
      };

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") maybeSyncOnReturn();
      });
      window.addEventListener("focus", maybeSyncOnReturn);
    }

    syncTabButtons();
    fetchFromKv({ autoReconcile: true });
  }

  return {
    bindSectionEvents,
    fetchFromKv,
    syncWithCalendar
  };
})();
