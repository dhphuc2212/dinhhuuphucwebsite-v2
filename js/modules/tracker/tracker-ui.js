window.DhpTrackerUI = (function () {
  const MAX_PO_MEDIA_BYTES = 10 * 1024 * 1024;
  const CURRENCIES = ["VND", "USD", "EUR", "JPY", "SGD", "GBP", "AUD"];
  const CYCLE_LABELS = {
    once: "1 lần",
    weekly: "Hàng tuần",
    monthly: "Hàng tháng",
    quarterly: "Hàng quý",
    yearly: "Hàng năm",
    custom_days: "Mỗi N ngày"
  };

  function esc(s) {
    return window.DhpUtils?.escapeHtml
      ? window.DhpUtils.escapeHtml(s)
      : String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
  }

  function toMonthlyFactor(item) {
    const c = item.billingCycle || "once";
    const n = Math.max(1, Number(item.cycleInterval) || 1);
    if (c === "monthly") return 1 / n;
    if (c === "yearly") return 1 / (12 * n);
    if (c === "quarterly") return 1 / (3 * n);
    if (c === "weekly") return 4.3333 / n;
    if (c === "custom_days") return 30.4375 / n;
    return 0; // One-off PO/document doesn't inflate recurring monthly spend
  }

  function getCycleLabel(item) {
    const c = item.billingCycle || "once";
    const n = Math.max(1, Number(item.cycleInterval) || 1);
    if (c === "custom_days") return `Mỗi ${n} ngày`;
    if (c === "monthly" && n > 1) return `Mỗi ${n} tháng`;
    if (c === "weekly" && n > 1) return `Mỗi ${n} tuần`;
    if (c === "yearly" && n > 1) return `Mỗi ${n} năm`;
    return CYCLE_LABELS[c] || c;
  }

  function renderSummary(items = []) {
    const strip = document.getElementById("trackerSummaryStrip");
    if (!strip) return;

    const Cal = window.DhpTrackerCalendar;
    const todayIso = Cal.getTodayIsoLocal();
    const activeItems = items.filter((it) => it.status === "active");

    let vndMonthly = 0;
    const foreignMonthly = new Map();
    let urgentCount = 0; // <= 3 days or overdue
    let weekCount = 0; // <= 7 days
    let unlinkedCount = 0;
    let docCount = 0;

    for (const it of activeItems) {
      if (it.kind === "document") docCount++;
      if (it.syncCalendar && it.calendarSyncStatus === "unlinked") unlinkedCount++;

      const nextDue = Cal.computeNextDueDate(it, todayIso);
      const daysLeft = Cal.diffDays(todayIso, nextDue);
      if (daysLeft <= 3) urgentCount++;
      else if (daysLeft <= 7) weekCount++;

      const factor = toMonthlyFactor(it);
      if (factor > 0 && it.amount !== null && Number.isFinite(Number(it.amount))) {
        const cur = String(it.currency || "VND").toUpperCase();
        const monthlyVal = Number(it.amount) * factor;
        if (cur === "VND") {
          vndMonthly += monthlyVal;
        } else {
          foreignMonthly.set(cur, (foreignMonthly.get(cur) || 0) + monthlyVal);
        }
      }
    }

    const vndYear = Math.round(vndMonthly * 12);
    const fxChips = Array.from(foreignMonthly.entries())
      .map(([cur, val]) => `<span class="tracker-fx-chip">+ ${esc(Cal.formatAmountShort(val, cur))}/tháng</span>`)
      .join("");

    strip.classList.remove("hidden");
    strip.innerHTML = `
      <div class="tracker-summary-box">
        <span class="tracker-summary-label">Chi phí định kỳ (Ưu tiên VND • Không quy đổi tỷ giá)</span>
        <div class="tracker-primary-vnd">
          ${Math.round(vndMonthly).toLocaleString("vi-VN")} ₫ <small>/ tháng</small>
        </div>
        <div class="tracker-secondary-meta">
          <span>≈ ${vndYear.toLocaleString("vi-VN")} ₫ / năm</span>
          ${fxChips}
        </div>
      </div>

      <div class="tracker-summary-box">
        <span class="tracker-summary-label">Tình trạng sắp đến hạn</span>
        <div class="tracker-stats-row">
          <div>
            <span class="tracker-stat-num ${urgentCount > 0 ? "is-urgent" : ""}">${urgentCount}</span>
            <span style="font-size:0.78rem;color:var(--text-secondary);"> cần chú ý (≤ 3 ngày)</span>
          </div>
          <div>
            <span class="tracker-stat-num ${weekCount > 0 ? "is-warn" : ""}">${weekCount}</span>
            <span style="font-size:0.78rem;color:var(--text-secondary);"> trong 7 ngày</span>
          </div>
        </div>
        <div class="tracker-secondary-meta">
          <span>${activeItems.length} đang theo dõi (${docCount} PO/Chứng từ)</span>
          ${unlinkedCount > 0 ? `<span class="tracker-sync-badge is-unlinked">⚠️ ${unlinkedCount} mất liên kết Calendar</span>` : ""}
        </div>
      </div>
    `;
  }

  function renderList({ items = [], isAuthenticated = false, statusFilter = "active", kindFilter = "all", handlers = {} }) {
    const container = document.getElementById("trackerListContainer");
    const strip = document.getElementById("trackerSummaryStrip");
    const toolbar = document.getElementById("trackerToolbar");
    const actionsWrap = document.getElementById("trackerHeaderActions");
    if (!container) return;

    if (!isAuthenticated) {
      strip?.classList.add("hidden");
      toolbar?.classList.add("hidden");
      if (actionsWrap) actionsWrap.classList.add("hidden");
      container.innerHTML = `
        <div class="calendar-empty-state">
          Chưa đăng nhập tài khoản Google. Hãy bấm <strong>"Đăng nhập Google"</strong> để lưu và đồng bộ Subscription, hạn giao hàng PO cùng Google Calendar.
        </div>`;
      return;
    }

    if (actionsWrap) actionsWrap.classList.remove("hidden");
    toolbar?.classList.remove("hidden");

    const activeCount = items.filter((it) => it.status === "active").length;
    const archivedCount = items.filter((it) => it.status === "archived").length;
    const activeEl = document.getElementById("trackerActiveCount");
    const archEl = document.getElementById("trackerArchivedCount");
    if (activeEl) activeEl.textContent = String(activeCount);
    if (archEl) archEl.textContent = String(archivedCount);

    renderSummary(items);

    const Cal = window.DhpTrackerCalendar;
    const todayIso = Cal.getTodayIsoLocal();

    const filtered = items
      .filter((it) => it.status === statusFilter)
      .filter((it) => (kindFilter === "all" ? true : it.kind === kindFilter))
      .map((it) => {
        const nextDue = Cal.computeNextDueDate(it, todayIso);
        const daysLeft = Cal.diffDays(todayIso, nextDue);
        return { item: it, nextDue, daysLeft };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="calendar-empty-state">
          ${
            statusFilter === "archived"
              ? "Chưa có mục nào trong Lưu trữ."
              : "Chưa có Subscription hay hạn chứng từ nào. Bấm <strong>+ Thêm mục</strong> hoặc <strong>✨ AI đọc PO</strong> để bắt đầu theo dõi!"
          }
        </div>`;
      return;
    }

    container.innerHTML = filtered
      .map(({ item, nextDue, daysLeft }) => {
        const isDoc = item.kind === "document";
        const isArch = item.status === "archived";
        const cycleLen = Cal.getCycleLengthDays(item);
        const progressPct = isArch
          ? 100
          : daysLeft <= 0
          ? 100
          : Math.max(8, Math.min(100, Math.round(((cycleLen - Math.min(daysLeft, cycleLen)) / cycleLen) * 100)));

        let countdownText = "";
        let countdownCls = "";
        let cardUrgencyCls = isArch ? "is-archived" : "";

        if (isArch) {
          countdownText = "Đã lưu trữ";
          countdownCls = "is-archived";
        } else if (daysLeft < 0) {
          countdownText = `Quá hạn ${Math.abs(daysLeft)} ngày`;
          countdownCls = "is-urgent";
          cardUrgencyCls = "is-overdue";
        } else if (daysLeft === 0) {
          countdownText = "Hôm nay";
          countdownCls = "is-urgent";
          cardUrgencyCls = "is-overdue";
        } else if (daysLeft === 1) {
          countdownText = "Ngày mai";
          countdownCls = "is-urgent";
          cardUrgencyCls = "is-soon";
        } else if (daysLeft <= 3) {
          countdownText = `Còn ${daysLeft} ngày`;
          countdownCls = "is-urgent";
          cardUrgencyCls = "is-soon";
        } else if (daysLeft <= 7) {
          countdownText = `Còn ${daysLeft} ngày`;
          countdownCls = "is-soon";
        } else {
          countdownText = `Còn ${daysLeft} ngày`;
        }

        const priceText = Cal.formatAmountShort(item.amount, item.currency);
        const isVnd = String(item.currency || "VND").toUpperCase() === "VND";

        let syncBadgeHtml = "";
        if (!isArch) {
          if (!item.syncCalendar || item.calendarSyncStatus === "disabled") {
            syncBadgeHtml = `<span class="tracker-sync-badge is-disabled">Calendar: Tắt</span>`;
          } else if (item.calendarSyncStatus === "unlinked") {
            syncBadgeHtml = `<span class="tracker-sync-badge is-unlinked">⚠️ Mất liên kết Calendar</span>`;
          } else if (item.calendarEventId) {
            syncBadgeHtml = `<span class="tracker-sync-badge is-synced">📅 Đã đồng bộ</span>`;
          } else {
            syncBadgeHtml = `<span class="tracker-sync-badge is-disabled">📅 Chưa đồng bộ</span>`;
          }
        }

        const hasLineItems = Array.isArray(item.lineItems) && item.lineItems.length > 0;
        const totalQty =
          item.totalQuantity ||
          (hasLineItems ? item.lineItems.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0) : 0);

        return `
          <div class="tracker-item-card ${cardUrgencyCls}" data-tracker-id="${esc(item.id)}">
            <div class="tracker-icon-badge" aria-hidden="true">${isDoc ? "📄" : "🔁"}</div>

            <div class="tracker-item-main">
              <div class="tracker-item-title-row">
                <span class="tracker-item-name">${esc(item.name)}</span>
                <span class="tracker-kind-tag ${isDoc ? "is-po" : ""}">${isDoc ? "PO / Chứng từ" : esc(getCycleLabel(item))}</span>
                ${item.docCode ? `<span class="tracker-kind-tag">${esc(item.docCode)}</span>` : ""}
              </div>

              <div class="tracker-item-sub">
                <span>🗓️ Hạn: <strong>${esc(Cal.formatDateDmy(nextDue))}</strong></span>
                <span>🔔 Nhắc trước ${Number(item.remindDaysBefore ?? 3)} ngày</span>
                ${item.vendor ? `<span>🏢 ${esc(item.vendor)}</span>` : ""}
                ${hasLineItems ? `<span>📦 <strong>${item.lineItems.length} mã hàng</strong>${totalQty ? ` • Tổng SL: ${totalQty}` : ""}</span>` : ""}
                ${syncBadgeHtml}
              </div>

              ${
                item.deliveryLocation
                  ? `<div class="tracker-item-notes">📍 Giao tại: ${esc(item.deliveryLocation)}</div>`
                  : item.notes
                  ? `<div class="tracker-item-notes">${esc(item.notes)}</div>`
                  : ""
              }
            </div>

            <div class="tracker-item-right">
              ${priceText ? `<div class="tracker-price ${isVnd ? "is-vnd" : ""}">${esc(priceText)}</div>` : ""}
              <span class="tracker-countdown-pill ${countdownCls}">${esc(countdownText)}</span>
              <div class="tracker-item-actions">
                ${
                  isDoc
                    ? `<button type="button" class="btn btn-primary btn-sm" data-trk-action="detail" data-trk-id="${esc(item.id)}">📦 Chi tiết đơn</button>`
                    : ""
                }
                ${
                  !isArch && item.syncCalendar && (item.calendarSyncStatus === "unlinked" || !item.calendarEventId)
                    ? `<button type="button" class="btn btn-outline btn-sm" data-trk-action="relink" data-trk-id="${esc(item.id)}">Tạo lại Calendar</button>`
                    : ""
                }
                <button type="button" class="btn btn-outline btn-sm" data-trk-action="edit" data-trk-id="${esc(item.id)}">Sửa</button>
                <button type="button" class="btn btn-outline btn-sm" data-trk-action="toggle-status" data-trk-id="${esc(item.id)}">
                  ${isArch ? "Khôi phục" : "Lưu trữ"}
                </button>
                <button type="button" class="btn btn-outline btn-sm" data-trk-action="delete" data-trk-id="${esc(item.id)}" style="color:#fb7185;">Xóa</button>
              </div>
            </div>

            <div class="tracker-progress-bar" aria-hidden="true">
              <div class="tracker-progress-fill" style="width:${progressPct}%;"></div>
            </div>
          </div>
        `;
      })
      .join("");

    container.querySelectorAll("[data-trk-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.trkAction;
        const id = btn.dataset.trkId;
        handlers.onAction?.(action, id);
      });
    });
  }

  function renderLineItemsTable(lineItems = [], meta = {}) {
    if (!Array.isArray(lineItems) || lineItems.length === 0) return "";
    const Cal = window.DhpTrackerCalendar;
    const hasPriceCol = Boolean(meta.showUnitPrice) && lineItems.some((r) => r.unitPrice !== null && r.unitPrice !== undefined);
    const hasTotalCol = lineItems.some((r) => r.lineTotal !== null && r.lineTotal !== undefined);
    const totalQty =
      meta.totalQuantity || lineItems.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
    const statParts = [`${lineItems.length} mã hàng`];
    if (totalQty > 0) statParts.push(`Tổng SL: ${totalQty}`);
    if (meta.totalCartons) statParts.push(`${meta.totalCartons} thùng`);

    return `
      <div class="tracker-po-items-head">
        <span>📦 Bảng mã hàng &amp; số lượng (${esc(statParts.join(" • "))})</span>
        ${meta.deliveryLocation ? `<span class="tracker-po-items-meta">📍 ${esc(meta.deliveryLocation)}</span>` : ""}
      </div>
      <div class="tracker-po-items-scroll">
        <table class="tracker-po-items-table">
          <thead>
            <tr>
              <th style="width:34px;">#</th>
              <th>Mã hàng</th>
              <th>Tên hàng hóa</th>
              <th style="text-align:right;">Số lượng</th>
              ${hasPriceCol ? `<th style="text-align:right;">Đơn giá</th>` : ""}
              ${hasTotalCol ? `<th style="text-align:right;">Thành tiền</th>` : ""}
            </tr>
          </thead>
          <tbody>
            ${lineItems
              .map((r, idx) => {
                const showEan = r.ean && r.ean !== r.sku;
                const qtyText = `${r.quantity ?? 0}${r.unit ? ` ${r.unit}` : ""}`;
                const priceText =
                  r.unitPrice !== null && r.unitPrice !== undefined
                    ? Cal.formatAmountShort(r.unitPrice, meta.currency || "VND")
                    : "—";
                const amtText =
                  r.lineTotal !== null && r.lineTotal !== undefined
                    ? Cal.formatAmountShort(r.lineTotal, meta.currency || "VND")
                    : "—";
                return `
                  <tr>
                    <td style="color:var(--text-muted);font-family:'JetBrains Mono',monospace;font-size:0.74rem;">${idx + 1}</td>
                    <td>
                      <span class="tracker-po-sku">${esc(r.sku || "—")}</span>
                      ${showEan ? `<span class="tracker-po-ean">EAN: ${esc(r.ean)}</span>` : ""}
                    </td>
                    <td>${esc(r.productName || "—")}</td>
                    <td class="tracker-po-qty-cell"><span class="tracker-po-qty-pill">${esc(qtyText)}</span></td>
                    ${hasPriceCol ? `<td class="tracker-po-amt-cell">${esc(priceText)}</td>` : ""}
                    ${hasTotalCol ? `<td class="tracker-po-amt-cell">${esc(amtText)}</td>` : ""}
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function openItemModal({ item = null, onSave }) {
    document.getElementById("dhpTrackerItemModal")?.remove();
    const Cal = window.DhpTrackerCalendar;
    const isEdit = Boolean(item?.id);
    const curKind = item?.kind || "subscription";
    const curCurrency = item?.currency || "VND";
    const curCycle = item?.billingCycle || (curKind === "document" ? "once" : "monthly");

    const modal = document.createElement("div");
    modal.id = "dhpTrackerItemModal";
    modal.className = "modal-backdrop";
    modal.innerHTML = `
      <div class="modal-card tracker-modal-card" role="dialog" aria-modal="true">
        <div class="tracker-modal-head">
          <span class="modal-badge">${isEdit ? "CHỈNH SỬA MỤC THEO DÕI" : "THÊM SUBSCRIPTION / HẠN CHỨNG TỪ"}</span>
          <button type="button" id="trkModalCloseTop" class="btn btn-outline btn-sm">✕</button>
        </div>

        <form id="trkItemForm" class="tracker-form">
          <div class="tracker-form-grid-2">
            <div class="tracker-field">
              <label for="trkKind">Loại theo dõi</label>
              <select id="trkKind">
                <option value="subscription" ${curKind === "subscription" ? "selected" : ""}>🔁 Subscription / Định kỳ</option>
                <option value="document" ${curKind === "document" ? "selected" : ""}>📄 Hạn chứng từ / PO</option>
              </select>
            </div>
            <div class="tracker-field">
              <label for="trkDueDate">Ngày đến hạn *</label>
              <input type="date" id="trkDueDate" value="${esc(item?.dueDate || Cal.getTodayIsoLocal())}" required />
            </div>
          </div>

          <div class="tracker-field">
            <label for="trkName">Tên dịch vụ / PO / Chứng từ *</label>
            <input type="text" id="trkName" value="${esc(item?.name || "")}" placeholder="VD: ChatGPT Plus, Tên miền dinhhuuphuc.com, PO #2026-089..." required />
          </div>

          <div class="tracker-form-grid-3">
            <div class="tracker-field">
              <label for="trkAmount">Số tiền (tùy chọn)</label>
              <input type="number" id="trkAmount" step="any" min="0" value="${item?.amount !== null && item?.amount !== undefined ? esc(item.amount) : ""}" placeholder="VD: 500000" />
            </div>
            <div class="tracker-field">
              <label for="trkCurrency">Tiền tệ</label>
              <select id="trkCurrency">
                ${CURRENCIES.map((c) => `<option value="${c}" ${curCurrency === c ? "selected" : ""}>${c}</option>`).join("")}
              </select>
            </div>
            <div class="tracker-field">
              <label for="trkRemind">Nhắc trước (ngày)</label>
              <input type="number" id="trkRemind" min="0" max="60" value="${esc(item?.remindDaysBefore ?? 3)}" />
            </div>
          </div>

          <div class="tracker-field">
            <label for="trkCycle">Chu kỳ lặp lại</label>
            <select id="trkCycle">
              <option value="once" ${curCycle === "once" ? "selected" : ""}>1 lần (Không lặp — PO / Chứng từ)</option>
              <option value="weekly" ${curCycle === "weekly" ? "selected" : ""}>Hàng tuần</option>
              <option value="monthly" ${curCycle === "monthly" ? "selected" : ""}>Hàng tháng</option>
              <option value="quarterly" ${curCycle === "quarterly" ? "selected" : ""}>Hàng quý (3 tháng)</option>
              <option value="yearly" ${curCycle === "yearly" ? "selected" : ""}>Hàng năm</option>
            </select>
          </div>

          <div class="tracker-form-grid-2">
            <div class="tracker-field">
              <label for="trkDocCode">Mã PO / Chứng từ (tùy chọn)</label>
              <input type="text" id="trkDocCode" value="${esc(item?.docCode || "")}" placeholder="VD: PO-2026-089" />
            </div>
            <div class="tracker-field">
              <label for="trkVendor">Đối tác / Nhà cung cấp</label>
              <input type="text" id="trkVendor" value="${esc(item?.vendor || "")}" placeholder="VD: OpenAI, Co.opmart..." />
            </div>
          </div>

          <div class="tracker-field">
            <label for="trkNotes">Ghi chú ngắn</label>
            <textarea id="trkNotes" rows="2" placeholder="Địa điểm giao hàng, gói dịch vụ, lưu ý...">${esc(item?.notes || "")}</textarea>
          </div>

          <label class="tracker-check-row">
            <input type="checkbox" id="trkSyncCal" ${item?.syncCalendar !== false ? "checked" : ""} />
            <span>Đồng bộ 2 chiều với Google Calendar (tự tạo sự kiện & nhắc trước)</span>
          </label>

          <div class="tracker-modal-footer">
            <button type="button" id="trkModalCancel" class="btn btn-outline btn-sm">Hủy</button>
            <button type="submit" id="trkModalSubmit" class="btn btn-primary btn-sm">${isEdit ? "💾 Lưu thay đổi" : "💾 Lưu"}</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.querySelector("#trkModalCloseTop")?.addEventListener("click", close);
    modal.querySelector("#trkModalCancel")?.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });

    const kindSel = modal.querySelector("#trkKind");
    const cycleSel = modal.querySelector("#trkCycle");
    kindSel?.addEventListener("change", () => {
      if (!isEdit && cycleSel) {
        cycleSel.value = kindSel.value === "document" ? "once" : "monthly";
      }
    });

    modal.querySelector("#trkItemForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = modal.querySelector("#trkModalSubmit");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Đang lưu...";
      }

      const rawAmt = modal.querySelector("#trkAmount")?.value.trim();
      const payload = {
        kind: kindSel?.value || "subscription",
        name: modal.querySelector("#trkName")?.value.trim() || "",
        dueDate: modal.querySelector("#trkDueDate")?.value || Cal.getTodayIsoLocal(),
        amount: rawAmt === "" ? null : Number(rawAmt),
        currency: modal.querySelector("#trkCurrency")?.value || "VND",
        remindDaysBefore: Number(modal.querySelector("#trkRemind")?.value ?? 3),
        billingCycle: cycleSel?.value || "monthly",
        cycleInterval: 1,
        docCode: modal.querySelector("#trkDocCode")?.value.trim() || "",
        vendor: modal.querySelector("#trkVendor")?.value.trim() || "",
        notes: modal.querySelector("#trkNotes")?.value.trim() || "",
        syncCalendar: Boolean(modal.querySelector("#trkSyncCal")?.checked)
      };

      const ok = await onSave?.(payload, item);
      if (ok) {
        close();
      } else if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = isEdit ? "💾 Lưu thay đổi" : "💾 Lưu";
      }
    });
  }

  function openPoAiModal({ onConfirmSave, notify }) {
    document.getElementById("dhpTrackerPoModal")?.remove();
    const Cal = window.DhpTrackerCalendar;
    let attachedMedia = null;
    let extractedFileText = "";
    let extractedDrafts = [];

    const modal = document.createElement("div");
    modal.id = "dhpTrackerPoModal";
    modal.className = "modal-backdrop";
    modal.innerHTML = `
      <div class="modal-card tracker-modal-card" style="max-width:640px;" role="dialog" aria-modal="true">
        <div class="tracker-modal-head">
          <span class="modal-badge">✨ AI PHÂN TÍCH HẠN GIAO HÀNG PO</span>
          <button type="button" id="trkPoCloseTop" class="btn btn-outline btn-sm">✕</button>
        </div>

        <p style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:10px;">
          Dán nội dung PO, dán ảnh chụp màn hình (<code>Ctrl+V</code>), hoặc chọn file <strong>PDF / Ảnh / Excel (.xlsx, .csv)</strong>. AI sẽ bóc tách hạn giao hàng và tự đặt nhắc trước <strong>3 ngày</strong> trên Google Calendar.
        </p>

        <div class="tracker-form">
          <div class="tracker-field">
            <label for="trkPoText">Nội dung PO hoặc ghi chú kèm theo</label>
            <textarea id="trkPoText" rows="5" placeholder="Dán trực tiếp nội dung email/PO đặt hàng, hoặc nhấn Ctrl+V dán ảnh chụp PO vào đây..."></textarea>
          </div>

          <div id="trkPoMediaChip" class="sb-media-chip hidden"></div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <label class="pdf-file-picker-label" for="trkPoFileInput">
              <span>📎 Chọn file PO (PDF / Ảnh / Excel / CSV)</span>
              <input type="file" id="trkPoFileInput" class="pdf-file-picker-input" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,.xlsx,.xls,.csv,.txt" />
            </label>
            <button type="button" id="trkPoAnalyzeBtn" class="btn btn-primary btn-sm">✨ AI phân tích PO</button>
          </div>

          <div id="trkPoStatus" class="sb-feedback-box hidden"></div>
          <div id="trkPoPreviewWrap" class="tracker-po-preview-list hidden"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => modal.remove();
    modal.querySelector("#trkPoCloseTop")?.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });

    const textEl = modal.querySelector("#trkPoText");
    const chipEl = modal.querySelector("#trkPoMediaChip");
    const statusEl = modal.querySelector("#trkPoStatus");
    const previewWrap = modal.querySelector("#trkPoPreviewWrap");
    const analyzeBtn = modal.querySelector("#trkPoAnalyzeBtn");

    function showPoStatus(msg, type = "info") {
      if (!statusEl) return;
      if (!msg) {
        statusEl.classList.add("hidden");
        return;
      }
      statusEl.classList.remove("hidden", "is-info", "is-success", "is-error");
      statusEl.classList.add(type === "error" ? "is-error" : type === "success" ? "is-success" : "is-info");
      statusEl.textContent = msg;
    }

    function renderPoChip() {
      if (!chipEl) return;
      if (!attachedMedia) {
        chipEl.classList.add("hidden");
        chipEl.innerHTML = "";
        return;
      }
      chipEl.classList.remove("hidden");
      chipEl.innerHTML = `
        <span>📎 <strong>${esc(attachedMedia.fileName)}</strong> (${Math.max(1, Math.round((attachedMedia.size || 0) / 1024))} KB)</span>
        <button type="button" id="trkPoRemoveChip" aria-label="Gỡ file">✕</button>
      `;
      chipEl.querySelector("#trkPoRemoveChip")?.addEventListener("click", () => {
        attachedMedia = null;
        extractedFileText = "";
        const fi = modal.querySelector("#trkPoFileInput");
        if (fi) fi.value = "";
        renderPoChip();
      });
    }

    async function extractPdfTextAndImage(file) {
      const pdfjsLib = await (window.DhpToolsShared?.ensurePdfJs?.() || window.DhpToolsShared?.ensurePdfJsLib?.());
      if (!pdfjsLib) return null;

      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let doc = null;
      try {
        doc = await pdfjsLib.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
      } catch {
        doc = await pdfjsLib.getDocument({ data: bytes.slice(), disableWorker: true, useSystemFonts: true }).promise;
      }

      const maxPages = Math.min(doc.numPages || 1, 5);
      const pageTexts = [];

      for (let p = 1; p <= maxPages; p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        const rows = new Map();
        for (const item of tc.items || []) {
          const str = String(item.str || "").trim();
          if (!str) continue;
          const y = Math.round((item.transform?.[5] || 0) / 3) * 3;
          const x = item.transform?.[4] || 0;
          const w = Number(item.width) || 0;
          if (!rows.has(y)) rows.set(y, []);
          rows.get(y).push({ x, w, str });
        }
        const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
        const lines = sortedY.map((y) => {
          const cols = rows.get(y).sort((a, b) => a.x - b.x);
          let line = "";
          for (let ci = 0; ci < cols.length; ci++) {
            const cur = cols[ci];
            if (ci === 0) {
              line = cur.str;
            } else {
              const prev = cols[ci - 1];
              const gap = cur.x - (prev.x + (prev.w || prev.str.length * 4.5));
              line += gap > 28 ? ` | ${cur.str}` : ` ${cur.str}`;
            }
          }
          return line;
        });
        const pText = lines.join("\n").trim();
        if (pText) pageTexts.push(pText);
      }

      const fullText = pageTexts.join("\n\n").slice(0, 15000).trim();

      // Render page 1 to JPEG for scanned PDFs or visual backup
      let pageImageB64 = "";
      try {
        const page1 = await doc.getPage(1);
        const baseVp = page1.getViewport({ scale: 1 });
        const targetScale = Math.min(2, Math.max(1.2, 1300 / Math.max(baseVp.width || 800, 1)));
        const vp = page1.getViewport({ scale: targetScale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page1.render({ canvasContext: ctx, viewport: vp }).promise;
          const jpegUrl = canvas.toDataURL("image/jpeg", 0.85);
          pageImageB64 = jpegUrl.includes(",") ? jpegUrl.split(",")[1] : jpegUrl;
        }
      } catch {}

      try {
        await doc.destroy();
      } catch {}

      return { fullText, pageImageB64 };
    }

    async function handleIncomingPoFile(file) {
      if (!file) return;
      const lower = String(file.name || "").toLowerCase();

      // Excel / CSV / TXT -> extract clean text right in browser
      if (/\.(xlsx|xls)$/i.test(lower)) {
        try {
          showPoStatus("Đang đọc bảng Excel PO...", "info");
          const XLSX = await window.DhpToolsShared?.ensureXlsxLib?.();
          if (!XLSX) throw new Error("Không tải được thư viện đọc Excel");
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: "array" });
          const sheetLines = [];
          for (const sName of wb.SheetNames.slice(0, 3)) {
            const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sName]);
            if (csv.trim()) sheetLines.push(`[Sheet: ${sName}]\n${csv}`);
          }
          const combined = sheetLines.join("\n\n").slice(0, 14000);
          if (textEl) textEl.value = [textEl.value.trim(), combined].filter(Boolean).join("\n\n");
          attachedMedia = null;
          extractedFileText = "";
          renderPoChip();
          showPoStatus(`Đã đọc file Excel "${file.name}". Bấm "✨ AI phân tích PO" để trích hạn giao hàng.`, "success");
        } catch (err) {
          showPoStatus("Không đọc được file Excel: " + (err?.message || ""), "error");
        }
        return;
      }

      if (/\.(csv|txt)$/i.test(lower)) {
        const txt = (await file.text()).slice(0, 14000);
        if (textEl) textEl.value = [textEl.value.trim(), txt].filter(Boolean).join("\n\n");
        attachedMedia = null;
        extractedFileText = "";
        renderPoChip();
        showPoStatus(`Đã nạp nội dung từ "${file.name}".`, "success");
        return;
      }

      const isPdf = lower.endsWith(".pdf") || /^application\/(x-)?pdf$/i.test(file.type || "");
      const isImage = /^image\/(png|jpeg|webp)$/i.test(file.type || "") || /\.(png|jpe?g|webp)$/i.test(lower);

      if (!isPdf && !isImage) {
        showPoStatus("Hãy chọn file PDF, ảnh PNG/JPG/WebP, Excel (.xlsx) hoặc CSV/TXT.", "error");
        return;
      }
      if (file.size > MAX_PO_MEDIA_BYTES) {
        showPoStatus("File PO vượt quá 10MB. Hãy chụp ảnh trang chính hoặc dán nội dung chữ.", "error");
        return;
      }

      if (isPdf) {
        showPoStatus(`Đang đọc nội dung PDF "${file.name}"...`, "info");
        try {
          const pdfOut = await extractPdfTextAndImage(file);
          if (pdfOut && (pdfOut.fullText.length >= 25 || pdfOut.pageImageB64)) {
            extractedFileText = pdfOut.fullText || "";
            attachedMedia = {
              base64: pdfOut.pageImageB64 || "",
              mimeType: pdfOut.pageImageB64 ? "image/jpeg" : "application/pdf",
              fileName: file.name || `po_${Date.now()}.pdf`,
              size: file.size
            };
            renderPoChip();
            showPoStatus(`Đã nạp file PDF "${attachedMedia.fileName}". Bấm "✨ AI phân tích PO".`, "success");
            return;
          }
        } catch {}
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        extractedFileText = "";
        attachedMedia = {
          base64: dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl,
          mimeType: isPdf ? "application/pdf" : file.type || "image/png",
          fileName: file.name || `po_${Date.now()}.${isPdf ? "pdf" : "png"}`,
          size: file.size
        };
        renderPoChip();
        showPoStatus(`Đã đính kèm "${attachedMedia.fileName}". Bấm "✨ AI phân tích PO".`, "info");
      };
      reader.readAsDataURL(file);
    }

    modal.querySelector("#trkPoFileInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) handleIncomingPoFile(f);
    });

    textEl?.addEventListener("paste", (e) => {
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        const imgOrPdf = Array.from(files).find(
          (f) => /^(image\/|application\/pdf)/i.test(f.type) || /\.pdf$/i.test(f.name || "")
        );
        if (imgOrPdf) {
          e.preventDefault();
          handleIncomingPoFile(imgOrPdf);
        }
      }
    });

    function renderDraftCards(summaryText) {
      if (!previewWrap) return;
      previewWrap.classList.remove("hidden");
      previewWrap.innerHTML = `
        ${summaryText ? `<div class="tracker-po-summary-banner"><strong>Tóm tắt PO:</strong> ${esc(summaryText)}</div>` : ""}
        ${extractedDrafts
          .map(
            (d, i) => `
          <div class="tracker-po-draft-card" data-po-idx="${i}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <label class="tracker-check-row" style="padding:0;font-weight:700;">
                <input type="checkbox" class="po-pick-check" checked />
                <span>Mốc #${i + 1} • Nhắc trước 3 ngày</span>
              </label>
              <span class="tracker-kind-tag is-po">📄 PO</span>
            </div>
            <div class="tracker-form-grid-2">
              <div class="tracker-field">
                <label>Tên mốc nhắc nhở</label>
                <input type="text" class="po-name" value="${esc(d.name)}" />
              </div>
              <div class="tracker-field">
                <label>Hạn giao hàng (YYYY-MM-DD)</label>
                <input type="date" class="po-due" value="${esc(d.dueDate)}" />
              </div>
            </div>
            <div class="tracker-form-grid-3">
              <div class="tracker-field">
                <label>Mã PO</label>
                <input type="text" class="po-code" value="${esc(d.docCode || "")}" />
              </div>
              <div class="tracker-field">
                <label>Đối tác</label>
                <input type="text" class="po-vendor" value="${esc(d.vendor || "")}" />
              </div>
              <div class="tracker-field">
                <label>Giá trị (${esc(d.currency || "VND")})</label>
                <input type="number" step="any" class="po-amount" value="${d.amount !== null && d.amount !== undefined ? esc(d.amount) : ""}" />
              </div>
            </div>
            ${
              Array.isArray(d.lineItems) && d.lineItems.length > 0
                ? `<div class="tracker-po-items-box">${renderLineItemsTable(d.lineItems, {
                    deliveryLocation: d.deliveryLocation,
                    totalCartons: d.totalCartons,
                    totalQuantity: d.totalQuantity,
                    currency: d.currency
                  })}</div>`
                : ""
            }
            <div class="tracker-field">
              <label>Chi tiết hàng hóa / ghi chú</label>
              <textarea rows="3" class="po-notes">${esc(d.notes || "")}</textarea>
            </div>
          </div>`
          )
          .join("")}
        <div class="tracker-modal-footer">
          <button type="button" id="trkPoCancelSave" class="btn btn-outline btn-sm">Đóng</button>
          <button type="button" id="trkPoConfirmSave" class="btn btn-primary btn-sm">💾 Lưu & Nhắc trước 3 ngày trên Calendar</button>
        </div>
      `;

      previewWrap.querySelector("#trkPoCancelSave")?.addEventListener("click", close);
      previewWrap.querySelector("#trkPoConfirmSave")?.addEventListener("click", async () => {
        const confirmBtn = previewWrap.querySelector("#trkPoConfirmSave");
        const selected = [];
        previewWrap.querySelectorAll(".tracker-po-draft-card").forEach((card) => {
          if (!card.querySelector(".po-pick-check")?.checked) return;
          const idx = Number(card.dataset.poIdx);
          const orig = extractedDrafts[idx] || {};
          const rawAmt = card.querySelector(".po-amount")?.value.trim();
          selected.push({
            kind: "document",
            name: card.querySelector(".po-name")?.value.trim() || orig.name || "Hạn giao hàng PO",
            dueDate: card.querySelector(".po-due")?.value || orig.dueDate || Cal.getTodayIsoLocal(),
            docCode: card.querySelector(".po-code")?.value.trim() || "",
            vendor: card.querySelector(".po-vendor")?.value.trim() || "",
            amount: rawAmt === "" ? null : Number(rawAmt),
            currency: orig.currency || "VND",
            billingCycle: "once",
            cycleInterval: 1,
            remindDaysBefore: 3,
            deliveryLocation: orig.deliveryLocation || "",
            totalCartons: orig.totalCartons ?? null,
            totalQuantity: orig.totalQuantity ?? null,
            lineItems: Array.isArray(orig.lineItems) ? orig.lineItems : [],
            notes: card.querySelector(".po-notes")?.value.trim() || "",
            syncCalendar: true
          });
        });

        if (selected.length === 0) {
          notify?.("Hãy chọn ít nhất 1 mốc PO để lưu.");
          return;
        }
        if (confirmBtn) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = "Đang lưu & đồng bộ Calendar...";
        }
        const ok = await onConfirmSave?.(selected);
        if (ok) close();
        else if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = "💾 Lưu & Nhắc trước 3 ngày trên Calendar";
        }
      });
    }

    analyzeBtn?.addEventListener("click", async () => {
      const userTxt = textEl?.value.trim() || "";
      const combinedTxt = [userTxt, extractedFileText].filter(Boolean).join("\n\n");
      const hasMediaPayload = Boolean(attachedMedia?.base64);

      if (!combinedTxt && !hasMediaPayload) {
        showPoStatus("Hãy dán nội dung PO, dán ảnh chụp hoặc chọn file PO trước.", "error");
        return;
      }

      analyzeBtn.disabled = true;
      analyzeBtn.textContent = "AI đang đọc PO...";
      showPoStatus("AI đang phân tích thời hạn giao hàng của PO...", "info");

      try {
        const res = await window.DhpTrackerApi.parsePo({
          text: combinedTxt,
          media: hasMediaPayload
            ? { base64: attachedMedia.base64, mimeType: attachedMedia.mimeType, fileName: attachedMedia.fileName }
            : null,
          today: Cal.getTodayIsoLocal()
        });

        if (res?.ok && Array.isArray(res.items) && res.items.length > 0) {
          extractedDrafts = res.items;
          showPoStatus(`✅ Đã trích xuất ${res.items.length} mốc hạn PO — kiểm tra và bấm Lưu bên dưới.`, "success");
          renderDraftCards(res.summary || "");
        } else {
          showPoStatus(res?.error || "AI chưa tìm thấy ngày hạn giao hàng rõ ràng trong PO.", "error");
        }
      } catch {
        showPoStatus("Lỗi kết nối khi phân tích PO bằng AI.", "error");
      } finally {
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = "✨ AI phân tích PO";
      }
    });
  }

  async function extractPdfSharedForDetail(file) {
    const pdfjsLib = await (window.DhpToolsShared?.ensurePdfJs?.() || window.DhpToolsShared?.ensurePdfJsLib?.());
    if (!pdfjsLib) return null;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let doc = null;
    try {
      doc = await pdfjsLib.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
    } catch {
      doc = await pdfjsLib.getDocument({ data: bytes.slice(), disableWorker: true, useSystemFonts: true }).promise;
    }
    const maxPages = Math.min(doc.numPages || 1, 5);
    const pageTexts = [];
    for (let p = 1; p <= maxPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const rows = new Map();
      for (const item of tc.items || []) {
        const str = String(item.str || "").trim();
        if (!str) continue;
        const y = Math.round((item.transform?.[5] || 0) / 3) * 3;
        const x = item.transform?.[4] || 0;
        const w = Number(item.width) || 0;
        if (!rows.has(y)) rows.set(y, []);
        rows.get(y).push({ x, w, str });
      }
      const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
      const lines = sortedY.map((y) => {
        const cols = rows.get(y).sort((a, b) => a.x - b.x);
        let line = "";
        for (let ci = 0; ci < cols.length; ci++) {
          const cur = cols[ci];
          if (ci === 0) line = cur.str;
          else {
            const prev = cols[ci - 1];
            const gap = cur.x - (prev.x + (prev.w || prev.str.length * 4.5));
            line += gap > 28 ? ` | ${cur.str}` : ` ${cur.str}`;
          }
        }
        return line;
      });
      const pText = lines.join("\n").trim();
      if (pText) pageTexts.push(pText);
    }
    const fullText = pageTexts.join("\n\n").slice(0, 15000).trim();
    let pageImageB64 = "";
    try {
      const page1 = await doc.getPage(1);
      const baseVp = page1.getViewport({ scale: 1 });
      const targetScale = Math.min(2, Math.max(1.2, 1300 / Math.max(baseVp.width || 800, 1)));
      const vp = page1.getViewport({ scale: targetScale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page1.render({ canvasContext: ctx, viewport: vp }).promise;
        const jpegUrl = canvas.toDataURL("image/jpeg", 0.85);
        pageImageB64 = jpegUrl.includes(",") ? jpegUrl.split(",")[1] : jpegUrl;
      }
    } catch {}
    try {
      await doc.destroy();
    } catch {}
    return { fullText, pageImageB64 };
  }

  function openOrderDetailModal({ item, onEdit, onUpdateItem, notify }) {
    if (!item) return;
    document.getElementById("dhpTrackerOrderDetailModal")?.remove();
    const Cal = window.DhpTrackerCalendar;
    let current = item;

    const modal = document.createElement("div");
    modal.id = "dhpTrackerOrderDetailModal";
    modal.className = "modal-backdrop";
    document.body.appendChild(modal);

    const close = () => modal.remove();

    function buildCopyText(it) {
      const lines = [
        `📄 ĐƠN HÀNG PO${it.docCode ? ` #${it.docCode}` : ""}`,
        it.vendor ? `🏢 Khách hàng: ${it.vendor}` : "",
        `🗓️ Hạn giao hàng: ${Cal.formatDateDmy(it.dueDate)}`,
        it.deliveryLocation ? `📍 Địa điểm giao: ${it.deliveryLocation}` : "",
        it.amount !== null && it.amount !== undefined
          ? `💰 Giá trị: ${Cal.formatAmountShort(it.amount, it.currency)}`
          : ""
      ].filter(Boolean);

      if (Array.isArray(it.lineItems) && it.lineItems.length > 0) {
        const totalQty =
          it.totalQuantity || it.lineItems.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
        lines.push(
          `\n📦 Chi tiết (${it.lineItems.length} mã hàng${totalQty ? ` • Tổng SL: ${totalQty}` : ""}${it.totalCartons ? ` • ${it.totalCartons} thùng` : ""}):`
        );
        it.lineItems.forEach((r, idx) => {
          const code = r.sku ? `[${r.sku}] ` : "";
          const qty = `${r.quantity ?? 0}${r.unit ? ` ${r.unit}` : ""}`;
          lines.push(`${idx + 1}. ${code}${r.productName} — SL: ${qty}`);
        });
      } else if (it.notes) {
        lines.push(`\n📝 Ghi chú:\n${it.notes}`);
      }
      return lines.join("\n");
    }

    function renderDetail() {
      const it = current;
      const todayIso = Cal.getTodayIsoLocal();
      const daysLeft = Cal.diffDays(todayIso, it.dueDate);
      const dueBadge =
        daysLeft < 0
          ? `Quá hạn ${Math.abs(daysLeft)} ngày`
          : daysLeft === 0
          ? "Hôm nay"
          : daysLeft === 1
          ? "Ngày mai"
          : `Còn ${daysLeft} ngày`;

      const hasItems = Array.isArray(it.lineItems) && it.lineItems.length > 0;
      const totalQty =
        it.totalQuantity || (hasItems ? it.lineItems.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0) : 0);
      const priceText = Cal.formatAmountShort(it.amount, it.currency) || "—";

      modal.innerHTML = `
        <div class="modal-card tracker-modal-card" style="max-width:740px;" role="dialog" aria-modal="true">
          <div class="tracker-modal-head">
            <span class="modal-badge">📦 CHI TIẾT ĐƠN HÀNG PO</span>
            <button type="button" id="trkDetCloseTop" class="btn btn-outline btn-sm">✕</button>
          </div>

          <div class="tracker-form" style="gap:12px;">
            <h3 style="margin:0;font-size:1.05rem;font-weight:800;color:var(--text-primary);line-height:1.35;">${esc(it.name)}</h3>

            <div class="tracker-detail-kpi-grid">
              <div class="tracker-detail-kpi">
                <span class="tracker-detail-kpi-label">Mã đơn PO</span>
                <span class="tracker-detail-kpi-val">${esc(it.docCode || "—")}</span>
              </div>
              <div class="tracker-detail-kpi">
                <span class="tracker-detail-kpi-label">Hạn giao hàng</span>
                <span class="tracker-detail-kpi-val">${esc(Cal.formatDateDmy(it.dueDate))} <small style="font-weight:600;color:var(--accent);">(${esc(dueBadge)})</small></span>
              </div>
              <div class="tracker-detail-kpi">
                <span class="tracker-detail-kpi-label">Tổng số lượng</span>
                <span class="tracker-detail-kpi-val">${
                  hasItems || totalQty
                    ? `${totalQty || 0} SP${it.totalCartons ? ` • ${it.totalCartons} thùng` : ""}`
                    : "—"
                }</span>
              </div>
              <div class="tracker-detail-kpi">
                <span class="tracker-detail-kpi-label">Tổng giá trị</span>
                <span class="tracker-detail-kpi-val is-accent">${esc(priceText)}</span>
              </div>
            </div>

            <div class="tracker-detail-info-strip">
              ${it.vendor ? `<div>🏢 <strong>Khách hàng / Đối tác:</strong> ${esc(it.vendor)}</div>` : ""}
              ${it.deliveryLocation ? `<div>📍 <strong>Địa điểm giao hàng:</strong> ${esc(it.deliveryLocation)}</div>` : ""}
              <div>🔔 <strong>Nhắc lịch Calendar:</strong> Trước ${Number(it.remindDaysBefore ?? 3)} ngày</div>
            </div>

            ${
              hasItems
                ? `<div class="tracker-po-items-box" style="margin-top:0;">
                    ${renderLineItemsTable(it.lineItems, {
                      deliveryLocation: "",
                      totalCartons: it.totalCartons,
                      totalQuantity: totalQty,
                      currency: it.currency,
                      showUnitPrice: true
                    })}
                  </div>`
                : `
                  <div class="tracker-detail-empty-items">
                    <div><strong>Đơn này chưa có bảng chi tiết từng mã hàng &amp; số lượng.</strong></div>
                    ${it.notes ? `<div style="white-space:pre-line;color:var(--text-primary);">${esc(it.notes)}</div>` : ""}
                    <div>Bạn có thể nạp lại file PDF / Ảnh / Excel của đơn PO này để AI tự động điền đầy đủ mã hàng và số lượng vào đây:</div>
                    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                      <label class="pdf-file-picker-label" for="trkDetReparseInput">
                        <span>📎 Chọn file PO để cập nhật mã hàng</span>
                        <input type="file" id="trkDetReparseInput" class="pdf-file-picker-input" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,.xlsx,.xls,.csv,.txt" />
                      </label>
                    </div>
                  </div>
                `
            }

            <div id="trkDetStatus" class="sb-feedback-box hidden"></div>

            <div class="tracker-modal-footer" style="justify-content:space-between;">
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" id="trkDetCopyBtn" class="btn btn-outline btn-sm">📋 Copy đơn hàng</button>
                ${
                  hasItems
                    ? `<label class="pdf-file-picker-label" for="trkDetReparseInput" style="height:34px;font-size:0.8rem;">
                        <span>🔄 Nạp lại file PO</span>
                        <input type="file" id="trkDetReparseInput" class="pdf-file-picker-input" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,.xlsx,.xls,.csv,.txt" />
                      </label>`
                    : ""
                }
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" id="trkDetEditBtn" class="btn btn-outline btn-sm">✏️ Sửa</button>
                <button type="button" id="trkDetCloseBottom" class="btn btn-primary btn-sm">Đóng</button>
              </div>
            </div>
          </div>
        </div>
      `;

      modal.querySelector("#trkDetCloseTop")?.addEventListener("click", close);
      modal.querySelector("#trkDetCloseBottom")?.addEventListener("click", close);
      modal.querySelector("#trkDetEditBtn")?.addEventListener("click", () => {
        close();
        onEdit?.();
      });

      modal.querySelector("#trkDetCopyBtn")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(buildCopyText(current));
          notify?.("📋 Đã sao chép chi tiết đơn hàng (sẵn sàng dán vào Zalo)!");
        } catch {
          notify?.("Không sao chép được tự động.");
        }
      });

      modal.querySelector("#trkDetReparseInput")?.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const stEl = modal.querySelector("#trkDetStatus");
        const setSt = (msg, cls = "is-info") => {
          if (!stEl) return;
          stEl.classList.remove("hidden", "is-info", "is-success", "is-error");
          stEl.classList.add(cls);
          stEl.textContent = msg;
        };

        try {
          setSt(`Đang đọc lại file "${file.name}" để trích xuất mã hàng & số lượng...`, "is-info");
          const lower = String(file.name || "").toLowerCase();
          let text = "";
          let media = null;

          if (/\.(xlsx|xls)$/i.test(lower)) {
            const XLSX = await window.DhpToolsShared?.ensureXlsxLib?.();
            const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
            text = wb.SheetNames.slice(0, 3)
              .map((n) => `[Sheet: ${n}]\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`)
              .join("\n\n")
              .slice(0, 14000);
          } else if (/\.(csv|txt)$/i.test(lower)) {
            text = (await file.text()).slice(0, 14000);
          } else if (lower.endsWith(".pdf") || /^application\/(x-)?pdf$/i.test(file.type || "")) {
            const pdfOut = await extractPdfSharedForDetail(file);
            if (pdfOut) {
              text = pdfOut.fullText || "";
              if (pdfOut.pageImageB64) {
                media = { base64: pdfOut.pageImageB64, mimeType: "image/jpeg", fileName: file.name };
              }
            }
          } else {
            const dataUrl = await new Promise((resolve) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ""));
              r.readAsDataURL(file);
            });
            media = {
              base64: dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl,
              mimeType: file.type || "image/png",
              fileName: file.name
            };
          }

          const res = await window.DhpTrackerApi.parsePo({
            text,
            media,
            today: Cal.getTodayIsoLocal()
          });
          const parsed = res?.ok && Array.isArray(res.items) ? res.items[0] : null;
          if (!parsed) {
            setSt(res?.error || "Chưa trích xuất được chi tiết từ file PO này.", "is-error");
            return;
          }

          setSt("Đang lưu chi tiết đơn hàng & cập nhật Google Calendar...", "is-info");
          const updated = await onUpdateItem?.({
            kind: "document",
            name: parsed.name || current.name,
            docCode: parsed.docCode || current.docCode,
            vendor: parsed.vendor || current.vendor,
            dueDate: parsed.dueDate || current.dueDate,
            amount: parsed.amount !== null && parsed.amount !== undefined ? parsed.amount : current.amount,
            currency: parsed.currency || current.currency || "VND",
            billingCycle: "once",
            cycleInterval: 1,
            remindDaysBefore: current.remindDaysBefore ?? 3,
            deliveryLocation: parsed.deliveryLocation || "",
            totalCartons: parsed.totalCartons ?? null,
            totalQuantity: parsed.totalQuantity ?? null,
            lineItems: Array.isArray(parsed.lineItems) ? parsed.lineItems : [],
            notes: parsed.notes || current.notes,
            syncCalendar: current.syncCalendar !== false
          });
          if (updated) {
            current = updated;
            renderDetail();
          }
        } catch {
          setSt("Lỗi khi đọc lại file PO. Bạn thử lại nhé.", "is-error");
        }
      });
    }

    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });

    renderDetail();
  }

  return {
    renderList,
    openItemModal,
    openPoAiModal,
    openOrderDetailModal
  };
})();
