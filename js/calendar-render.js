window.CalendarRenderer = (function () {
  const H = window.CalendarHelpers;
  const TasksApi = window.GoogleTasksApi;

  function toInputTime(dateObj) {
    return `${String(dateObj.getHours()).padStart(2, "0")}:${String(dateObj.getMinutes()).padStart(2, "0")}`;
  }

  function toInputDate(dateObj) {
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(
      dateObj.getDate()
    ).padStart(2, "0")}`;
  }

  function formatIsoToDmy(isoStr = "") {
    const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : isoStr;
  }

  function renderCategorySelect(clsName, selectedValue = "Công Việc") {
    const options = H.AVAILABLE_CATEGORIES.map((c) => {
      const sel = c.key.toLowerCase() === String(selectedValue || "").toLowerCase() ? "selected" : "";
      return `<option value="${H.escapeHtml(c.key)}" ${sel}>${H.escapeHtml(c.key)}</option>`;
    }).join("");
    return `<select class="dhp-edit-input ${clsName}">${options}</select>`;
  }

  function renderManualCreateBox(manualCreateDraft, selectedDateStr) {
    if (!manualCreateDraft) return "";
    const draftDate = manualCreateDraft.date || selectedDateStr;
    const isTaskMode = (manualCreateDraft.itemType || "event") === "task";
    return `
      <div class="dhp-manual-create-box" id="manualCreateBox">
        <div class="dhp-manual-create-header">
          <span>➕ Thêm mục mới</span>
          <span class="dhp-date-hint">Ngày: ${H.escapeHtml(formatIsoToDmy(draftDate))}</span>
        </div>
        <div class="dhp-edit-grid">
          <select class="dhp-edit-input manual-type-select">
            <option value="event" ${!isTaskMode ? "selected" : ""}>📅 Google Calendar (Lịch có giờ)</option>
            <option value="task" ${isTaskMode ? "selected" : ""}>☑️ Google Tasks (Việc cần tick hoàn thành)</option>
          </select>
          <input type="date" class="dhp-edit-input manual-date-input" value="${H.escapeHtml(draftDate)}" />
          ${renderCategorySelect("manual-category-select", manualCreateDraft.category || "Công Việc")}
        </div>
        <input type="text" class="dhp-edit-input manual-title-input" placeholder="Nhập tên công việc / sự kiện (VD: Họp kế hoạch Gạo Ông Du hoặc Hoàn thành báo cáo)" />
        <div class="dhp-edit-grid manual-time-row" style="${isTaskMode ? "display:none;" : ""}">
          <input type="time" class="dhp-edit-input manual-start-input" value="${H.escapeHtml(
            manualCreateDraft.startTime || "09:00"
          )}" />
          <input type="time" class="dhp-edit-input manual-end-input" value="${H.escapeHtml(
            manualCreateDraft.endTime || "10:00"
          )}" />
          <div></div>
        </div>
        <input type="text" class="dhp-edit-input manual-desc-input" placeholder="Ghi chú chi tiết hoặc địa điểm (tùy chọn)" />
        <div class="dhp-edit-actions">
          <button type="button" class="btn btn-outline btn-sm cancel-manual-create-btn">Hủy</button>
          <button type="button" class="btn btn-primary btn-sm save-manual-create-btn">${
            isTaskMode ? "Lưu vào Google Tasks" : "Lưu vào Google Calendar"
          }</button>
        </div>
      </div>
    `;
  }

  async function renderAgenda({
    selectedDateStr,
    hideBirthdays,
    sortCategoryFilter = "ALL",
    cachedEvents,
    cachedTasks = [],
    editingEventId,
    editingTaskId = null,
    manualCreateDraft,
    checklistState,
    eventCategoryState = {},
    isEventCompleted
  }) {
    const container = document.getElementById("calendarEventsContainer");
    if (!container) return;

    const weatherInfo = await H.fetchWeatherForDate(selectedDateStr);
    const todayStr = H.getTodayStr();
    const isToday = selectedDateStr === todayStr;
    const nowMs = Date.now();

    const allDayItems = [];
    let timedItems = [];

    cachedEvents.forEach((ev) => {
      const isBirthday =
        ev.eventType === "birthday" ||
        /birthday|sinh nhật|chúc mừng sinh nhật/i.test(ev.summary || "");
      if (hideBirthdays && isBirthday) return;

      if (ev.start?.date && !ev.start?.dateTime) {
        allDayItems.push({ ...ev, isBirthday });
      } else if (ev.start?.dateTime) {
        const startDt = new Date(ev.start.dateTime);
        const endDt = ev.end?.dateTime ? new Date(ev.end.dateTime) : new Date(startDt.getTime() + 3600000);
        const cleanTitle = (ev.summary || "(Không có tiêu đề)").replace(/^✅\s*/, "");
        const cat = H.classifyEvent(cleanTitle, ev.description, eventCategoryState[ev.id] || "");
        timedItems.push({ ...ev, startDt, endDt, isBirthday, cleanTitle, cat });
      }
    });

    if (sortCategoryFilter === "SORT_BY_TAG") {
      timedItems.sort((a, b) => (a.cat.order || 99) - (b.cat.order || 99) || a.startDt - b.startDt);
    } else {
      timedItems.sort((a, b) => a.startDt - b.startDt);
      if (sortCategoryFilter && sortCategoryFilter !== "ALL") {
        timedItems = timedItems.filter(
          (it) => it.cat.label.toLowerCase() === sortCategoryFilter.toLowerCase()
        );
      }
    }

    let normalizedTasks = (cachedTasks || []).map((t) => {
      const done = t.status === "completed";
      const dueStr = TasksApi?.extractDueDateStr ? TasksApi.extractDueDateStr(t.due) : "";
      const isCarryoverUnfinished = !done && dueStr && dueStr < selectedDateStr;
      const cat = H.classifyEvent(t.title || "", t.notes || "", eventCategoryState[t.id] || "Công Việc");
      return { ...t, done, dueStr, isCarryoverUnfinished, cat };
    });

    if (sortCategoryFilter && sortCategoryFilter !== "ALL" && sortCategoryFilter !== "SORT_BY_TAG") {
      normalizedTasks = normalizedTasks.filter(
        (t) => t.cat.label.toLowerCase() === sortCategoryFilter.toLowerCase()
      );
    } else if (sortCategoryFilter === "SORT_BY_TAG") {
      normalizedTasks.sort((a, b) => (a.cat.order || 99) - (b.cat.order || 99));
    }

    const pendingTasksCount = normalizedTasks.filter((t) => !t.done).length;
    const completedTasksCount = normalizedTasks.filter((t) => t.done).length;
    const completedCount =
      timedItems.filter((item) => isEventCompleted(item)).length + completedTasksCount;
    const totalCount = timedItems.length + normalizedTasks.length;
    const summaryText = `Hoàn thành: ${completedCount}/${totalCount} mục${
      pendingTasksCount > 0 ? ` • Nhắc: ${pendingTasksCount} Task chưa xong` : ""
    }`;

    const sortOptionsHtml = [
      `<option value="ALL" ${sortCategoryFilter === "ALL" ? "selected" : ""}>Tất cả nhãn (Theo giờ)</option>`,
      `<option value="SORT_BY_TAG" ${sortCategoryFilter === "SORT_BY_TAG" ? "selected" : ""}>⇅ Gom / Sort theo nhãn</option>`,
      ...H.AVAILABLE_CATEGORIES.map(
        (c) =>
          `<option value="${H.escapeHtml(c.key)}" ${
            sortCategoryFilter.toLowerCase() === c.key.toLowerCase() ? "selected" : ""
          }>Mục: ${H.escapeHtml(c.key)}</option>`
      )
    ].join("");

    let html = `
      <div class="dhp-agenda-wrap">
        <div class="dhp-day-toolbar" style="flex-direction:column;align-items:stretch;gap:10px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div class="dhp-nav-group">
              <button type="button" class="btn btn-outline btn-sm" id="calPrevDayBtn">← Hôm qua</button>
              <div class="dhp-date-title-box">
                <span>${H.escapeHtml(H.formatDisplayDate(selectedDateStr))}</span>
                <input type="date" id="calDatePickerInput" class="dhp-date-picker" value="${selectedDateStr}" title="Chọn ngày bất kỳ" />
              </div>
              ${!isToday ? `<button type="button" class="btn btn-outline btn-sm" id="calTodayBtn">Về hôm nay</button>` : ""}
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="calNextDayBtn">Ngày mai →</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid #e2e8f0;">
            <select id="calSortCategorySelect" class="dhp-date-picker" title="Sắp xếp hoặc lọc theo nhãn">
              ${sortOptionsHtml}
            </select>
            <div class="dhp-nav-right">
              <button type="button" class="btn btn-outline btn-sm" id="calCarryOverBtn" title="Kiểm tra việc chưa hoàn thành từ ngày trước">↪ Dồn việc dở</button>
              <button type="button" class="btn btn-outline btn-sm" id="calOpenManualTaskBtn">+ Thêm Task</button>
              <button type="button" class="btn btn-primary btn-sm" id="calOpenManualCreateBtn">+ Thêm lịch</button>
            </div>
          </div>
        </div>

        <div class="dhp-sub-toolbar">
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <label class="dhp-toggle-label">
              <input type="checkbox" id="calHideBirthdayToggle" ${hideBirthdays ? "checked" : ""} />
              <span>Ẩn ngày lễ & sinh nhật</span>
            </label>
            <span>• <strong>${H.escapeHtml(summaryText)}</strong></span>
          </div>
          ${weatherInfo ? `<div class="dhp-weather-pill">${H.escapeHtml(weatherInfo.summary)}</div>` : ""}
        </div>

        ${renderManualCreateBox(manualCreateDraft, selectedDateStr)}
    `;

    if (normalizedTasks.length > 0) {
      html += `
        <div class="dhp-allday-strip" style="flex-direction:column;align-items:stretch;gap:8px;padding:12px 14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:0.88rem;">☑️ Google Tasks (${completedTasksCount}/${normalizedTasks.length} hoàn thành)</strong>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${
                completedTasksCount > 0
                  ? `<button type="button" class="btn btn-outline btn-sm" id="calClearCompletedTasksBtn" style="padding:2px 9px;font-size:0.74rem;">🧹 Dọn ${completedTasksCount} Task đã xong</button>`
                  : ""
              }
              ${
                pendingTasksCount > 0
                  ? `<span class="dhp-badge dhp-badge-overdue">⏰ Còn ${pendingTasksCount} Task chưa tick xong</span>`
                  : `<span class="dhp-badge dhp-badge-done">✓ Đã xong hết Task</span>`
              }
            </div>
          </div>
      `;

      normalizedTasks.forEach((task) => {
        const safeTaskId = H.escapeHtml(task.id || "");
        const safeTaskTitle = H.escapeHtml(task.title || "(Không có tên)");
        const isTaskEditing = editingTaskId === task.id;
        const dueDisplay = task.dueStr ? formatIsoToDmy(task.dueStr) : "";

        const fromPrevBadge = task.isCarryoverUnfinished
          ? `<span class="dhp-badge dhp-badge-countdown">↪ Chưa xong từ ${H.escapeHtml(dueDisplay)}</span>`
          : dueDisplay
          ? `<span class="dhp-badge" style="background:rgba(148,163,184,0.16);color:#64748b;">📅 Hạn: ${H.escapeHtml(dueDisplay)}</span>`
          : "";

        const remindBadge = !task.done
          ? `<span class="dhp-badge dhp-badge-overdue">Nhắc: Chưa hoàn thành</span>`
          : `<span class="dhp-badge dhp-badge-done">✓ Hoàn thành</span>`;

        const subtasks = checklistState[task.id] || [];
        const subtasksHtml = subtasks
          .map(
            (st, stIdx) => `
            <div class="dhp-subtask-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <label class="dhp-subtask-item ${st.done ? "done" : ""}" style="flex:1;min-width:0;">
                <input type="checkbox" class="dhp-task-checkbox" data-event-id="${safeTaskId}" data-task-idx="${stIdx}" ${
                  st.done ? "checked" : ""
                } />
                <span>${H.escapeHtml(st.text)}</span>
              </label>
              <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
                <button type="button" class="btn btn-outline btn-sm dhp-edit-subtask-btn" data-event-id="${safeTaskId}" data-task-idx="${stIdx}" style="padding:1px 7px;font-size:0.72rem;">Sửa</button>
                <button type="button" class="btn btn-outline btn-sm dhp-del-subtask-btn" data-event-id="${safeTaskId}" data-task-idx="${stIdx}" style="padding:1px 7px;font-size:0.72rem;">Xóa</button>
              </div>
            </div>`
          )
          .join("");

        const editTaskHtml = isTaskEditing
          ? `
            <div class="dhp-edit-box" data-edit-task-id="${safeTaskId}">
              <input type="text" class="dhp-edit-input edit-task-title-input" value="${safeTaskTitle}" placeholder="Tên Task cần làm" />
              <div class="dhp-edit-grid">
                <input type="date" class="dhp-edit-input edit-task-date-input" value="${H.escapeHtml(
                  task.dueStr || selectedDateStr
                )}" />
                ${renderCategorySelect("edit-task-category-select", task.cat.label)}
                <div></div>
              </div>
              <input type="text" class="dhp-edit-input edit-task-notes-input" value="${H.escapeHtml(
                task.notes || ""
              )}" placeholder="Ghi chú chi tiết cho Task (tùy chọn)" />
              <div class="dhp-edit-actions">
                <button type="button" class="btn btn-outline btn-sm cancel-edit-task-btn">Hủy</button>
                <button type="button" class="btn btn-primary btn-sm save-edit-task-btn" data-task-id="${safeTaskId}">Lưu thay đổi Task</button>
              </div>
            </div>
          `
          : "";

        html += `
          <div class="dhp-tl-card ${task.cat.cls}" style="margin:2px 0;padding:10px 12px;${task.done ? "opacity:0.72;" : ""}">
            <div class="dhp-card-top">
              <div style="flex:1;min-width:0;">
                <div class="dhp-badges">
                  <button type="button" class="dhp-badge ${task.cat.badgeCls} dhp-cycle-category-btn" data-event-id="${safeTaskId}" data-current-category="${H.escapeHtml(
                    task.cat.label
                  )}" style="border:none;cursor:pointer;" title="Bấm để đổi nhãn phân loại">Task • ${H.escapeHtml(
                    task.cat.label
                  )} ↻</button>
                  ${fromPrevBadge}
                  ${remindBadge}
                </div>
                <label class="dhp-event-title-row" style="cursor:pointer;">
                  <input type="checkbox" class="dhp-gcal-task-done-cb dhp-event-done-cb" data-task-id="${safeTaskId}" ${
                    task.done ? "checked" : ""
                  } />
                  <span class="dhp-card-title" style="${task.done ? "text-decoration:line-through;color:#64748b;" : ""}">${safeTaskTitle}</span>
                </label>
              </div>
              <div class="dhp-card-actions">
                <button type="button" class="btn btn-outline btn-sm dhp-edit-task-btn" data-task-id="${safeTaskId}" style="padding:2px 9px;font-size:0.75rem;">Sửa</button>
                <button type="button" class="btn btn-outline btn-sm dhp-delete-task-btn" data-task-id="${safeTaskId}" data-task-title="${safeTaskTitle}" style="padding:2px 9px;font-size:0.75rem;">Xóa</button>
              </div>
            </div>
            ${editTaskHtml}
            ${!isTaskEditing && task.notes ? `<div class="dhp-card-desc">${H.escapeHtml(task.notes)}</div>` : ""}
            <div class="dhp-subtasks">
              ${subtasksHtml}
              <button type="button" class="dhp-add-subtask" data-event-id="${safeTaskId}">+ Thêm việc con</button>
            </div>
          </div>
        `;
      });

      html += `</div>`;
    }

    if (allDayItems.length > 0) {
      html += `<div class="dhp-allday-strip"><span style="font-weight:600;color:#475569;">Cả ngày:</span>`;
      allDayItems.forEach((ev) => {
        const icon = ev.isBirthday ? "🎂" : "📌";
        html += `<span class="dhp-allday-pill">${icon} ${H.escapeHtml(ev.summary || "Sự kiện cả ngày")}</span>`;
      });
      html += `</div>`;
    }

    if (timedItems.length === 0) {
      html += `
        <div class="calendar-empty-state" style="margin-top:4px;">
          ${
            normalizedTasks.length > 0
              ? `Không có lịch có khung giờ cố định trong ngày <strong>${H.escapeHtml(
                  H.formatDisplayDate(selectedDateStr)
                )}</strong>.`
              : `Không có lịch làm việc phù hợp trong ngày <strong>${H.escapeHtml(
                  H.formatDisplayDate(selectedDateStr)
                )}</strong>.`
          }
          <div class="dhp-empty-actions">
            <button type="button" class="btn btn-primary btn-sm dhp-manual-empty-btn">+ Thêm lịch thủ công</button>
            <button type="button" class="btn btn-outline btn-sm" id="calOpenManualTaskEmptyBtn">+ Thêm Task cần làm</button>
            <button type="button" class="dhp-quick-add-btn" data-ai-prompt="1">+ Nhắn AI để lên lịch</button>
          </div>
        </div>
      </div>`;
      container.innerHTML = html;
      return;
    }

    html += `<div class="dhp-timeline-list">`;
    let nowDividerInserted = false;
    let lastGroupLabel = "";
    const showNowDivider = isToday && sortCategoryFilter === "ALL";

    timedItems.forEach((ev, idx) => {
      if (sortCategoryFilter === "SORT_BY_TAG" && ev.cat.label !== lastGroupLabel) {
        lastGroupLabel = ev.cat.label;
        const groupCount = timedItems.filter((it) => it.cat.label === lastGroupLabel).length;
        html += `
          <div style="display:flex;align-items:center;gap:10px;margin:14px 0 6px;">
            <span class="dhp-badge ${ev.cat.badgeCls}" style="font-size:0.78rem;padding:4px 10px;">${H.escapeHtml(
              lastGroupLabel
            )} (${groupCount})</span>
            <div style="flex:1;height:1px;background:#e2e8f0;"></div>
          </div>`;
      }

      const startMs = ev.startDt.getTime();
      const endMs = ev.endDt.getTime();
      const done = isEventCompleted(ev);

      if (showNowDivider && !nowDividerInserted && nowMs < startMs) {
        const nowStr = new Date(nowMs).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
        html += `
          <div class="dhp-now-divider">
            <div class="dhp-now-label">Bây giờ ${nowStr}</div>
            <div style="display:flex;justify-content:center;"><span style="width:8px;height:8px;border-radius:50%;background:#dc2626;"></span></div>
            <div class="dhp-now-line"></div>
          </div>`;
        nowDividerInserted = true;
      }

      let stateClass = "is-upcoming";
      let isOverdue = false;

      if (done) {
        stateClass = "is-done";
      } else if (isToday) {
        if (nowMs >= endMs) {
          stateClass = "is-overdue";
          isOverdue = true;
        } else if (nowMs >= startMs && nowMs < endMs) {
          stateClass = "is-now";
          nowDividerInserted = true;
        }
      } else if (selectedDateStr < todayStr) {
        stateClass = "is-overdue";
        isOverdue = true;
      }

      const startStr = ev.startDt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      const endStr = ev.endDt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      const durationStr = H.formatDuration(Math.round((endMs - startMs) / 60000));
      const cleanTitle = ev.cleanTitle;
      const cat = ev.cat;
      const safeTitle = H.escapeHtml(cleanTitle);
      const safeId = H.escapeHtml(ev.id || "");
      const canModify = ev.eventType !== "birthday";
      const isEditing = editingEventId === ev.id;

      let statusBadge = "";
      if (done) {
        statusBadge = `<span class="dhp-badge dhp-badge-done">✓ Đã hoàn thành</span>`;
      } else if (isOverdue) {
        statusBadge = `<span class="dhp-badge dhp-badge-overdue">⏰ Quá giờ</span>`;
      } else if (stateClass === "is-now") {
        const minsLeft = Math.max(1, Math.round((endMs - nowMs) / 60000));
        statusBadge = `<span class="dhp-badge dhp-badge-now">🔥 ĐANG DIỄN RA • Còn ${minsLeft}p</span>`;
      } else if (isToday && stateClass === "is-upcoming") {
        const minsToStart = Math.round((startMs - nowMs) / 60000);
        if (minsToStart > 0 && minsToStart <= 120) {
          statusBadge = `<span class="dhp-badge dhp-badge-countdown">🔔 Diễn ra sau ${H.formatDuration(minsToStart)}</span>`;
        }
      }

      let rainWarning = "";
      if (!done && weatherInfo?.rainyHours?.length && /giao|kho|gặp|khách|đi|chuyển|xe|ngoài/i.test(cleanTitle)) {
        const sH = ev.startDt.getHours();
        const eH = ev.endDt.getHours();
        const hitRain = weatherInfo.rainyHours.some((h) => h >= sH && h <= eH);
        if (hitRain) {
          rainWarning = `<div class="dhp-rain-warn">⚠️ Dự báo có mưa vào khung giờ này, lưu ý kiểm tra lộ trình giao nhận.</div>`;
        }
      }

      const tasks = checklistState[ev.id] || [];
      const tasksHtml = tasks
        .map(
          (t, tIdx) => `
          <div class="dhp-subtask-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <label class="dhp-subtask-item ${t.done ? "done" : ""}" style="flex:1;min-width:0;">
              <input type="checkbox" class="dhp-task-checkbox" data-event-id="${safeId}" data-task-idx="${tIdx}" ${
                t.done ? "checked" : ""
              } />
              <span>${H.escapeHtml(t.text)}</span>
            </label>
            <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
              <button type="button" class="btn btn-outline btn-sm dhp-edit-subtask-btn" data-event-id="${safeId}" data-task-idx="${tIdx}" style="padding:1px 7px;font-size:0.72rem;">Sửa</button>
              <button type="button" class="btn btn-outline btn-sm dhp-del-subtask-btn" data-event-id="${safeId}" data-task-idx="${tIdx}" style="padding:1px 7px;font-size:0.72rem;">Xóa</button>
            </div>
          </div>`
        )
        .join("");

      const editFormHtml = isEditing
        ? `
          <div class="dhp-edit-box" data-edit-event-id="${safeId}">
            <input type="text" class="dhp-edit-input edit-title-input" value="${safeTitle}" placeholder="Tên công việc / sự kiện" />
            <div class="dhp-edit-grid">
              <input type="date" class="dhp-edit-input edit-date-input" value="${toInputDate(ev.startDt)}" />
              <input type="time" class="dhp-edit-input edit-start-input" value="${toInputTime(ev.startDt)}" />
              <input type="time" class="dhp-edit-input edit-end-input" value="${toInputTime(ev.endDt)}" />
            </div>
            <div class="dhp-edit-grid">
              <input type="text" class="dhp-edit-input edit-desc-input" value="${H.escapeHtml(
                ev.description || ""
              )}" placeholder="Ghi chú chi tiết (tùy chọn)" />
              ${renderCategorySelect("edit-category-select", cat.label)}
              <div></div>
            </div>
            <div class="dhp-edit-actions">
              <button type="button" class="btn btn-outline btn-sm cancel-edit-btn">Hủy</button>
              <button type="button" class="btn btn-primary btn-sm save-edit-btn" data-event-id="${safeId}">Lưu thay đổi</button>
            </div>
          </div>
        `
        : "";

      html += `
        <div class="dhp-tl-row ${stateClass}">
          <div class="dhp-tl-time">
            <div>${startStr} – ${endStr}</div>
            <span class="dhp-tl-dur">${done ? "Đã hoàn thành" : isOverdue ? "Quá giờ" : durationStr}</span>
          </div>
          <div class="dhp-tl-axis">
            <div class="dhp-tl-dot"></div>
            <div class="dhp-tl-line"></div>
          </div>
          <article class="dhp-tl-card ${cat.cls}">
            <div class="dhp-card-top">
              <div>
                <div class="dhp-badges">
                  ${
                    canModify
                      ? `<button type="button" class="dhp-badge ${cat.badgeCls} dhp-cycle-category-btn" data-event-id="${safeId}" data-current-category="${H.escapeHtml(
                          cat.label
                        )}" style="border:none;cursor:pointer;" title="Bấm để đổi nhãn phân loại">${H.escapeHtml(
                          cat.label
                        )} ↻</button>`
                      : `<span class="dhp-badge ${cat.badgeCls}">${H.escapeHtml(cat.label)}</span>`
                  }
                  ${statusBadge}
                </div>
                <div class="dhp-event-title-row">
                  ${
                    canModify
                      ? `<input type="checkbox" class="dhp-event-done-cb" data-event-id="${safeId}" title="Đánh dấu hoàn thành công việc" ${
                          done ? "checked" : ""
                        } />`
                      : ""
                  }
                  <div class="dhp-card-title">${safeTitle}</div>
                </div>
              </div>
              ${
                canModify
                  ? `<div class="dhp-card-actions">
                      <button type="button" class="btn btn-outline btn-sm edit-event-btn" data-event-id="${safeId}" style="padding:2px 9px;font-size:0.75rem;">Sửa</button>
                      <button type="button" class="btn btn-outline btn-sm delete-event-btn" data-event-id="${safeId}" data-event-title="${safeTitle}" style="padding:2px 9px;font-size:0.75rem;">Xóa</button>
                    </div>`
                  : ""
              }
            </div>
            ${editFormHtml}
            ${!isEditing && ev.description ? `<div class="dhp-card-desc">${H.escapeHtml(ev.description)}</div>` : ""}
            ${rainWarning}
            <div class="dhp-subtasks">
              ${tasksHtml}
              <button type="button" class="dhp-add-subtask" data-event-id="${safeId}">+ Thêm đầu việc chuẩn bị</button>
            </div>
          </article>
        </div>
      `;

      const nextEv = timedItems[idx + 1];
      if (nextEv && sortCategoryFilter === "ALL") {
        const gapMins = Math.round((nextEv.startDt.getTime() - endMs) / 60000);
        if (gapMins >= 45) {
          const nextStartStr = nextEv.startDt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
          html += `
            <div class="dhp-free-slot">
              <div></div>
              <div class="dhp-tl-axis"><div class="dhp-tl-line"></div></div>
              <div class="dhp-free-banner">
                <span>Trống ${H.formatDuration(gapMins)} (${endStr} – ${nextStartStr})</span>
                <button type="button" class="dhp-quick-add-btn" data-quick-time="${toInputTime(ev.endDt)}">+ Thêm việc nhanh</button>
              </div>
            </div>
          `;
        }
      }
    });

    html += `</div></div>`;
    container.innerHTML = html;
  }

  return {
    toInputTime,
    toInputDate,
    formatIsoToDmy,
    renderAgenda
  };
})();
