window.DhpToolsDispatchSlip = (function () {
  const Data = window.DhpDispatchData;
  const Export = window.DhpDispatchExport;
  const Shared = window.DhpToolsShared;

  const esc = (s) => (Shared?.esc ? Shared.esc(s) : String(s || ""));
  const notify = (msg) => Shared?.notify?.(msg);

  // Strictly in-memory state (zero localStorage)
  let savedSlips = [];
  let savedCustomers = [];
  let savedDefaults = null;
  let isAuthenticated = false;
  let currentSubTab = "editor"; // "editor" | "history"
  let editingSlipId = "";
  let productFilter = "";
  let historySearch = "";
  let isSaving = false;
  let hasLoadedHistory = false;
  let hasUserModifiedForm = false;
  let isPriceUnlocked = false;

  // Working form state
  let formState = createDefaultFormState();

  function createDefaultRows(discountPct = 0) {
    return Data.DEFAULT_PRODUCTS.map((p) => ({
      code: p.code,
      name: p.name,
      packKg: p.packKg,
      qtyBags: 0,
      unitPrice: p.unitPrice,
      discountPct: Number(discountPct) || 0,
      note: "",
      isCustom: false
    }));
  }

  function createDefaultFormState(defaultsOverride = null) {
    const def = defaultsOverride || savedDefaults;
    const today = Data.todayIso();
    const baseDiscount = Math.min(100, Math.max(0, Number(def?.customerDiscount) || 0));
    const visibleCols = Data.normalizeVisibleCols(def?.visibleCols, true);

    return {
      warehouse: def?.warehouse || Data.DEFAULT_WAREHOUSE,
      customerName: "",
      receiverName: "",
      address: "",
      deliveryDate: today,
      receiveDate: "",
      phone: "",
      generalNote: "",
      visibleCols,
      showPricing: Data.hasAnyPricingCol(visibleCols),
      customerDiscount: baseDiscount,
      rows: createDefaultRows(baseDiscount)
    };
  }

  function getMergedCustomerCatalog() {
    const map = new Map();
    const all = [...(Data.DEFAULT_CUSTOMERS || []), ...(savedCustomers || [])];
    for (const c of all) {
      const key = Data.normalizeSearch(c?.name || "");
      if (!key) continue;
      map.set(key, c);
    }
    return Array.from(map.values());
  }

  function buildCurrentSlipPayload() {
    const filledItems = formState.rows
      .map((r) => Data.calcItemMetrics(r))
      .filter((r) => String(r.name || "").trim() && Number(r.qtyBags) > 0);
    const visibleCols = Data.normalizeVisibleCols(formState.visibleCols, true);

    return {
      id: editingSlipId || undefined,
      warehouse: formState.warehouse || Data.DEFAULT_WAREHOUSE,
      customerName: formState.customerName || "",
      receiverName: formState.receiverName || "",
      address: formState.address || "",
      deliveryDate: formState.deliveryDate || "",
      receiveDate: "",
      phone: formState.phone || "",
      generalNote: formState.generalNote || "",
      visibleCols,
      showPricing: Data.hasAnyPricingCol(visibleCols),
      customerDiscount: Number(formState.customerDiscount) || 0,
      items: filledItems
    };
  }

  function loadSlipIntoForm(slip, asClone = false) {
    editingSlipId = asClone ? "" : slip.id || "";
    hasUserModifiedForm = true;
    isPriceUnlocked = false;
    const today = Data.todayIso();
    const baseDiscount = Number(slip.customerDiscount) || 0;
    const visibleCols = Data.normalizeVisibleCols(
      slip.visibleCols,
      slip.showPricing !== undefined ? slip.showPricing : true
    );

    const byName = new Map();
    (slip.items || []).forEach((it) => {
      const key = Data.normalizeSearch(it.name || "");
      if (key) byName.set(key, it);
    });

    const usedKeys = new Set();
    const rows = Data.DEFAULT_PRODUCTS.map((p) => {
      const key = Data.normalizeSearch(p.name);
      const match = byName.get(key);
      if (match) {
        usedKeys.add(key);
        return {
          code: p.code,
          name: p.name,
          packKg: Number(match.packKg) || p.packKg,
          qtyBags: Number(match.qtyBags) || 0,
          unitPrice: Number(match.unitPrice) >= 0 ? Number(match.unitPrice) : p.unitPrice,
          discountPct: Number(match.discountPct) || 0,
          note: match.note || "",
          isCustom: false
        };
      }
      return {
        code: p.code,
        name: p.name,
        packKg: p.packKg,
        qtyBags: 0,
        unitPrice: p.unitPrice,
        discountPct: baseDiscount,
        note: "",
        isCustom: false
      };
    });

    (slip.items || []).forEach((it) => {
      const key = Data.normalizeSearch(it.name || "");
      if (key && !usedKeys.has(key)) {
        rows.push({
          code: it.code || `CUSTOM_${Date.now().toString(36)}`,
          name: it.name || "",
          packKg: Number(it.packKg) || 1,
          qtyBags: Number(it.qtyBags) || 0,
          unitPrice: Number(it.unitPrice) || 0,
          discountPct: Number(it.discountPct) || 0,
          note: it.note || "",
          isCustom: true
        });
      }
    });

    formState = {
      warehouse: slip.warehouse || Data.DEFAULT_WAREHOUSE,
      customerName: slip.customerName || "",
      receiverName: slip.receiverName || "",
      address: slip.address || "",
      deliveryDate: asClone ? today : slip.deliveryDate || today,
      receiveDate: "",
      phone: slip.phone || "",
      generalNote: slip.generalNote || "",
      visibleCols,
      showPricing: Data.hasAnyPricingCol(visibleCols),
      customerDiscount: baseDiscount,
      rows
    };

    currentSubTab = "editor";
    syncAllEditorFields();
    renderProductRows();
    renderLiveSummaryAndPreview();
    renderSubTabs();
  }

  function syncColumnToggleChips() {
    const vis = Data.normalizeVisibleCols(formState.visibleCols, true);
    formState.visibleCols = vis;
    formState.showPricing = Data.hasAnyPricingCol(vis);

    document.querySelectorAll('input[data-col-toggle]').forEach((cb) => {
      const key = cb.dataset.colToggle;
      const checked = Boolean(vis[key]);
      cb.checked = checked;
      cb.closest(".pxk-col-chip")?.classList.toggle("is-checked", checked);
    });

    // Sync editor table column visibility cleanly (always keep qtyBags input accessible for typing!)
    const wrap = document.getElementById("pxkItemsEditorWrap");
    if (wrap) {
      const hideableInEditor = ["packKg", "totalKg", "unitPrice", "discountPct", "discountedPrice", "lineTotal", "note"];
      hideableInEditor.forEach((k) => {
        wrap.classList.toggle(`pxk-hide-${k}`, !vis[k]);
      });
    }

    const qtyHiddenTag = document.getElementById("pxkQtyHiddenTag");
    if (qtyHiddenTag) {
      qtyHiddenTag.classList.toggle("hidden", Boolean(vis.qtyBags));
    }
  }

  function renderDefaultSavedHint() {
    const hint = document.getElementById("pxkDefaultSavedHint");
    if (!hint) return;
    if (!savedDefaults) {
      hint.classList.add("hidden");
      hint.textContent = "";
      return;
    }
    const vis = Data.normalizeVisibleCols(savedDefaults.visibleCols, true);
    const activeNames = Data.OPTIONAL_COLUMNS.filter((c) => vis[c.key]).map((c) => c.label);
    const wh = savedDefaults.warehouse || Data.DEFAULT_WAREHOUSE;
    hint.classList.remove("hidden");
    hint.textContent = `⭐ Đang áp dụng mặc định đã lưu: ${wh} • Cột: STT, Tên SP${
      activeNames.length ? ", " + activeNames.join(", ") : ""
    }`;
  }

  function syncAllEditorFields() {
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v ?? "";
    };
    setVal("pxkWarehouseInput", formState.warehouse);
    setVal("pxkCustomerInput", formState.customerName);
    setVal("pxkReceiverInput", formState.receiverName);
    setVal("pxkAddressInput", formState.address);
    setVal("pxkDeliveryDateInput", formState.deliveryDate);
    setVal("pxkPhoneInput", formState.phone);
    setVal("pxkGeneralNoteInput", formState.generalNote);
    setVal("pxkGlobalDiscountInput", String(formState.customerDiscount || 0));

    const editBanner = document.getElementById("pxkEditingBanner");
    if (editBanner) {
      editBanner.classList.toggle("hidden", !editingSlipId);
    }

    document.querySelectorAll(".pxk-wh-chip").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.warehouse === formState.warehouse);
    });

    syncColumnToggleChips();
    renderDefaultSavedHint();
  }

  function renderSubTabs() {
    const editorPanel = document.getElementById("pxkEditorPane");
    const historyPanel = document.getElementById("pxkHistoryPane");
    const editorBtn = document.getElementById("pxkTabEditorBtn");
    const historyBtn = document.getElementById("pxkTabHistoryBtn");
    const countBadge = document.getElementById("pxkHistoryCountBadge");

    if (countBadge) countBadge.textContent = String(savedSlips.length);
    editorBtn?.classList.toggle("active", currentSubTab === "editor");
    historyBtn?.classList.toggle("active", currentSubTab === "history");
    editorPanel?.classList.toggle("hidden", currentSubTab !== "editor");
    historyPanel?.classList.toggle("hidden", currentSubTab !== "history");

    if (currentSubTab === "history") {
      renderHistoryList();
    }
  }

  function renderLiveSummaryAndPreview() {
    const slip = buildCurrentSlipPayload();
    const { itemCount, totalBags, totalKg, totalAmount } = Data.computeSlipTotals(slip.items);

    const countEl = document.getElementById("pxkStatItems");
    const bagsEl = document.getElementById("pxkStatBags");
    const kgEl = document.getElementById("pxkStatKg");
    const totalEl = document.getElementById("pxkStatAmount");

    if (countEl) countEl.textContent = `${itemCount} mã`;
    if (bagsEl) bagsEl.textContent = `${Data.formatNumber(totalBags)} gói`;
    if (kgEl) kgEl.textContent = `${Data.formatNumber(totalKg)} kg`;
    if (totalEl) {
      totalEl.textContent = slip.visibleCols?.lineTotal
        ? `${Data.formatCurrency(totalAmount)} đ`
        : "Đang ẩn Thành tiền";
    }

    const previewMount = document.getElementById("pxkLivePreviewPaper");
    if (previewMount) {
      previewMount.innerHTML = Export.buildSlipPreviewHtml(slip);
    }

    syncColumnToggleChips();
  }

  function syncPriceLockUI() {
    const lockBtn = document.getElementById("pxkTogglePriceLockBtn");
    const colIcon = document.getElementById("pxkPriceColLockIcon");
    if (lockBtn) {
      lockBtn.classList.toggle("is-unlocked", isPriceUnlocked);
      lockBtn.textContent = isPriceUnlocked ? "🔓 Đang mở khóa giá" : "🔒 Giá gốc đang khóa";
      lockBtn.title = isPriceUnlocked
        ? "Bấm để khóa lại cột Đơn giá gốc"
        : "Mở khóa nếu cần điều chỉnh đơn giá gốc cho phiếu này";
    }
    if (colIcon) {
      colIcon.textContent = isPriceUnlocked ? "🔓" : "🔒";
      colIcon.title = isPriceUnlocked ? "Đang mở khóa chỉnh sửa giá" : "Đang khóa chống sửa nhầm";
    }
  }

  function updateSingleRowComputedCells(rowIdx) {
    const tr = document.querySelector(`#pxkProductRowsBody tr[data-row-idx="${rowIdx}"]`);
    const row = formState.rows[rowIdx];
    if (!tr || !row) return;

    const m = Data.calcItemMetrics(row);
    tr.classList.toggle("is-filled", m.qtyBags > 0);

    const kgEl = tr.querySelector(".pxk-cell-kg");
    const afterEl = tr.querySelector(".pxk-cell-after");
    const totalEl = tr.querySelector(".pxk-cell-total");

    if (kgEl) kgEl.textContent = Data.formatNumber(m.totalKg);
    if (afterEl) afterEl.textContent = Data.formatCurrency(m.discountedPrice);
    if (totalEl) totalEl.textContent = m.qtyBags > 0 ? Data.formatCurrency(m.lineTotal) : "—";

    if (!row.isCustom) {
      const defPrice = Data.getDefaultUnitPrice(row.code || row.name);
      const isModified = defPrice !== null && Math.round(m.unitPrice) !== Math.round(defPrice);
      const priceInp = tr.querySelector('input[data-field="unitPrice"]');
      if (priceInp) {
        priceInp.classList.toggle("is-price-modified", isModified);
      }
      const resetBtn = tr.querySelector(".pxk-reset-price-btn");
      if (resetBtn) {
        resetBtn.classList.toggle("hidden", !isModified);
      }
    }
  }

  function renderProductRows() {
    const tbody = document.getElementById("pxkProductRowsBody");
    if (!tbody) return;

    syncPriceLockUI();
    const q = Data.normalizeSearch(productFilter);

    const html = formState.rows
      .map((row, idx) => {
        if (q && !Data.normalizeSearch(row.name).includes(q)) return "";
        const m = Data.calcItemMetrics(row);
        const isFilled = m.qtyBags > 0;
        const defaultPrice = row.isCustom ? null : Data.getDefaultUnitPrice(row.code || row.name);
        const isModified = defaultPrice !== null && Math.round(m.unitPrice) !== Math.round(defaultPrice);
        const isLockedField = !row.isCustom && !isPriceUnlocked;

        const nameCell = row.isCustom
          ? `<div class="pxk-custom-name-wrap">
               <input type="text" class="pxk-cell-input pxk-name-input" data-field="name" data-idx="${idx}" value="${esc(row.name)}" placeholder="Nhập tên sản phẩm..." />
               <button type="button" class="pxk-del-row-btn" data-remove-row="${idx}" title="Xóa dòng này">✕</button>
             </div>`
          : `<span class="pxk-fixed-prod-name">${esc(row.name)}</span>`;

        const packCell = row.isCustom
          ? `<input type="number" class="pxk-cell-input pxk-num-input" data-field="packKg" data-idx="${idx}" value="${m.packKg}" min="0" step="0.5" />`
          : `<span>${Data.formatNumber(m.packKg)}</span>`;

        const resetPriceBtnHtml =
          defaultPrice !== null
            ? `<button type="button" class="pxk-reset-price-btn ${isModified ? "" : "hidden"}" data-reset-price="${idx}" title="Khôi phục giá niêm yết (${esc(Data.formatCurrency(defaultPrice))}đ)">↺</button>`
            : "";

        return `
          <tr data-row-idx="${idx}" class="${isFilled ? "is-filled" : ""}">
            <td class="pxk-ed-c">${idx + 1}</td>
            <td class="pxk-ed-name">${nameCell}</td>
            <td class="pxk-ed-c" data-ed-col="packKg">${packCell}</td>
            <td class="pxk-ed-c" data-ed-col="qtyBags">
              <input
                type="number"
                class="pxk-cell-input pxk-qty-input"
                data-field="qtyBags"
                data-idx="${idx}"
                value="${m.qtyBags > 0 ? m.qtyBags : ""}"
                placeholder="0"
                min="0"
                step="any"
                inputmode="decimal"
              />
            </td>
            <td class="pxk-ed-c pxk-cell-kg" data-ed-col="totalKg">${Data.formatNumber(m.totalKg)}</td>
            <td class="pxk-ed-r" data-ed-col="unitPrice">
              <div class="pxk-price-cell-wrap">
                <input
                  type="number"
                  class="pxk-cell-input pxk-price-input ${isLockedField ? "is-locked" : ""} ${isModified ? "is-price-modified" : ""}"
                  data-field="unitPrice"
                  data-idx="${idx}"
                  value="${m.unitPrice}"
                  min="0"
                  step="500"
                  ${isLockedField ? "readonly" : ""}
                  title="${
                    isLockedField
                      ? "Đơn giá gốc đang khóa — bấm '🔒 Giá gốc đang khóa' ở trên để mở khóa nếu cần sửa"
                      : isModified
                      ? `Đang khác giá niêm yết (${Data.formatCurrency(defaultPrice)}đ)`
                      : "Đơn giá gốc (đang mở khóa)"
                  }"
                />
                ${resetPriceBtnHtml}
              </div>
            </td>
            <td class="pxk-ed-c" data-ed-col="discountPct">
              <input
                type="number"
                class="pxk-cell-input pxk-disc-input"
                data-field="discountPct"
                data-idx="${idx}"
                value="${m.discountPct}"
                min="0"
                max="100"
                step="0.5"
              />
            </td>
            <td class="pxk-ed-r pxk-cell-after" data-ed-col="discountedPrice">${Data.formatCurrency(m.discountedPrice)}</td>
            <td class="pxk-ed-r pxk-cell-total" data-ed-col="lineTotal">${m.qtyBags > 0 ? Data.formatCurrency(m.lineTotal) : "—"}</td>
            <td class="pxk-ed-note" data-ed-col="note">
              <input
                type="text"
                class="pxk-cell-input pxk-note-input"
                data-field="note"
                data-idx="${idx}"
                value="${esc(row.note || "")}"
                placeholder="Ghi chú..."
              />
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.innerHTML =
      html ||
      `<tr><td colspan="10" style="text-align:center;padding:16px;color:var(--text-muted);">Không có sản phẩm nào khớp với từ khóa "${esc(productFilter)}".</td></tr>`;

    tbody.querySelectorAll("input[data-field]").forEach((inp) => {
      if (inp.type === "number") {
        inp.addEventListener(
          "wheel",
          (e) => {
            if (document.activeElement === inp) e.preventDefault();
          },
          { passive: false }
        );
      }

      if (inp.dataset.field === "unitPrice" && inp.readOnly) {
        inp.addEventListener("click", () => {
          notify("Đơn giá gốc đang khóa tránh sửa nhầm — bấm '🔒 Giá gốc đang khóa' phía trên để mở khóa.");
        });
      }

      inp.addEventListener("input", () => {
        if (inp.readOnly) return;
        hasUserModifiedForm = true;
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.field;
        const row = formState.rows[idx];
        if (!row) return;

        if (field === "name" || field === "note") {
          row[field] = inp.value;
        } else {
          const val = parseFloat(inp.value);
          row[field] = Number.isFinite(val) && val >= 0 ? val : 0;
          if (field === "discountPct" && row[field] > 100) row[field] = 100;
        }

        updateSingleRowComputedCells(idx);
        renderLiveSummaryAndPreview();
      });

      if (inp.dataset.field === "qtyBags") {
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const allQty = Array.from(tbody.querySelectorAll('input[data-field="qtyBags"]'));
            const curPos = allQty.indexOf(inp);
            if (curPos >= 0 && curPos + 1 < allQty.length) {
              allQty[curPos + 1].focus();
              allQty[curPos + 1].select();
            }
          }
        });
      }
    });

    tbody.querySelectorAll("[data-reset-price]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.resetPrice);
        const row = formState.rows[idx];
        if (!row) return;
        const defPrice = Data.getDefaultUnitPrice(row.code || row.name);
        if (defPrice === null) return;
        row.unitPrice = defPrice;
        renderProductRows();
        renderLiveSummaryAndPreview();
        notify(`↺ Đã khôi phục giá niêm yết ${Data.formatCurrency(defPrice)}đ cho "${row.name}".`);
      });
    });

    tbody.querySelectorAll("[data-remove-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.removeRow);
        if (Number.isInteger(idx) && formState.rows[idx]?.isCustom) {
          formState.rows.splice(idx, 1);
          renderProductRows();
          renderLiveSummaryAndPreview();
        }
      });
    });

    syncColumnToggleChips();
  }

  function renderCustomerSuggestions(queryText) {
    const box = document.getElementById("pxkCustomerSuggestBox");
    if (!box) return;

    const catalog = getMergedCustomerCatalog();
    if (!catalog.length) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    const q = Data.normalizeSearch(queryText);
    const matched = q
      ? catalog.filter((c) => Data.normalizeSearch(c.name).includes(q)).slice(0, 8)
      : catalog.slice(0, 8);

    if (!matched.length) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    box.classList.remove("hidden");
    box.innerHTML = matched
      .map(
        (c, i) => `
        <button type="button" class="pxk-suggest-item" data-cust-idx="${i}">
          <span class="pxk-suggest-name">${esc(c.name)}</span>
          <span class="pxk-suggest-badge">CK ${esc(Data.formatPercent(c.discountPct))}</span>
        </button>`
      )
      .join("");

    box.querySelectorAll(".pxk-suggest-item").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const picked = matched[Number(btn.dataset.custIdx)];
        if (!picked) return;
        applySelectedCustomer(picked);
        box.classList.add("hidden");
      });
    });
  }

  function applySelectedCustomer(cust) {
    hasUserModifiedForm = true;
    formState.customerName = cust.name || "";
    if (cust.receiverName) formState.receiverName = cust.receiverName;
    if (cust.address) formState.address = cust.address;
    if (cust.phone) formState.phone = cust.phone;
    const disc = Math.min(100, Math.max(0, Number(cust.discountPct) || 0));
    formState.customerDiscount = disc;
    formState.rows.forEach((r) => {
      r.discountPct = disc;
    });

    syncAllEditorFields();
    renderProductRows();
    renderLiveSummaryAndPreview();
    notify(`Đã chọn khách "${cust.name}" — tự áp dụng chiết khấu ${Data.formatPercent(disc)}.`);
  }

  async function handleSaveCustomerPreset() {
    if (!isAuthenticated) {
      notify("Vui lòng đăng nhập Google để lưu khách hàng & mức chiết khấu.");
      return;
    }
    const name = String(formState.customerName || "").trim();
    if (!name) {
      notify("Hãy nhập tên khách hàng trước khi lưu.");
      return;
    }
    try {
      const res = await window.DhpApi.request("/api/dispatch/customers", {
        method: "POST",
        body: JSON.stringify({
          customer: {
            name,
            discountPct: Number(formState.customerDiscount) || 0,
            receiverName: formState.receiverName || "",
            address: formState.address || "",
            phone: formState.phone || ""
          }
        })
      });
      if (res?.ok) {
        savedCustomers = Array.isArray(res.customers) ? res.customers : savedCustomers;
        notify(`✅ Đã lưu "${name}" (CK ${Data.formatPercent(formState.customerDiscount)}) để gợi ý lần sau!`);
      } else {
        notify(res?.error || "Không thể lưu khách hàng lúc này.");
      }
    } catch {
      notify("Lỗi kết nối khi lưu khách hàng.");
    }
  }

  async function handleSaveDefaults() {
    const auth = window.CalendarApi?.getAuthState?.();
    if (!isAuthenticated && !auth?.isLoggedIn) {
      notify("Vui lòng đăng nhập Google ở góc trên để lưu cấu hình mặc định cho phiếu xuất kho.");
      return;
    }

    const btn = document.getElementById("pxkSaveDefaultBtn");
    const oldText = btn?.textContent || "⭐ Lưu mặc định phiếu";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Đang lưu...";
    }

    try {
      const payload = {
        warehouse: formState.warehouse || Data.DEFAULT_WAREHOUSE,
        visibleCols: Data.normalizeVisibleCols(formState.visibleCols, true),
        customerDiscount: Number(formState.customerDiscount) || 0
      };
      const res = await window.DhpApi.request("/api/dispatch/defaults", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      if (res?.ok && res.defaults) {
        savedDefaults = res.defaults;
        renderDefaultSavedHint();
        notify("⭐ Đã lưu cấu hình cột & kho mặc định cho Phiếu xuất kho!");
      } else {
        notify(res?.error || "Không thể lưu mặc định lúc này.");
      }
    } catch {
      notify("Lỗi kết nối khi lưu mặc định.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    }
  }

  async function fetchHistory({ silent = true } = {}) {
    try {
      const res = await window.DhpApi.request("/api/dispatch", { method: "GET" });
      isAuthenticated = Boolean(res?.authenticated);
      savedSlips = Array.isArray(res?.slips) ? res.slips : [];
      savedCustomers = Array.isArray(res?.customers) ? res.customers : [];

      if (res?.defaults && typeof res.defaults === "object") {
        savedDefaults = res.defaults;
        // Apply saved defaults automatically if the form is still untouched
        const hasAnyQty = formState.rows.some((r) => Number(r.qtyBags) > 0);
        if (!hasUserModifiedForm && !editingSlipId && !hasAnyQty && !formState.customerName) {
          formState = createDefaultFormState(savedDefaults);
          syncAllEditorFields();
          renderProductRows();
          renderLiveSummaryAndPreview();
        } else {
          renderDefaultSavedHint();
        }
      }

      hasLoadedHistory = true;
      renderSubTabs();
      updateAuthNotice();
    } catch {
      if (!silent) notify("Không tải được lịch sử phiếu xuất kho.");
    }
  }

  function updateAuthNotice() {
    const authPill = document.getElementById("pxkAuthStatusPill");
    if (!authPill) return;
    const auth = window.CalendarApi?.getAuthState?.();
    if (isAuthenticated || auth?.isLoggedIn) {
      authPill.textContent = `☁️ Đồng bộ lịch sử & mặc định (${auth?.userEmail || "Google"})`;
      authPill.classList.remove("is-guest");
    } else {
      authPill.textContent = "Đăng nhập Google để lưu mặc định & lịch sử phiếu";
      authPill.classList.add("is-guest");
    }
  }

  async function handleSaveSlip({ silent = false } = {}) {
    const payload = buildCurrentSlipPayload();
    if (!payload.items.length) {
      if (!silent) notify("Vui lòng nhập số lượng (gói) > 0 cho ít nhất 1 sản phẩm trước khi lưu.");
      return null;
    }
    if (!isAuthenticated) {
      if (!silent) notify("Bạn chưa đăng nhập Google nên chưa lưu được lịch sử (vẫn có thể Xuất Excel/PDF bình thường).");
      return null;
    }
    if (isSaving) return null;
    isSaving = true;

    const btn = document.getElementById("pxkSaveSlipBtn");
    const oldText = btn?.textContent || "💾 Lưu phiếu";
    if (btn && !silent) {
      btn.disabled = true;
      btn.textContent = "Đang lưu...";
    }

    try {
      const res = await window.DhpApi.request("/api/dispatch", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      if (res?.ok && res.slip) {
        editingSlipId = res.slip.id;
        savedSlips = [res.slip, ...savedSlips.filter((s) => s.id !== res.slip.id)];
        syncAllEditorFields();
        renderSubTabs();
        if (!silent) notify("✅ Đã lưu Phiếu xuất kho vào lịch sử tài khoản!");
        return res.slip;
      }
      if (!silent) notify(res?.error || "Không thể lưu phiếu xuất kho.");
      return null;
    } catch {
      if (!silent) notify("Lỗi kết nối khi lưu phiếu xuất kho.");
      return null;
    } finally {
      isSaving = false;
      if (btn && !silent) {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    }
  }

  async function handleDeleteSlip(id) {
    const slip = savedSlips.find((s) => s.id === id);
    if (!slip) return;
    if (!window.confirm(`Xóa vĩnh viễn phiếu xuất kho của "${slip.customerName || "Khách lẻ"}" (${Data.formatDateDisplay(slip.deliveryDate)})?`)) {
      return;
    }
    try {
      const res = await window.DhpApi.request(`/api/dispatch/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      if (res?.ok) {
        savedSlips = savedSlips.filter((s) => s.id !== id);
        if (editingSlipId === id) {
          editingSlipId = "";
          syncAllEditorFields();
        }
        renderSubTabs();
        notify("🗑️ Đã xóa phiếu xuất kho.");
      } else {
        notify(res?.error || "Không thể xóa phiếu lúc này.");
      }
    } catch {
      notify("Lỗi kết nối khi xóa phiếu.");
    }
  }

  function renderHistoryList() {
    const listEl = document.getElementById("pxkHistoryList");
    if (!listEl) return;

    if (!isAuthenticated) {
      listEl.innerHTML = `
        <div class="pxk-history-empty">
          <strong>Chưa đăng nhập tài khoản Google</strong>
          <p>Đăng nhập Google để tự động lưu lịch sử các phiếu xuất kho, mở sửa, nhân bản và xuất lại Excel/PDF trên mọi thiết bị.</p>
          <button type="button" id="pxkLoginHistoryBtn" class="btn btn-primary btn-sm">Đăng nhập Google →</button>
        </div>`;
      listEl.querySelector("#pxkLoginHistoryBtn")?.addEventListener("click", () => {
        window.CalendarApi?.login?.(true, "tools");
      });
      return;
    }

    const q = Data.normalizeSearch(historySearch);
    const filtered = q
      ? savedSlips.filter((s) => {
          const itemNames = (s.items || []).map((i) => i.name).join(" ");
          const hay = Data.normalizeSearch(
            `${s.customerName || ""} ${s.receiverName || ""} ${s.warehouse || ""} ${s.deliveryDate || ""} ${s.phone || ""} ${itemNames}`
          );
          return hay.includes(q);
        })
      : savedSlips;

    if (!filtered.length) {
      listEl.innerHTML = q
        ? `<div class="pxk-history-empty"><p>Không tìm thấy phiếu nào khớp với "<strong>${esc(historySearch)}</strong>".</p></div>`
        : `<div class="pxk-history-empty"><strong>Chưa có phiếu xuất kho nào được lưu</strong><p>Khi bạn bấm "💾 Lưu phiếu" (hoặc xuất Excel/PDF), phiếu sẽ xuất hiện tại đây để mở lại hoặc nhân bản nhanh.</p></div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((s) => {
        const totals = s.totals || Data.computeSlipTotals(s.items || []);
        const vis = Data.normalizeVisibleCols(s.visibleCols, s.showPricing !== undefined ? s.showPricing : true);
        const summaryItems = (s.items || [])
          .slice(0, 3)
          .map((i) => `${i.name} (×${Data.formatNumber(i.qtyBags)})`)
          .join(", ");
        const moreCount = (s.items || []).length > 3 ? ` +${s.items.length - 3} mã` : "";
        const moneyBadge = vis.lineTotal
          ? `<span class="pxk-hist-money">${Data.formatCurrency(totals.totalAmount)} đ</span>`
          : `<span class="pxk-hist-noprice">Ẩn thành tiền</span>`;

        return `
          <div class="pxk-hist-card">
            <div class="pxk-hist-top">
              <div class="pxk-hist-main">
                <div class="pxk-hist-customer">${esc(s.customerName || "Khách lẻ (chưa nhập tên)")}</div>
                <div class="pxk-hist-meta">
                  <span>🏭 ${esc(s.warehouse || Data.DEFAULT_WAREHOUSE)}</span>
                  <span>📅 Giao: ${esc(Data.formatDateDisplay(s.deliveryDate) || "—")}</span>
                  ${s.phone ? `<span>📞 ${esc(s.phone)}</span>` : ""}
                </div>
              </div>
              <div class="pxk-hist-right">
                ${moneyBadge}
                <div class="pxk-hist-qty">${totals.itemCount || (s.items || []).length} mã • ${Data.formatNumber(totals.totalBags)} gói • ${Data.formatNumber(totals.totalKg)} kg</div>
              </div>
            </div>
            <div class="pxk-hist-items-line">${esc(summaryItems + moreCount)}</div>
            <div class="pxk-hist-actions">
              <button type="button" class="btn btn-outline btn-sm" data-pxk-edit="${esc(s.id)}">✏️ Mở / Sửa</button>
              <button type="button" class="btn btn-outline btn-sm" data-pxk-clone="${esc(s.id)}">📋 Nhân bản</button>
              <button type="button" class="btn btn-outline btn-sm" data-pxk-xlsx="${esc(s.id)}">📗 Excel</button>
              <button type="button" class="btn btn-outline btn-sm" data-pxk-pdf="${esc(s.id)}">📕 PDF</button>
              <button type="button" class="btn btn-outline btn-sm pxk-btn-danger" data-pxk-del="${esc(s.id)}">🗑️ Xóa</button>
            </div>
          </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-pxk-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slip = savedSlips.find((x) => x.id === btn.dataset.pxkEdit);
        if (slip) {
          loadSlipIntoForm(slip, false);
          notify("Đã mở phiếu để chỉnh sửa.");
        }
      });
    });

    listEl.querySelectorAll("[data-pxk-clone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slip = savedSlips.find((x) => x.id === btn.dataset.pxkClone);
        if (slip) {
          loadSlipIntoForm(slip, true);
          notify("Đã nhân bản sang phiếu mới (ngày hôm nay).");
        }
      });
    });

    listEl.querySelectorAll("[data-pxk-xlsx]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slip = savedSlips.find((x) => x.id === btn.dataset.pxkXlsx);
        if (!slip) return;
        await runExportAction(btn, () => Export.exportToExcel(slip), "✅ Đã xuất lại file Excel A4 ngang!");
      });
    });

    listEl.querySelectorAll("[data-pxk-pdf]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slip = savedSlips.find((x) => x.id === btn.dataset.pxkPdf);
        if (!slip) return;
        await runExportAction(btn, () => Export.exportToPdf(slip), "✅ Đã xuất lại file PDF A4 ngang!");
      });
    });

    listEl.querySelectorAll("[data-pxk-del]").forEach((btn) => {
      btn.addEventListener("click", () => handleDeleteSlip(btn.dataset.pxkDel));
    });
  }

  async function runExportAction(btn, fn, successMsg) {
    const oldText = btn?.textContent || "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Đang tạo...";
    }
    try {
      await fn();
      notify(successMsg);
    } catch (err) {
      notify(err?.message || "Không thể xuất file lúc này.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    }
  }

  function bindEvents() {
    if (!document.getElementById("toolGroupDispatch")) return;

    document.getElementById("pxkTabEditorBtn")?.addEventListener("click", () => {
      currentSubTab = "editor";
      renderSubTabs();
    });
    document.getElementById("pxkTabHistoryBtn")?.addEventListener("click", () => {
      currentSubTab = "history";
      renderSubTabs();
      if (!hasLoadedHistory) fetchHistory({ silent: false });
    });

    // Warehouse quick chips & editable input
    document.querySelectorAll(".pxk-wh-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        hasUserModifiedForm = true;
        formState.warehouse = btn.dataset.warehouse || Data.DEFAULT_WAREHOUSE;
        syncAllEditorFields();
        renderLiveSummaryAndPreview();
      });
    });

    document.getElementById("pxkWarehouseInput")?.addEventListener("input", (e) => {
      hasUserModifiedForm = true;
      formState.warehouse = e.target.value;
      document.querySelectorAll(".pxk-wh-chip").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.warehouse === formState.warehouse);
      });
      renderLiveSummaryAndPreview();
    });

    // Fast-type customer input with instant autocomplete suggestions
    const custInput = document.getElementById("pxkCustomerInput");
    if (custInput) {
      custInput.addEventListener("input", (e) => {
        hasUserModifiedForm = true;
        formState.customerName = e.target.value;
        renderCustomerSuggestions(formState.customerName);
        renderLiveSummaryAndPreview();
      });
      custInput.addEventListener("focus", () => {
        renderCustomerSuggestions(formState.customerName);
      });
      custInput.addEventListener("blur", () => {
        setTimeout(() => {
          document.getElementById("pxkCustomerSuggestBox")?.classList.add("hidden");
        }, 160);
      });
    }

    document.getElementById("pxkSaveCustomerBtn")?.addEventListener("click", handleSaveCustomerPreset);

    // Other metadata inputs
    const bindSimple = (id, key) => {
      document.getElementById(id)?.addEventListener("input", (e) => {
        hasUserModifiedForm = true;
        formState[key] = e.target.value;
        renderLiveSummaryAndPreview();
      });
    };
    bindSimple("pxkReceiverInput", "receiverName");
    bindSimple("pxkAddressInput", "address");
    bindSimple("pxkDeliveryDateInput", "deliveryDate");
    bindSimple("pxkPhoneInput", "phone");
    bindSimple("pxkGeneralNoteInput", "generalNote");

    // Global customer discount (%)
    document.getElementById("pxkGlobalDiscountInput")?.addEventListener("input", (e) => {
      hasUserModifiedForm = true;
      const val = parseFloat(e.target.value);
      const clean = Number.isFinite(val) ? Math.min(100, Math.max(0, val)) : 0;
      formState.customerDiscount = clean;
      formState.rows.forEach((r) => {
        r.discountPct = clean;
      });
      renderProductRows();
      renderLiveSummaryAndPreview();
    });

    // Per-column toggle chips
    document.querySelectorAll("input[data-col-toggle]").forEach((cb) => {
      cb.addEventListener("change", () => {
        hasUserModifiedForm = true;
        const key = cb.dataset.colToggle;
        if (!key) return;
        formState.visibleCols = Data.normalizeVisibleCols(formState.visibleCols, true);
        formState.visibleCols[key] = Boolean(cb.checked);
        formState.showPricing = Data.hasAnyPricingCol(formState.visibleCols);
        renderLiveSummaryAndPreview();
      });
    });

    // Quick column presets
    document.getElementById("pxkPresetAllBtn")?.addEventListener("click", () => {
      hasUserModifiedForm = true;
      formState.visibleCols = Data.normalizeVisibleCols(null, true);
      formState.showPricing = true;
      renderLiveSummaryAndPreview();
    });

    document.getElementById("pxkPresetQtyOnlyBtn")?.addEventListener("click", () => {
      hasUserModifiedForm = true;
      formState.visibleCols = Data.normalizeVisibleCols(null, false);
      formState.showPricing = false;
      renderLiveSummaryAndPreview();
    });

    // Save Default slip config button
    document.getElementById("pxkSaveDefaultBtn")?.addEventListener("click", handleSaveDefaults);

    // Product quick filter, price lock toggle & actions
    document.getElementById("pxkProductFilterInput")?.addEventListener("input", (e) => {
      productFilter = e.target.value || "";
      renderProductRows();
    });

    document.getElementById("pxkTogglePriceLockBtn")?.addEventListener("click", () => {
      if (!isPriceUnlocked) {
        const ok = window.confirm(
          "Mở khóa cột Đơn giá gốc để chỉnh sửa giá cho phiếu này?\nCác dòng sửa khác giá niêm yết sẽ được đánh dấu màu cam và tự khóa lại sau khi tạo phiếu mới hoặc xuất file."
        );
        if (!ok) return;
        isPriceUnlocked = true;
        renderProductRows();
        notify("🔓 Đã mở khóa cột Đơn giá gốc. Các ô sửa khác giá niêm yết sẽ hiện viền cam.");
      } else {
        isPriceUnlocked = false;
        renderProductRows();
        notify("🔒 Đã khóa lại cột Đơn giá gốc.");
      }
    });

    document.getElementById("pxkAddCustomRowBtn")?.addEventListener("click", () => {
      const auth = window.CalendarApi?.getAuthState?.();
      if (!isAuthenticated && !auth?.isLoggedIn) {
        notify("Vui lòng đăng nhập Google để sử dụng tính năng Thêm mã mới.");
        return;
      }
      hasUserModifiedForm = true;
      formState.rows.push({
        code: `CUSTOM_${Date.now().toString(36)}`,
        name: "",
        packKg: 1,
        qtyBags: 1,
        unitPrice: 0,
        discountPct: Number(formState.customerDiscount) || 0,
        note: "",
        isCustom: true
      });
      productFilter = "";
      const fInput = document.getElementById("pxkProductFilterInput");
      if (fInput) fInput.value = "";
      renderProductRows();
      renderLiveSummaryAndPreview();
      const customInputs = document.querySelectorAll("#pxkProductRowsBody .pxk-name-input");
      customInputs[customInputs.length - 1]?.focus();
    });

    document.getElementById("pxkResetQtyBtn")?.addEventListener("click", () => {
      formState.rows.forEach((r) => {
        r.qtyBags = 0;
        r.note = "";
      });
      renderProductRows();
      renderLiveSummaryAndPreview();
      notify("Đã đưa số lượng các mã về 0.");
    });

    document.getElementById("pxkNewSlipBtn")?.addEventListener("click", () => {
      editingSlipId = "";
      hasUserModifiedForm = false;
      isPriceUnlocked = false;
      formState = createDefaultFormState(savedDefaults);
      syncAllEditorFields();
      renderProductRows();
      renderLiveSummaryAndPreview();
      notify(savedDefaults ? "Đã tạo phiếu mới theo cấu hình mặc định đã lưu." : "Đã tạo phiếu xuất kho trắng mới.");
    });

    document.getElementById("pxkSaveSlipBtn")?.addEventListener("click", () => handleSaveSlip({ silent: false }));

    document.getElementById("pxkExportExcelBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const slip = buildCurrentSlipPayload();
      await runExportAction(btn, async () => {
        await Export.exportToExcel(slip);
        if (isAuthenticated) handleSaveSlip({ silent: true });
        if (isPriceUnlocked) {
          isPriceUnlocked = false;
          renderProductRows();
        }
      }, "✅ Đã tải xuống Phiếu xuất kho Excel (.xlsx) chuẩn A4 ngang!");
    });

    document.getElementById("pxkExportPdfBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const slip = buildCurrentSlipPayload();
      await runExportAction(btn, async () => {
        await Export.exportToPdf(slip);
        if (isAuthenticated) handleSaveSlip({ silent: true });
        if (isPriceUnlocked) {
          isPriceUnlocked = false;
          renderProductRows();
        }
      }, "✅ Đã tải xuống Phiếu xuất kho PDF chuẩn A4 ngang!");
    });

    document.getElementById("pxkPrintA4Btn")?.addEventListener("click", () => {
      try {
        Export.printSlipA4(buildCurrentSlipPayload());
      } catch (err) {
        notify(err?.message || "Không mở được cửa sổ in.");
      }
    });

    document.getElementById("pxkHistorySearchInput")?.addEventListener("input", (e) => {
      historySearch = e.target.value || "";
      renderHistoryList();
    });

    document.getElementById("pxkRefreshHistoryBtn")?.addEventListener("click", () => {
      fetchHistory({ silent: false });
    });

    syncAllEditorFields();
    renderProductRows();
    renderLiveSummaryAndPreview();
    renderSubTabs();
    updateAuthNotice();
  }

  async function onActivate() {
    updateAuthNotice();
    await fetchHistory({ silent: true });
  }

  return {
    bindEvents,
    onActivate,
    fetchHistory
  };
})();
