window.GoogleCalendarManager = (function () {
  const H = window.CalendarHelpers;
  const Api = window.CalendarApi;
  const TasksApi = window.GoogleTasksApi;
  const Renderer = window.CalendarRenderer;
  const AiBridge = window.CalendarAiBridge;

  let selectedDateStr = H.getTodayStr();
  let hideBirthdays = true;
  let sortCategoryFilter = "ALL";
  let cachedEvents = [];
  let cachedTasks = [];
  let editingEventId = null;
  let editingTaskId = null;
  let manualCreateDraft = null;
  let liveTickTimer = null;

  function readJsonStorage(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  let checklistState = readJsonStorage("dhp_gcal_tasks");
  let eventDoneState = readJsonStorage("dhp_gcal_done");
  let eventCategoryState = readJsonStorage("dhp_gcal_category");

  function notify(msg) {
    if (typeof window.showToast === "function") window.showToast(msg);
  }

  function saveChecklist() {
    try { localStorage.setItem("dhp_gcal_tasks", JSON.stringify(checklistState)); } catch {}
  }

  function saveDoneState() {
    try { localStorage.setItem("dhp_gcal_done", JSON.stringify(eventDoneState)); } catch {}
  }

  function saveCategoryState() {
    try { localStorage.setItem("dhp_gcal_category", JSON.stringify(eventCategoryState)); } catch {}
  }

  function normalizeTitle(raw = "") {
    return H.normalizeEventTitle ? H.normalizeEventTitle(raw) : String(raw || "").trim().toLowerCase();
  }

  function waitForCalendarContainer(maxWaitMs = 1500) {
    return new Promise((resolve) => {
      const existing = document.getElementById("calendarEventsContainer");
      if (existing) return resolve(existing);
      const start = Date.now();
      const obs = new MutationObserver(() => {
        const el = document.getElementById("calendarEventsContainer");
        if (el) {
          obs.disconnect();
          resolve(el);
        } else if (Date.now() - start >= maxWaitMs) {
          obs.disconnect();
          resolve(null);
        }
      });
      obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
      setTimeout(() => {
        obs.disconnect();
        resolve(document.getElementById("calendarEventsContainer"));
      }, maxWaitMs);
    });
  }

  function getInitials(name, email) {
    const src = (name || email || "U").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }

  function renderAvatarHtml(picture, name, email, size = 24) {
    if (picture) {
      return `<img src="${H.escapeHtml(picture)}" alt="${H.escapeHtml(name || "Avatar")}" class="dhp-user-avatar" style="width:${size}px;height:${size}px;" referrerpolicy="no-referrer" />`;
    }
    return `<span class="dhp-user-avatar-fallback" style="width:${size}px;height:${size}px;">${H.escapeHtml(
      getInitials(name, email)
    )}</span>`;
  }

  function openAccountModal() {
    const { isLoggedIn, userEmail, userName, userPicture, userProfile, expiresAtMs } = Api.getAuthState();
    if (!isLoggedIn) {
      login();
      return;
    }

    document.getElementById("dhpAccountModal")?.remove();

    const displayName = userName || (userEmail ? userEmail.split("@")[0] : "Tài khoản Google");
    const expDate = expiresAtMs ? new Date(expiresAtMs).toLocaleDateString("vi-VN") : "60 ngày";
    const p = userProfile || {};

    const modal = document.createElement("div");
    modal.id = "dhpAccountModal";
    modal.className = "modal-backdrop";
    modal.innerHTML = `
      <div class="modal-card dhp-account-modal-card" role="dialog" aria-modal="true" style="max-width:460px;text-align:left;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <span class="modal-badge" style="background:rgba(16,185,129,0.12);color:#10b981;border:1px solid rgba(16,185,129,0.28);">GOOGLE ACCOUNT</span>
          <button type="button" id="closeAccountModalTop" class="btn btn-outline btn-sm">✕</button>
        </div>

        <div style="display:flex;align-items:center;gap:14px;padding:14px;border-radius:14px;background:#18181b;border:1px solid #27272a;margin-bottom:16px;">
          ${renderAvatarHtml(userPicture, displayName, userEmail, 58)}
          <div style="min-width:0;flex:1;">
            <div style="font-size:1.08rem;font-weight:800;color:#fafafa;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              ${H.escapeHtml(displayName)}
            </div>
            <div style="font-size:0.84rem;color:#10b981;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              ${H.escapeHtml(userEmail)}
            </div>
            <div style="font-size:0.75rem;color:#a1a1aa;margin-top:3px;">
              Duy trì đăng nhập tới: ${H.escapeHtml(expDate)}
            </div>
          </div>
        </div>

        <form id="dhpAccountProfileForm" style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:0.78rem;font-weight:700;color:#a1a1aa;letter-spacing:0.04em;">THÔNG TIN CÁ NHÂN BỔ SUNG</div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label style="display:block;font-size:0.76rem;color:#a1a1aa;margin-bottom:4px;">Ngày sinh</label>
              <input type="date" id="accBirthdayInput" value="${H.escapeHtml(p.birthday || "")}" style="width:100%;padding:8px 10px;border-radius:10px;" />
            </div>
            <div>
              <label style="display:block;font-size:0.76rem;color:#a1a1aa;margin-bottom:4px;">Giới tính</label>
              <select id="accGenderInput" style="width:100%;padding:8px 10px;border-radius:10px;">
                <option value="" ${!p.gender ? "selected" : ""}>Chưa chọn</option>
                <option value="Nam" ${p.gender === "Nam" ? "selected" : ""}>Nam</option>
                <option value="Nữ" ${p.gender === "Nữ" ? "selected" : ""}>Nữ</option>
                <option value="Khác" ${p.gender === "Khác" ? "selected" : ""}>Khác</option>
              </select>
            </div>
          </div>

          <div>
            <label style="display:block;font-size:0.76rem;color:#a1a1aa;margin-bottom:4px;">Số điện thoại</label>
            <input type="tel" id="accPhoneInput" placeholder="Ví dụ: 09xx xxx xxx" value="${H.escapeHtml(p.phone || "")}" style="width:100%;padding:8px 10px;border-radius:10px;" />
          </div>

          <div>
            <label style="display:block;font-size:0.76rem;color:#a1a1aa;margin-bottom:4px;">Ghi chú / Giới thiệu ngắn</label>
            <textarea id="accBioInput" rows="2" placeholder="Nhập ghi chú cá nhân..." style="width:100%;padding:8px 10px;border-radius:10px;">${H.escapeHtml(p.bio || "")}</textarea>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap;">
            <button type="button" id="modalLogoutBtn" class="btn btn-outline btn-sm" style="color:#fb7185;border-color:rgba(244,63,94,0.35);">🚪 Đăng xuất</button>
            <div style="display:flex;gap:8px;margin-left:auto;">
              <button type="button" id="closeAccountModalBottom" class="btn btn-outline btn-sm">Đóng</button>
              <button type="submit" id="saveAccountProfileBtn" class="btn btn-primary btn-sm">Lưu thông tin</button>
            </div>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);

    const closeModal = () => modal.remove();
    modal.querySelector("#closeAccountModalTop")?.addEventListener("click", closeModal);
    modal.querySelector("#closeAccountModalBottom")?.addEventListener("click", closeModal);
    modal.querySelector("#modalLogoutBtn")?.addEventListener("click", () => {
      closeModal();
      logout();
    });
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });

    modal.querySelector("#dhpAccountProfileForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const saveBtn = modal.querySelector("#saveAccountProfileBtn");
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Đang lưu...";
      }
      try {
        const payload = {
          birthday: modal.querySelector("#accBirthdayInput")?.value || "",
          gender: modal.querySelector("#accGenderInput")?.value || "",
          phone: modal.querySelector("#accPhoneInput")?.value || "",
          bio: modal.querySelector("#accBioInput")?.value || ""
        };
        const res = await window.DhpApi.request("/api/auth/profile", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          Api.setUserProfile(res.profile || payload);
          notify("✓ Đã lưu thông tin tài khoản!");
          closeModal();
        } else {
          notify(res.error || "Không thể lưu thông tin.");
        }
      } catch {
        notify("Lỗi kết nối máy chủ.");
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = "Lưu thông tin";
        }
      }
    });
  }

  function addOneHour(timeStr = "09:00") {
    const [hStr, mStr] = String(timeStr).split(":");
    const parsedH = Number.parseInt(hStr, 10);
    const parsedM = Number.parseInt(mStr, 10);
    const baseH = Number.isFinite(parsedH) ? parsedH : 9;
    const baseM = Number.isFinite(parsedM) ? parsedM : 0;
    if (baseH >= 23) return "23:59";
    return `${String(baseH + 1).padStart(2, "0")}:${String(baseM).padStart(2, "0")}`;
  }

  function openManualCreate(customStartTime = "", itemType = "event") {
    editingEventId = null;
    editingTaskId = null;
    const typeNorm = itemType === "task" ? "task" : "event";
    if (customStartTime) {
      const normStart = H.normalizeTime(customStartTime, "09:00");
      manualCreateDraft = { date: selectedDateStr, startTime: normStart, endTime: addOneHour(normStart), category: "Công Việc", itemType: typeNorm };
    } else if (selectedDateStr === H.getTodayStr()) {
      const nextHour = Math.min(22, new Date().getHours() + 1);
      const start = `${String(nextHour).padStart(2, "0")}:00`;
      manualCreateDraft = { date: selectedDateStr, startTime: start, endTime: addOneHour(start), category: "Công Việc", itemType: typeNorm };
    } else {
      manualCreateDraft = { date: selectedDateStr, startTime: "09:00", endTime: "10:00", category: "Công Việc", itemType: typeNorm };
    }
    refreshView().then(() => {
      const titleInput = document.querySelector(".manual-title-input");
      if (titleInput) {
        titleInput.focus();
        titleInput.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  function isEventCompleted(ev) {
    if (!ev) return false;
    if (typeof eventDoneState[ev.id] === "boolean") return eventDoneState[ev.id];
    if (ev.extendedProperties?.private?.dhpDone === "1") return true;
    if ((ev.summary || "").startsWith("✅ ")) return true;
    return false;
  }

  function syncUI() {
    const { isLoggedIn, userEmail, userName, userPicture, expiresAtMs } = Api.getAuthState();
    const headerArea = document.getElementById("headerAuthArea");
    const mainNav = document.querySelector(".site-header .main-nav");
    const cardControls = document.getElementById("calendarAuthControls");
    const userBar = document.getElementById("calendarUserBar");
    const emailLabel = document.getElementById("loggedUserEmail");
    const container = document.getElementById("calendarEventsContainer");

    const displayName = userName || (userEmail ? userEmail.split("@")[0] : "Tài khoản Google");

    if (isLoggedIn) {
      if (headerArea) {
        headerArea.innerHTML = `
          <div class="dhp-user-menu-wrap" id="dhpUserMenuWrap">
            <button type="button" id="dhpUserMenuTrigger" class="dhp-header-user-pill" aria-expanded="false" title="Tài khoản Google">
              ${renderAvatarHtml(userPicture, displayName, userEmail, 26)}
              <span class="dhp-header-user-name">${H.escapeHtml(displayName)}</span>
              <span class="dhp-user-caret">▾</span>
            </button>
            <div id="dhpUserDropdown" class="dhp-user-dropdown hidden">
              <div class="dhp-dd-header">
                ${renderAvatarHtml(userPicture, displayName, userEmail, 36)}
                <div class="dhp-dd-meta">
                  <div class="dhp-dd-name">${H.escapeHtml(displayName)}</div>
                  <div class="dhp-dd-email">${H.escapeHtml(userEmail)}</div>
                </div>
              </div>
              <div class="dhp-dd-divider"></div>
              <button type="button" class="dhp-dd-item" data-open-account-modal="1">
                <span>👤</span><span>Hồ sơ & Thông tin cá nhân</span>
              </button>
              <button type="button" id="headerLogoutBtn" class="dhp-dd-item danger">
                <span>🚪</span><span>Đăng xuất</span>
              </button>
            </div>
          </div>`;
      }
      if (cardControls) cardControls.classList.add("hidden");
      if (userBar) userBar.classList.remove("hidden");
      if (emailLabel) {
        const expSuffix = expiresAtMs ? ` • Duy trì tới ${new Date(expiresAtMs).toLocaleDateString("vi-VN")}` : "";
        emailLabel.innerHTML = `${H.escapeHtml(displayName)} (${H.escapeHtml(userEmail)})${H.escapeHtml(expSuffix)}`;
      }
    } else {
      if (headerArea) {
        headerArea.innerHTML = `
          <button type="button" id="googleLoginHeaderBtn" class="btn btn-outline btn-sm hover-arrow">
            <span>Đăng nhập Google</span><span class="arrow">→</span>
          </button>`;
      }
      if (cardControls) cardControls.classList.remove("hidden");
      if (userBar) userBar.classList.add("hidden");
      if (container && !container.querySelector(".dhp-agenda-wrap")) {
        container.innerHTML = `
          <div class="calendar-empty-state">
            Chưa đăng nhập tài khoản Google. Bấm <strong>"Đăng nhập với Google để xem lịch"</strong> để kết nối và hiển thị lịch làm việc của riêng bạn.
          </div>`;
      }
    }

    if (mainNav) {
      mainNav.querySelector("#mobileDrawerAccountCard")?.remove();
      if (window.innerWidth <= 768) {
        const card = document.createElement("div");
        card.id = "mobileDrawerAccountCard";
        card.className = "mobile-drawer-account-card";
        card.innerHTML = isLoggedIn
          ? `<button type="button" class="mobile-acc-info-btn" data-open-account-modal="1">
               ${renderAvatarHtml(userPicture, displayName, userEmail, 40)}
               <div class="mobile-acc-meta">
                 <div class="mobile-acc-name">${H.escapeHtml(displayName)}</div>
                 <div class="mobile-acc-email">${H.escapeHtml(userEmail)}</div>
               </div>
               <span class="mobile-acc-arrow">Hồ sơ →</span>
             </button>`
          : `<button type="button" id="googleLoginDrawerBtn" class="btn btn-primary btn-sm" style="width:100%;justify-content:center;">
               Đăng nhập Google để đồng bộ
             </button>`;
        mainNav.insertBefore(card, mainNav.firstChild);
      }
    }
  }

  async function refreshView() {
    await Renderer.renderAgenda({
      selectedDateStr,
      hideBirthdays,
      sortCategoryFilter,
      cachedEvents,
      cachedTasks,
      editingEventId,
      editingTaskId,
      manualCreateDraft,
      checklistState,
      eventCategoryState,
      isEventCompleted
    });
  }

  function startLiveClock() {
    if (liveTickTimer) clearInterval(liveTickTimer);
    liveTickTimer = setInterval(() => {
      const realToday = H.getTodayStr();
      if (selectedDateStr < realToday && !editingEventId && !editingTaskId && !manualCreateDraft) {
        selectedDateStr = realToday;
        loadEvents({ skipRefresh: true });
        return;
      }
      if (selectedDateStr === realToday && (cachedEvents.length > 0 || cachedTasks.length > 0) && !editingEventId && !editingTaskId && !manualCreateDraft) {
        refreshView();
      }
    }, 60000);
  }

  async function loadEvents({ skipRefresh = false, manualCarryOver = false } = {}) {
    const container = (await waitForCalendarContainer(1500)) || document.getElementById("calendarEventsContainer");
    if (!container) return;

    const authBefore = Api.getAuthState();
    if (!authBefore.accessToken && !skipRefresh) {
      await Api.refreshSession({
        onStateChange: () => {
          syncUI();
        }
      });
    }

    const authNow = Api.getAuthState();
    if (!authNow.accessToken) {
      if (authNow.isLoggedIn) {
        container.innerHTML = `<div class="calendar-empty-state">Đang khôi phục phiên Google Calendar & Tasks...</div>`;
      } else if (manualCarryOver) {
        notify("Vui lòng đăng nhập Google trước khi kiểm tra Task.");
      }
      return;
    }

    container.innerHTML = `<div class="calendar-empty-state">Đang tải lịch & Task ngày ${H.escapeHtml(
      H.formatDisplayDate(selectedDateStr)
    )}...</div>`;

    try {
      const [evRes, taskRes] = await Promise.all([
        Api.fetchEventsForDate(selectedDateStr),
        TasksApi?.fetchTasksForDate ? TasksApi.fetchTasksForDate(selectedDateStr) : Promise.resolve({ ok: true, items: [] })
      ]);

      if (!evRes.ok && evRes.status === 401) {
        await logout();
        notify("Phiên đăng nhập Google đã hết hạn, vui lòng đăng nhập lại.");
        return;
      }

      cachedEvents = evRes.items || [];
      cachedTasks = taskRes.ok ? taskRes.items || [] : [];

      if (!taskRes.ok && taskRes.status === 403 && manualCarryOver) {
        notify("Hãy đăng xuất và đăng nhập lại Google để cấp quyền Google Tasks.");
      } else if (manualCarryOver) {
        const pending = cachedTasks.filter((t) => t.status !== "completed").length;
        notify(
          pending > 0
            ? `⏰ Đang có ${pending} Task chưa hoàn thành được giữ hiển thị để tránh bị trôi.`
            : "Không có Task nào chưa hoàn thành cần nhắc."
        );
      }

      await refreshView();
      startLiveClock();
    } catch {
      container.innerHTML = `<div class="calendar-empty-state">Không thể tải dữ liệu lúc này. Bạn thử bấm Làm mới lịch nhé.</div>`;
    }
  }

  async function createTaskItem({ title, date, notes = "", category = "Công Việc" }) {
    if (!TasksApi?.createTask) {
      notify("Chưa tải module Google Tasks.");
      return false;
    }
    const startDate = date || selectedDateStr || H.getTodayStr();
    const cleanTitle = String(title || "Công việc cần xử lý").replace(/^✅\s*/, "").trim();
    const normNew = normalizeTitle(cleanTitle);

    const alreadyTask = cachedTasks.some(
      (t) => t.status !== "completed" && normalizeTitle(t.title || "") === normNew
    );
    if (alreadyTask) {
      manualCreateDraft = null;
      selectedDateStr = startDate;
      await loadEvents({ skipRefresh: true });
      return true;
    }

    const res = await TasksApi.createTask({ title: cleanTitle, date: startDate, notes });
    if (!res.ok) {
      notify(
        res.error?.toLowerCase().includes("insufficient") || res.error?.toLowerCase().includes("scope")
          ? "Thiếu quyền Google Tasks — hãy đăng xuất rồi đăng nhập lại Google."
          : `Lỗi Google Tasks: ${res.error}`
      );
      return false;
    }

    if (res.data?.id && category) {
      eventCategoryState[res.data.id] = category;
      saveCategoryState();
    }

    manualCreateDraft = null;
    selectedDateStr = startDate;
    notify("Đã thêm vào Google Tasks!");
    await loadEvents({ skipRefresh: true });
    return true;
  }

  async function updateTaskItem(taskId, { title, date, notes, category }) {
    if (!TasksApi?.updateTask) return false;
    if (category) {
      eventCategoryState[taskId] = category;
      saveCategoryState();
    }
    const updated = await TasksApi.updateTask(taskId, {
      title: title || "Công việc cần xử lý",
      date: date || selectedDateStr,
      notes: notes ?? ""
    });
    if (!updated) {
      notify("Không thể cập nhật Task trên Google Tasks.");
      return false;
    }
    editingTaskId = null;
    if (date) selectedDateStr = date;
    notify("Đã lưu thay đổi lên Google Tasks!");
    await loadEvents({ skipRefresh: true });
    return true;
  }

  async function toggleTaskDone(taskId, completed) {
    if (!TasksApi?.toggleTaskCompleted) return;
    const updated = await TasksApi.toggleTaskCompleted(taskId, completed);
    if (updated) {
      notify(completed ? "✓ Đã tick hoàn thành trên Google Tasks." : "Đã mở lại Task trên Google Tasks.");
      await loadEvents({ skipRefresh: true });
    } else {
      notify("Không thể cập nhật trạng thái Task.");
    }
  }

  async function deleteTaskSilent(taskId, title = "") {
    if (!taskId || !TasksApi?.deleteTask) return false;
    const ok = await TasksApi.deleteTask(taskId);
    if (ok) {
      delete checklistState[taskId];
      delete eventCategoryState[taskId];
      saveChecklist();
      saveCategoryState();
      if (editingTaskId === taskId) editingTaskId = null;
      notify(`Đã xóa Task "${title || ""}" khỏi Google Tasks.`);
      await loadEvents({ skipRefresh: true });
      return true;
    }
    notify("Không thể xóa Task lúc này.");
    return false;
  }

  async function createEvent(scheduleOrTitle, dateArg, startTimeArg, endTimeArg, descArg) {
    const schedule =
      typeof scheduleOrTitle === "object" && scheduleOrTitle !== null
        ? scheduleOrTitle
        : { title: scheduleOrTitle, date: dateArg, startTime: startTimeArg, endTime: endTimeArg, description: descArg };

    const startDate = schedule.date || selectedDateStr || H.getTodayStr();
    const endDate = schedule.endDate || startDate;
    const startTime = H.normalizeTime(schedule.startTime, "09:00");
    let endTime = H.normalizeTime(schedule.endTime, addOneHour(startTime));
    if (endDate === startDate && endTime <= startTime) {
      endTime = addOneHour(startTime);
    }
    const cleanTitle = (schedule.title || "Lịch làm việc").replace(/^✅\s*/, "").trim();
    const normNew = normalizeTitle(cleanTitle);

    let dayCheckEvents = startDate === selectedDateStr ? cachedEvents : [];
    if (startDate !== selectedDateStr) {
      const checkRes = await Api.fetchEventsForDate(startDate);
      if (checkRes.ok) dayCheckEvents = checkRes.items || [];
    }

    const alreadySame = dayCheckEvents.some((ev) => {
      if (ev.eventType === "birthday") return false;
      if (normalizeTitle(ev.summary || "") !== normNew) return false;
      if (!ev.start?.dateTime) return true;
      const evStart = Renderer.toInputTime(new Date(ev.start.dateTime));
      return evStart === startTime;
    });

    if (alreadySame) {
      manualCreateDraft = null;
      selectedDateStr = startDate;
      await loadEvents({ skipRefresh: true });
      return true;
    }

    const res = await Api.insertEvent({
      summary: cleanTitle,
      description: schedule.description || "",
      start: { dateTime: `${startDate}T${startTime}:00+07:00`, timeZone: "Asia/Ho_Chi_Minh" },
      end: { dateTime: `${endDate}T${endTime}:00+07:00`, timeZone: "Asia/Ho_Chi_Minh" }
    });

    if (!res.ok) {
      notify(`Lỗi Google Calendar: ${res.error}`);
      return false;
    }

    if (res.data?.id && schedule.category) {
      eventCategoryState[res.data.id] = schedule.category;
      saveCategoryState();
    }

    manualCreateDraft = null;
    selectedDateStr = startDate;
    notify("Đã thêm lịch làm việc vào Google Calendar!");
    await loadEvents({ skipRefresh: true });
    return true;
  }

  async function updateEvent(eventId, { title, date, startTime, endTime, description, category }) {
    const startDate = date || selectedDateStr;
    const sTime = H.normalizeTime(startTime, "09:00");
    let eTime = H.normalizeTime(endTime, addOneHour(sTime));
    if (eTime <= sTime) {
      eTime = addOneHour(sTime);
    }

    if (category) {
      eventCategoryState[eventId] = category;
      saveCategoryState();
    }

    const updated = await Api.patchEvent(eventId, {
      summary: title || "Lịch làm việc",
      description: description ?? "",
      start: { dateTime: `${startDate}T${sTime}:00+07:00`, timeZone: "Asia/Ho_Chi_Minh" },
      end: { dateTime: `${startDate}T${eTime}:00+07:00`, timeZone: "Asia/Ho_Chi_Minh" }
    });

    if (!updated) {
      notify("Không thể cập nhật sự kiện trên Google Calendar.");
      return false;
    }

    editingEventId = null;
    selectedDateStr = startDate;
    notify("Đã lưu thay đổi lên Google Calendar!");
    await loadEvents({ skipRefresh: true });
    return true;
  }

  async function toggleEventDone(eventId, isDone) {
    eventDoneState[eventId] = isDone;
    saveDoneState();

    const ev = cachedEvents.find((item) => item.id === eventId);
    if (ev) {
      const cleanSummary = (ev.summary || "").replace(/^✅\s*/, "");
      ev.summary = isDone ? `✅ ${cleanSummary}` : cleanSummary;
      if (!ev.extendedProperties) ev.extendedProperties = {};
      ev.extendedProperties.private = { ...(ev.extendedProperties.private || {}), dhpDone: isDone ? "1" : "0" };
      await Api.patchEvent(eventId, {
        summary: ev.summary,
        extendedProperties: { private: { dhpDone: isDone ? "1" : "0" } }
      });
    }

    notify(isDone ? "Đã đánh dấu hoàn thành công việc." : "Đã chuyển về chưa hoàn thành.");
    await refreshView();
  }

  async function deleteEventSilent(eventId, title = "") {
    if (!eventId) return false;
    const res = await Api.removeEvent(eventId);
    if (res.ok) {
      delete checklistState[eventId];
      delete eventDoneState[eventId];
      delete eventCategoryState[eventId];
      saveChecklist();
      saveDoneState();
      saveCategoryState();
      if (editingEventId === eventId) editingEventId = null;
      notify(`Đã xóa "${title || "lịch trình"}" khỏi Google Calendar.`);
      await loadEvents({ skipRefresh: true });
      return true;
    }
    notify(
      res.error.toLowerCase().includes("birthday") || res.status === 403
        ? "Không thể xóa sự kiện sinh nhật đồng bộ tự động từ Danh bạ Google."
        : `Không thể xóa lịch trình (${res.status}).`
    );
    return false;
  }

  async function deleteEvent(eventId, title = "") {
    if (!window.confirm(`Xóa lịch trình "${title || "này"}" khỏi Google Calendar?`)) return false;
    return deleteEventSilent(eventId, title);
  }

  async function logout() {
    if (liveTickTimer) clearInterval(liveTickTimer);
    cachedEvents = [];
    cachedTasks = [];
    editingEventId = null;
    editingTaskId = null;
    manualCreateDraft = null;
    await Api.logout();
    syncUI();
    notify("Đã đăng xuất Google.");
  }

  function login() {
    Api.login(true);
  }

  document.addEventListener("click", (e) => {
    const menuTrigger = e.target.closest("#dhpUserMenuTrigger");
    if (menuTrigger) {
      e.preventDefault();
      e.stopPropagation();
      const dd = document.getElementById("dhpUserDropdown");
      if (dd) {
        const isOpen = !dd.classList.contains("hidden");
        dd.classList.toggle("hidden", isOpen);
        menuTrigger.setAttribute("aria-expanded", isOpen ? "false" : "true");
      }
      return;
    }

    if (!e.target.closest("#dhpUserMenuWrap")) {
      document.getElementById("dhpUserDropdown")?.classList.add("hidden");
      document.getElementById("dhpUserMenuTrigger")?.setAttribute("aria-expanded", "false");
    }

    if (e.target.closest("#googleLoginHeaderBtn, #googleLoginCardBtn, #googleLoginDrawerBtn")) {
      e.preventDefault();
      login();
      return;
    }
    if (e.target.closest("[data-open-account-modal]")) {
      e.preventDefault();
      document.getElementById("dhpUserDropdown")?.classList.add("hidden");
      document.querySelector(".site-header .main-nav")?.classList.remove("is-mobile-open");
      document.getElementById("mobileNavBackdrop")?.classList.remove("show");
      document.getElementById("mobileMenuToggleBtn")?.classList.remove("is-active");
      document.body.classList.remove("mobile-menu-locked");
      openAccountModal();
      return;
    }
    if (e.target.closest("#headerLogoutBtn, #googleLogoutBtn")) {
      e.preventDefault();
      document.getElementById("dhpUserDropdown")?.classList.add("hidden");
      logout();
      return;
    }
    if (e.target.closest("#refreshCalendarBtn")) { e.preventDefault(); loadEvents(); return; }
    if (e.target.closest("#calCarryOverBtn")) { e.preventDefault(); loadEvents({ manualCarryOver: true }); return; }

    if (e.target.closest("#calPrevDayBtn")) { editingEventId = null; editingTaskId = null; manualCreateDraft = null; selectedDateStr = H.shiftDateStr(selectedDateStr, -1); loadEvents(); return; }
    if (e.target.closest("#calNextDayBtn")) { editingEventId = null; editingTaskId = null; manualCreateDraft = null; selectedDateStr = H.shiftDateStr(selectedDateStr, 1); loadEvents(); return; }
    if (e.target.closest("#calTodayBtn")) { editingEventId = null; editingTaskId = null; manualCreateDraft = null; selectedDateStr = H.getTodayStr(); loadEvents(); return; }

    if (e.target.closest("#calOpenManualCreateBtn")) {
      e.preventDefault();
      if (manualCreateDraft && manualCreateDraft.itemType === "event") { manualCreateDraft = null; refreshView(); }
      else openManualCreate("", "event");
      return;
    }
    if (e.target.closest("#calOpenManualTaskBtn, #calOpenManualTaskEmptyBtn")) {
      e.preventDefault();
      if (manualCreateDraft && manualCreateDraft.itemType === "task") { manualCreateDraft = null; refreshView(); }
      else openManualCreate("", "task");
      return;
    }
    if (e.target.closest(".dhp-manual-empty-btn")) { e.preventDefault(); openManualCreate("", "event"); return; }
    if (e.target.closest(".cancel-manual-create-btn")) { e.preventDefault(); manualCreateDraft = null; refreshView(); return; }

    const editTaskBtn = e.target.closest(".dhp-edit-task-btn");
    if (editTaskBtn) {
      e.preventDefault();
      manualCreateDraft = null;
      editingEventId = null;
      editingTaskId = editingTaskId === editTaskBtn.dataset.taskId ? null : editTaskBtn.dataset.taskId;
      refreshView();
      return;
    }
    if (e.target.closest(".cancel-edit-task-btn")) {
      e.preventDefault();
      editingTaskId = null;
      refreshView();
      return;
    }
    const saveEditTaskBtn = e.target.closest(".save-edit-task-btn");
    if (saveEditTaskBtn) {
      e.preventDefault();
      const box = saveEditTaskBtn.closest(".dhp-edit-box");
      if (box) {
        const titleVal = box.querySelector(".edit-task-title-input")?.value.trim();
        if (!titleVal) { notify("Vui lòng nhập tên Task."); return; }
        saveEditTaskBtn.disabled = true;
        saveEditTaskBtn.textContent = "Đang lưu...";
        updateTaskItem(saveEditTaskBtn.dataset.taskId, {
          title: titleVal,
          date: box.querySelector(".edit-task-date-input")?.value || selectedDateStr,
          notes: box.querySelector(".edit-task-notes-input")?.value.trim() || "",
          category: box.querySelector(".edit-task-category-select")?.value || ""
        }).then((ok) => {
          if (!ok) {
            saveEditTaskBtn.disabled = false;
            saveEditTaskBtn.textContent = "Lưu thay đổi Task";
          }
        });
      }
      return;
    }

    if (e.target.closest("#calClearCompletedTasksBtn")) {
      e.preventDefault();
      const doneIds = cachedTasks.filter((t) => t.status === "completed").map((t) => t.id);
      if (doneIds.length === 0) return;
      if (!window.confirm(`Xóa vĩnh viễn ${doneIds.length} Task đã hoàn thành khỏi Google Tasks?`)) return;
      TasksApi.clearCompletedTasks(doneIds).then((cnt) => {
        doneIds.forEach((id) => {
          delete checklistState[id];
          delete eventCategoryState[id];
        });
        saveChecklist();
        saveCategoryState();
        notify(`🧹 Đã dọn ${cnt} Task đã hoàn thành.`);
        loadEvents({ skipRefresh: true });
      });
      return;
    }

    const delTaskBtn = e.target.closest(".dhp-delete-task-btn");
    if (delTaskBtn) {
      e.preventDefault();
      const tTitle = delTaskBtn.dataset.taskTitle || "Task này";
      if (window.confirm(`Xóa Task "${tTitle}" khỏi Google Tasks?`)) {
        deleteTaskSilent(delTaskBtn.dataset.taskId, tTitle);
      }
      return;
    }

    const saveManualBtn = e.target.closest(".save-manual-create-btn");
    if (saveManualBtn) {
      e.preventDefault();
      const box = saveManualBtn.closest("#manualCreateBox");
      const titleVal = box?.querySelector(".manual-title-input")?.value.trim();
      if (!titleVal) { notify("Vui lòng nhập tên công việc / sự kiện."); box?.querySelector(".manual-title-input")?.focus(); return; }
      const itemType = box?.querySelector(".manual-type-select")?.value || "event";
      const targetDate = box.querySelector(".manual-date-input")?.value || selectedDateStr;
      const descVal = box.querySelector(".manual-desc-input")?.value.trim() || "";
      const catVal = box.querySelector(".manual-category-select")?.value || "Công Việc";

      saveManualBtn.disabled = true;
      saveManualBtn.textContent = "Đang lưu...";

      const promise =
        itemType === "task"
          ? createTaskItem({ title: titleVal, date: targetDate, notes: descVal, category: catVal })
          : createEvent({
              title: titleVal,
              date: targetDate,
              startTime: box.querySelector(".manual-start-input")?.value || "09:00",
              endTime: box.querySelector(".manual-end-input")?.value || "10:00",
              description: descVal,
              category: catVal
            });

      promise.then((ok) => {
        if (!ok) {
          saveManualBtn.disabled = false;
          saveManualBtn.textContent = itemType === "task" ? "Lưu vào Google Tasks" : "Lưu vào Google Calendar";
        }
      });
      return;
    }

    const editBtn = e.target.closest(".edit-event-btn");
    if (editBtn) { e.preventDefault(); manualCreateDraft = null; editingTaskId = null; editingEventId = editingEventId === editBtn.dataset.eventId ? null : editBtn.dataset.eventId; refreshView(); return; }
    if (e.target.closest(".cancel-edit-btn")) { e.preventDefault(); editingEventId = null; refreshView(); return; }

    const saveEditBtn = e.target.closest(".save-edit-btn");
    if (saveEditBtn) {
      e.preventDefault();
      const box = saveEditBtn.closest(".dhp-edit-box");
      if (box) {
        saveEditBtn.disabled = true;
        saveEditBtn.textContent = "Đang lưu...";
        updateEvent(saveEditBtn.dataset.eventId, {
          title: box.querySelector(".edit-title-input")?.value.trim(),
          date: box.querySelector(".edit-date-input")?.value,
          startTime: box.querySelector(".edit-start-input")?.value,
          endTime: box.querySelector(".edit-end-input")?.value,
          description: box.querySelector(".edit-desc-input")?.value.trim(),
          category: box.querySelector(".edit-category-select")?.value || ""
        }).then((ok) => {
          if (!ok) {
            saveEditBtn.disabled = false;
            saveEditBtn.textContent = "Lưu thay đổi";
          }
        });
      }
      return;
    }

    const cycleCatBtn = e.target.closest(".dhp-cycle-category-btn");
    if (cycleCatBtn) {
      e.preventDefault();
      const evId = cycleCatBtn.dataset.eventId;
      const currentCat = cycleCatBtn.dataset.currentCategory || "Cá nhân";
      const labels = H.AVAILABLE_CATEGORIES.map((c) => c.key);
      const idx = labels.findIndex((l) => l.toLowerCase() === currentCat.toLowerCase());
      const nextCat = labels[(idx + 1) % labels.length];
      eventCategoryState[evId] = nextCat;
      saveCategoryState();
      notify(`Đã đổi nhãn sang: ${nextCat}`);
      refreshView();
      return;
    }

    const delBtn = e.target.closest(".delete-event-btn");
    if (delBtn) { e.preventDefault(); deleteEvent(delBtn.dataset.eventId, delBtn.dataset.eventTitle); return; }

    const quickAddBtn = e.target.closest(".dhp-quick-add-btn");
    if (quickAddBtn) {
      e.preventDefault();
      if (quickAddBtn.dataset.aiPrompt === "1") {
        const chatInput = document.querySelector("#chatInput, #aiChatInput, .chat-input");
        if (chatInput) { chatInput.value = `Đặt lịch ${Renderer.formatIsoToDmy(selectedDateStr)} lúc 09:00: `; chatInput.focus(); chatInput.scrollIntoView({ behavior: "smooth", block: "center" }); }
      } else {
        openManualCreate(quickAddBtn.dataset.quickTime || "09:00", "event");
      }
      return;
    }

    const addSubtaskBtn = e.target.closest(".dhp-add-subtask");
    if (addSubtaskBtn) {
      const evId = addSubtaskBtn.dataset.eventId;
      const text = window.prompt("Nhập đầu việc nhỏ cần chuẩn bị:");
      if (text && text.trim()) {
        if (!checklistState[evId]) checklistState[evId] = [];
        checklistState[evId].push({ text: text.trim(), done: false });
        saveChecklist();
        refreshView();
      }
      return;
    }

    const editSubtaskBtn = e.target.closest(".dhp-edit-subtask-btn");
    if (editSubtaskBtn) {
      e.preventDefault();
      const evId = editSubtaskBtn.dataset.eventId;
      const idx = Number(editSubtaskBtn.dataset.taskIdx);
      const item = checklistState[evId]?.[idx];
      if (!item) return;
      const updatedText = window.prompt("Chỉnh sửa đầu việc:", item.text || "");
      if (updatedText !== null && updatedText.trim()) {
        item.text = updatedText.trim();
        saveChecklist();
        notify("Đã cập nhật đầu việc.");
        refreshView();
      }
      return;
    }

    const delSubtaskBtn = e.target.closest(".dhp-del-subtask-btn");
    if (delSubtaskBtn) {
      e.preventDefault();
      const evId = delSubtaskBtn.dataset.eventId;
      const idx = Number(delSubtaskBtn.dataset.taskIdx);
      if (!checklistState[evId]?.[idx]) return;
      checklistState[evId].splice(idx, 1);
      if (checklistState[evId].length === 0) delete checklistState[evId];
      saveChecklist();
      notify("Đã xóa đầu việc.");
      refreshView();
      return;
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.classList.contains("manual-type-select")) {
      const box = e.target.closest("#manualCreateBox");
      const isTask = e.target.value === "task";
      const timeRow = box?.querySelector(".manual-time-row");
      const saveBtn = box?.querySelector(".save-manual-create-btn");
      if (timeRow) timeRow.style.display = isTask ? "none" : "";
      if (saveBtn) saveBtn.textContent = isTask ? "Lưu vào Google Tasks" : "Lưu vào Google Calendar";
      return;
    }
    if (e.target.id === "calSortCategorySelect") {
      sortCategoryFilter = e.target.value || "ALL";
      refreshView();
      return;
    }
    if (e.target.id === "calDatePickerInput" && e.target.value) { editingEventId = null; editingTaskId = null; manualCreateDraft = null; selectedDateStr = e.target.value; loadEvents(); return; }
    if (e.target.id === "calHideBirthdayToggle") { hideBirthdays = Boolean(e.target.checked); refreshView(); return; }
    if (e.target.classList.contains("dhp-gcal-task-done-cb")) { toggleTaskDone(e.target.dataset.taskId, Boolean(e.target.checked)); return; }
    if (e.target.classList.contains("dhp-event-done-cb")) { toggleEventDone(e.target.dataset.eventId, Boolean(e.target.checked)); return; }
    if (e.target.classList.contains("dhp-task-checkbox")) {
      const evId = e.target.dataset.eventId;
      const idx = Number(e.target.dataset.taskIdx);
      if (checklistState[evId]?.[idx]) { checklistState[evId][idx].done = Boolean(e.target.checked); saveChecklist(); refreshView(); }
    }
  });

  async function bindSectionEvents() {
    syncUI();
    const state = Api.getAuthState();
    if (state.accessToken) {
      await loadEvents({ skipRefresh: true });
      return;
    }
    const token = await Api.refreshSession({
      onStateChange: () => {
        syncUI();
      }
    });
    if (token) {
      await loadEvents({ skipRefresh: true });
    }
  }

  function bootAuth() {
    syncUI();
    const st = Api.getAuthState();
    if (!st.accessToken) {
      Api.refreshSession({
        onStateChange: (loggedIn) => {
          syncUI();
          if (loggedIn && document.getElementById("calendarEventsContainer")) {
            loadEvents({ skipRefresh: true });
          }
        }
      });
    }
  }

  Api.handleRedirectParams(notify);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAuth);
  } else {
    bootAuth();
  }

  return {
    login,
    logout,
    syncUI,
    openAccountModal,
    loadEvents,
    createEvent,
    createTaskItem,
    updateTaskItem,
    updateEvent,
    toggleEventDone,
    toggleTaskDone,
    deleteEvent,
    deleteTaskSilent,
    executeAiAction: (schedule) =>
      AiBridge.executeAiAction(schedule, {
        createEvent,
        updateEvent,
        toggleEventDone,
        deleteEventSilent,
        loadEvents,
        notify,
        getSelectedDate: () => selectedDateStr,
        getCachedEvents: () => cachedEvents,
        getCachedTasks: () => cachedTasks,
        taskActions: { createTaskItem, updateTaskItem, toggleTaskDone, deleteTaskSilent },
        selectAndLoadDate: async (d) => { selectedDateStr = d; await loadEvents(); }
      }),
    bindSectionEvents
  };
})();
