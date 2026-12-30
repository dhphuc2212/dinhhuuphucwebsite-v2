window.DhpDispatchExport = (function () {
  const Data = window.DhpDispatchData;
  const Shared = window.DhpToolsShared;

  const esc = (s) => (Shared?.esc ? Shared.esc(s) : String(s || ""));
  const MANUAL_RECEIVE_DATE_DISPLAY = "...... / ...... / ............";
  let cachedLogoBuffer = null;

  async function loadLogoBuffer() {
    if (cachedLogoBuffer) return cachedLogoBuffer;
    try {
      const res = await fetch(Data.COMPANY_INFO.logoUrl, { cache: "force-cache" });
      if (!res.ok) return null;
      cachedLogoBuffer = await res.arrayBuffer();
      return cachedLogoBuffer;
    } catch {
      return null;
    }
  }

  function colLetter(n) {
    let s = "";
    let num = Number(n);
    while (num > 0) {
      const rem = (num - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      num = Math.floor((num - 1) / 26);
    }
    return s;
  }

  function intOrDecNumFmt(val) {
    const n = Number(val);
    return Number.isFinite(n) && Math.abs(n - Math.round(n)) < 1e-9 ? "#,##0" : "#,##0.##";
  }

  function intOrDecPctFmt(pct) {
    const n = Number(pct);
    return Number.isFinite(n) && Math.abs(n - Math.round(n)) < 1e-9 ? "0%" : "0.##%";
  }

  function resolveActiveOptionalCols(slip) {
    const vis = Data.normalizeVisibleCols(
      slip?.visibleCols,
      slip?.showPricing !== undefined ? slip.showPricing : true
    );
    return Data.OPTIONAL_COLUMNS.filter((c) => Boolean(vis[c.key]));
  }

  function buildSlipPreviewHtml(slip) {
    const C = Data.COMPANY_INFO;
    const { filledItems, totalBags, totalKg, totalAmount } = Data.computeSlipTotals(slip.items || []);
    const activeOptCols = resolveActiveOptionalCols(slip);
    const warehouseText = String(slip.warehouse || Data.DEFAULT_WAREHOUSE).trim() || Data.DEFAULT_WAREHOUSE;
    const warehouseDisplay = warehouseText.startsWith("(") ? warehouseText : `(${warehouseText})`;

    // Build full visual column list with proportional % widths summing to 100% across A4 Landscape
    const visualCols = [
      { key: "stt", headerHtml: "STT", weight: 6 },
      { key: "name", headerHtml: "TÊN SẢN PHẨM", weight: 34 },
      ...activeOptCols
    ];
    const totalWeight = visualCols.reduce((s, c) => s + c.weight, 0) || 1;
    const widthPct = (w) => `${((w / totalWeight) * 100).toFixed(2)}%`;

    const theadHtml = `
      <tr>
        ${visualCols
          .map((c) => `<th style="width:${widthPct(c.weight)};">${c.headerHtml}</th>`)
          .join("")}
      </tr>`;

    const renderCellHtml = (colKey, it, idx) => {
      switch (colKey) {
        case "stt":
          return `<td class="pxk-c">${idx + 1}</td>`;
        case "name":
          return `<td class="pxk-l pxk-prod-name">${esc(it.name)}</td>`;
        case "packKg":
          return `<td class="pxk-c">${esc(Data.formatNumber(it.packKg))}</td>`;
        case "qtyBags":
          return `<td class="pxk-c pxk-bold">${esc(Data.formatNumber(it.qtyBags))}</td>`;
        case "totalKg":
          return `<td class="pxk-c">${esc(Data.formatNumber(it.totalKg))}</td>`;
        case "unitPrice":
          return `<td class="pxk-r">${esc(Data.formatCurrency(it.unitPrice))}</td>`;
        case "discountPct":
          return `<td class="pxk-c">${esc(Data.formatPercent(it.discountPct))}</td>`;
        case "discountedPrice":
          return `<td class="pxk-r">${esc(Data.formatCurrency(it.discountedPrice))}</td>`;
        case "lineTotal":
          return `<td class="pxk-r pxk-bold">${esc(Data.formatCurrency(it.lineTotal))}</td>`;
        case "note":
          return `<td class="pxk-l pxk-note-cell">${esc(it.note || "")}</td>`;
        default:
          return `<td></td>`;
      }
    };

    const rowsHtml = filledItems.length
      ? filledItems
          .map((it, idx) => `<tr>${visualCols.map((c) => renderCellHtml(c.key, it, idx)).join("")}</tr>`)
          .join("")
      : `<tr><td colspan="${visualCols.length}" class="pxk-c pxk-empty-row">Chưa có sản phẩm nào có số lượng &gt; 0. Hãy nhập số lượng (gói) ở bảng trên.</td></tr>`;

    // Build dynamic Total Row aligned under whatever summable columns are active
    const summableKeys = new Set(["qtyBags", "totalKg", "lineTotal"]);
    const firstSummableIdx = visualCols.findIndex((c) => summableKeys.has(c.key));
    const labelSpan = firstSummableIdx > 0 ? firstSummableIdx : 2;
    const tfootCells = [`<td colspan="${labelSpan}" class="pxk-c pxk-bold">TỔNG:</td>`];
    for (let i = labelSpan; i < visualCols.length; i++) {
      const k = visualCols[i].key;
      if (k === "qtyBags") {
        tfootCells.push(`<td class="pxk-c pxk-bold">${filledItems.length ? esc(Data.formatNumber(totalBags)) : ""}</td>`);
      } else if (k === "totalKg") {
        tfootCells.push(`<td class="pxk-c pxk-bold">${filledItems.length ? esc(Data.formatNumber(totalKg)) : ""}</td>`);
      } else if (k === "lineTotal") {
        tfootCells.push(`<td class="pxk-r pxk-bold">${filledItems.length ? esc(Data.formatCurrency(totalAmount)) : ""}</td>`);
      } else {
        tfootCells.push(`<td></td>`);
      }
    }
    const tfootHtml = `<tr class="pxk-total-row">${tfootCells.join("")}</tr>`;

    return `
      <div class="pxk-paper">
        <div class="pxk-paper-header">
          <div class="pxk-paper-logo-wrap">
            <img src="${esc(C.logoUrl)}" alt="Gạo Ông Du" class="pxk-paper-logo" crossorigin="anonymous" />
          </div>
          <div class="pxk-paper-company">
            <div class="pxk-co-name">${esc(C.name)}</div>
            <div>Địa chỉ: ${esc(C.address)}</div>
            <div>Điện thoại: ${esc(C.phone)}</div>
            <div>Web: ${esc(C.web)}</div>
          </div>
        </div>

        <div class="pxk-paper-title-block">
          <div class="pxk-paper-title">PHIẾU XUẤT KHO</div>
          <div class="pxk-paper-warehouse">${esc(warehouseDisplay)}</div>
        </div>

        <table class="pxk-info-grid">
          <tbody>
            <tr>
              <td class="pxk-info-lbl">Khách hàng:</td>
              <td class="pxk-info-val pxk-bold">${esc(slip.customerName || "")}</td>
              <td class="pxk-info-lbl pxk-info-lbl-r">Ngày giao hàng:</td>
              <td class="pxk-info-val-r">${esc(Data.formatDateDisplay(slip.deliveryDate))}</td>
            </tr>
            <tr>
              <td class="pxk-info-lbl">Người nhận:</td>
              <td class="pxk-info-val">${esc(slip.receiverName || "")}</td>
              <td class="pxk-info-lbl pxk-info-lbl-r">Ngày nhận hàng:</td>
              <td class="pxk-info-val-r pxk-manual-date">${MANUAL_RECEIVE_DATE_DISPLAY}</td>
            </tr>
            <tr>
              <td class="pxk-info-lbl">Địa chỉ:</td>
              <td class="pxk-info-val">${esc(slip.address || "")}</td>
              <td class="pxk-info-lbl pxk-info-lbl-r">SĐT:</td>
              <td class="pxk-info-val-r">${esc(slip.phone || "")}</td>
            </tr>
            <tr>
              <td class="pxk-info-lbl">Ghi chú:</td>
              <td class="pxk-info-val" colspan="3">${esc(slip.generalNote || "")}</td>
            </tr>
          </tbody>
        </table>

        <table class="pxk-items-table">
          <thead>
            ${theadHtml}
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            ${tfootHtml}
          </tfoot>
        </table>

        <div class="pxk-signatures">
          <div class="pxk-sig-col">
            <div class="pxk-sig-title">Thủ kho</div>
            <div class="pxk-sig-sub">(Ký, ghi rõ họ tên)</div>
            <div class="pxk-sig-space"></div>
          </div>
          <div class="pxk-sig-col">
            <div class="pxk-sig-title">Kế toán</div>
            <div class="pxk-sig-sub">(Ký, ghi rõ họ tên)</div>
            <div class="pxk-sig-space"></div>
          </div>
          <div class="pxk-sig-col">
            <div class="pxk-sig-title">Người bán</div>
            <div class="pxk-sig-sub">(Ký, ghi rõ họ tên)</div>
            <div class="pxk-sig-space"></div>
          </div>
          <div class="pxk-sig-col pxk-sig-col-wide">
            <div class="pxk-sig-title">Người nhận</div>
            <div class="pxk-sig-sub">(Ký và ghi rõ họ tên, xác nhận đã nhận đầy đủ hàng hóa)</div>
            <div class="pxk-sig-space"></div>
          </div>
        </div>
      </div>
    `;
  }

  function safeMerge(ws, startCol, row1, endCol, row2) {
    if (startCol === endCol && row1 === row2) return;
    ws.mergeCells(`${colLetter(startCol)}${row1}:${colLetter(endCol)}${row2}`);
  }

  function buildSignaturePartitions(totalGridCols) {
    const map = {
      11: [[1, 2], [3, 5], [6, 8], [9, 11]],
      10: [[1, 2], [3, 4], [5, 7], [8, 10]],
      9: [[1, 2], [3, 4], [5, 6], [7, 9]],
      8: [[1, 2], [3, 4], [5, 6], [7, 8]],
      7: [[1, 2], [3, 4], [5, 6], [7, 7]],
      6: [[1, 2], [3, 3], [4, 4], [5, 6]],
      5: [[1, 1], [2, 2], [3, 3], [4, 5]],
      4: [[1, 1], [2, 2], [3, 3], [4, 4]]
    };
    return map[totalGridCols] || null;
  }

  async function exportToExcel(slip) {
    const { filledItems, totalBags, totalKg, totalAmount } = Data.computeSlipTotals(slip.items || []);
    if (!filledItems.length) {
      throw new Error("Chưa có sản phẩm nào có số lượng > 0 để xuất Excel.");
    }

    const activeOptCols = resolveActiveOptionalCols(slip);
    const ExcelJS = await Shared.ensureExcelJsLib();
    const wb = new ExcelJS.Workbook();
    wb.creator = "dinhhuuphuc.com";
    wb.created = new Date();

    const ws = wb.addWorksheet("Phieu_Xuat_Kho", {
      pageSetup: {
        paperSize: 9, // A4
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        horizontalCentered: true,
        margins: {
          left: 0.35,
          right: 0.35,
          top: 0.4,
          bottom: 0.4,
          header: 0.15,
          footer: 0.15
        }
      },
      views: [{ showGridLines: true }]
    });

    const FONT_NAME = "Times New Roman";
    const thinBorder = {
      top: { style: "thin", color: { argb: "FF1E293B" } },
      left: { style: "thin", color: { argb: "FF1E293B" } },
      bottom: { style: "thin", color: { argb: "FF1E293B" } },
      right: { style: "thin", color: { argb: "FF1E293B" } }
    };

    // Grid layout: A = STT, B:C = TÊN SẢN PHẨM, D..(3 + activeOptCols.length) = selected optional columns
    // Total width always scales cleanly to ~150 chars to fill 100% of A4 Landscape
    const totalGridCols = 3 + activeOptCols.length;
    const lastColLetter = colLetter(totalGridCols);
    const TARGET_TOTAL_WIDTH = 150;

    const baseWeights = [
      { key: "stt", weight: 6, minW: 6 },
      { key: "prod1", weight: 18, minW: 16 },
      { key: "prod2", weight: 18, minW: 16 },
      ...activeOptCols.map((c) => ({ key: c.key, weight: c.weight, minW: c.minW || 11 }))
    ];
    const sumWeights = baseWeights.reduce((s, c) => s + c.weight, 0) || 1;

    ws.columns = baseWeights.map((c) => ({
      key: c.key,
      width: Math.max(c.minW, Math.round((c.weight / sumWeights) * TARGET_TOTAL_WIDTH * 10) / 10)
    }));

    // Map optional column keys -> 1-based Excel column index & letter
    const colIndexByKey = { stt: 1, name: 2 };
    const colLetterByKey = { stt: "A", name: "B" };
    activeOptCols.forEach((c, i) => {
      const idx = 4 + i;
      colIndexByKey[c.key] = idx;
      colLetterByKey[c.key] = colLetter(idx);
    });

    // Embed company logo at top-left (A1:B2)
    const logoBuffer = await loadLogoBuffer();
    if (logoBuffer) {
      try {
        const imgId = wb.addImage({
          buffer: logoBuffer,
          extension: "png"
        });
        ws.addImage(imgId, {
          tl: { col: 0.35, row: 0.15 },
          ext: { width: 92, height: 102 }
        });
      } catch {}
    }

    ws.getRow(1).height = 24;
    ws.getRow(2).height = 48;
    ws.getRow(3).height = 14;

    // Company Info merged C1:<last>2
    const C = Data.COMPANY_INFO;
    safeMerge(ws, 3, 1, totalGridCols, 2);
    const coCell = ws.getCell("C1");
    coCell.value = {
      richText: [
        { text: `${C.name}\n`, font: { name: FONT_NAME, size: 13, bold: true, color: { argb: "FF0F172A" } } },
        { text: `Địa chỉ: ${C.address}\n`, font: { name: FONT_NAME, size: 11, color: { argb: "FF1E293B" } } },
        { text: `Điện thoại: ${C.phone}\n`, font: { name: FONT_NAME, size: 11, color: { argb: "FF1E293B" } } },
        { text: `Web: ${C.web}`, font: { name: FONT_NAME, size: 11, italic: true, color: { argb: "FF047857" } } }
      ]
    };
    coCell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };

    // Title Row 4
    safeMerge(ws, 1, 4, totalGridCols, 4);
    const titleCell = ws.getCell("A4");
    titleCell.value = "PHIẾU XUẤT KHO";
    titleCell.font = { name: FONT_NAME, size: 18, bold: true, color: { argb: "FF0F172A" } };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(4).height = 30;

    // Warehouse Subtitle Row 5
    const warehouseText = String(slip.warehouse || Data.DEFAULT_WAREHOUSE).trim() || Data.DEFAULT_WAREHOUSE;
    safeMerge(ws, 1, 5, totalGridCols, 5);
    const whCell = ws.getCell("A5");
    whCell.value = warehouseText.startsWith("(") ? warehouseText : `(${warehouseText})`;
    whCell.font = { name: FONT_NAME, size: 11, italic: true, color: { argb: "FF334155" } };
    whCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(5).height = 20;

    // Header Info Rows 6..8 (adapts cleanly to any number of grid columns 3..11)
    const infoRows = [
      { r: 6, lLabel: "Khách hàng:", lVal: slip.customerName || "", lBold: true, rLabel: "Ngày giao hàng:", rVal: Data.formatDateDisplay(slip.deliveryDate) },
      { r: 7, lLabel: "Người nhận:", lVal: slip.receiverName || "", lBold: false, rLabel: "Ngày nhận hàng:", rVal: MANUAL_RECEIVE_DATE_DISPLAY },
      { r: 8, lLabel: "Địa chỉ:", lVal: slip.address || "", lBold: false, rLabel: "SĐT:", rVal: slip.phone || "" }
    ];

    for (const ir of infoRows) {
      ws.getRow(ir.r).height = 20;

      if (totalGridCols >= 9) {
        safeMerge(ws, 1, ir.r, 2, ir.r);
        safeMerge(ws, 3, ir.r, 6, ir.r);
        safeMerge(ws, 7, ir.r, 8, ir.r);
        safeMerge(ws, 9, ir.r, totalGridCols, ir.r);
        ws.getCell(ir.r, 1).value = ir.lLabel;
        ws.getCell(ir.r, 3).value = ir.lVal;
        ws.getCell(ir.r, 7).value = ir.rLabel;
        ws.getCell(ir.r, 9).value = ir.rVal;
        ws.getCell(ir.r, 1).font = { name: FONT_NAME, size: 11, bold: true };
        ws.getCell(ir.r, 3).font = { name: FONT_NAME, size: 11, bold: ir.lBold };
        ws.getCell(ir.r, 7).font = { name: FONT_NAME, size: 11, bold: true };
        ws.getCell(ir.r, 9).font = { name: FONT_NAME, size: 11 };
        ws.getCell(ir.r, 1).alignment = { vertical: "middle", horizontal: "left" };
        ws.getCell(ir.r, 3).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        ws.getCell(ir.r, 7).alignment = { vertical: "middle", horizontal: "right" };
        ws.getCell(ir.r, 9).alignment = { vertical: "middle", horizontal: "left" };
      } else if (totalGridCols >= 7) {
        safeMerge(ws, 1, ir.r, 2, ir.r);
        safeMerge(ws, 3, ir.r, 4, ir.r);
        safeMerge(ws, 6, ir.r, totalGridCols, ir.r);
        ws.getCell(ir.r, 1).value = ir.lLabel;
        ws.getCell(ir.r, 3).value = ir.lVal;
        ws.getCell(ir.r, 5).value = ir.rLabel;
        ws.getCell(ir.r, 6).value = ir.rVal;
        ws.getCell(ir.r, 1).font = { name: FONT_NAME, size: 11, bold: true };
        ws.getCell(ir.r, 3).font = { name: FONT_NAME, size: 11, bold: ir.lBold };
        ws.getCell(ir.r, 5).font = { name: FONT_NAME, size: 11, bold: true };
        ws.getCell(ir.r, 6).font = { name: FONT_NAME, size: 11 };
        ws.getCell(ir.r, 1).alignment = { vertical: "middle", horizontal: "left" };
        ws.getCell(ir.r, 3).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        ws.getCell(ir.r, 5).alignment = { vertical: "middle", horizontal: "right" };
        ws.getCell(ir.r, 6).alignment = { vertical: "middle", horizontal: "left" };
      } else if (totalGridCols >= 5) {
        safeMerge(ws, 1, ir.r, 2, ir.r);
        safeMerge(ws, 5, ir.r, totalGridCols, ir.r);
        ws.getCell(ir.r, 1).value = ir.lLabel;
        ws.getCell(ir.r, 3).value = ir.lVal;
        ws.getCell(ir.r, 4).value = ir.rLabel;
        ws.getCell(ir.r, 5).value = ir.rVal;
        ws.getCell(ir.r, 1).font = { name: FONT_NAME, size: 11, bold: true };
        ws.getCell(ir.r, 3).font = { name: FONT_NAME, size: 11, bold: ir.lBold };
        ws.getCell(ir.r, 4).font = { name: FONT_NAME, size: 11, bold: true };
        ws.getCell(ir.r, 5).font = { name: FONT_NAME, size: 11 };
        ws.getCell(ir.r, 1).alignment = { vertical: "middle", horizontal: "left" };
        ws.getCell(ir.r, 3).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        ws.getCell(ir.r, 4).alignment = { vertical: "middle", horizontal: "right" };
        ws.getCell(ir.r, 5).alignment = { vertical: "middle", horizontal: "left" };
      } else {
        // 3 or 4 grid cols fallback
        ws.getCell(ir.r, 1).value = ir.lLabel;
        ws.getCell(ir.r, 2).value = ir.lVal;
        safeMerge(ws, 3, ir.r, totalGridCols, ir.r);
        ws.getCell(ir.r, 3).value = `${ir.rLabel} ${ir.rVal}`.trim();
        ws.getCell(ir.r, 1).font = { name: FONT_NAME, size: 11, bold: true };
        ws.getCell(ir.r, 2).font = { name: FONT_NAME, size: 11, bold: ir.lBold };
        ws.getCell(ir.r, 3).font = { name: FONT_NAME, size: 11 };
        ws.getCell(ir.r, 1).alignment = { vertical: "middle", horizontal: "left" };
        ws.getCell(ir.r, 2).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        ws.getCell(ir.r, 3).alignment = { vertical: "middle", horizontal: "right" };
      }
    }

    // Row 9: Ghi chú chung
    ws.getRow(9).height = 20;
    safeMerge(ws, 1, 9, 2, 9);
    safeMerge(ws, 3, 9, totalGridCols, 9);
    const cNoteL = ws.getCell("A9");
    cNoteL.value = "Ghi chú:";
    cNoteL.font = { name: FONT_NAME, size: 11, bold: true };
    cNoteL.alignment = { vertical: "middle", horizontal: "left" };
    const cNoteV = ws.getCell("C9");
    cNoteV.value = slip.generalNote || "";
    cNoteV.font = { name: FONT_NAME, size: 11 };
    cNoteV.alignment = { vertical: "middle", horizontal: "left", wrapText: true };

    // Table Header Row 10
    ws.getRow(10).height = 34;
    ws.mergeCells("B10:C10");

    for (let colIdx = 1; colIdx <= totalGridCols; colIdx++) {
      const cell = ws.getRow(10).getCell(colIdx);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      cell.border = thinBorder;
      cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: "FF0F172A" } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    }
    ws.getCell("A10").value = "STT";
    ws.getCell("B10").value = "TÊN SẢN PHẨM";
    activeOptCols.forEach((c) => {
      ws.getCell(`${colLetterByKey[c.key]}10`).value = c.headerExcel;
    });

    // Data Rows (ONLY filled items with qtyBags > 0!)
    const startRow = 11;
    const packCol = colLetterByKey.packKg;
    const qtyCol = colLetterByKey.qtyBags;
    const priceCol = colLetterByKey.unitPrice;
    const discCol = colLetterByKey.discountPct;
    const afterCol = colLetterByKey.discountedPrice;

    filledItems.forEach((it, idx) => {
      const r = startRow + idx;
      const row = ws.getRow(r);
      row.height = 23;
      ws.mergeCells(`B${r}:C${r}`);

      for (let c = 1; c <= totalGridCols; c++) {
        const cell = row.getCell(c);
        cell.border = thinBorder;
        cell.font = { name: FONT_NAME, size: 11, color: { argb: "FF0F172A" } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      }

      row.getCell("A").value = idx + 1;
      row.getCell("B").value = it.name;
      row.getCell("B").alignment = { vertical: "middle", horizontal: "left", wrapText: true };

      for (const col of activeOptCols) {
        const colL = colLetterByKey[col.key];
        const cell = row.getCell(colL);

        if (col.key === "packKg") {
          cell.value = it.packKg;
          cell.numFmt = intOrDecNumFmt(it.packKg);
        } else if (col.key === "qtyBags") {
          cell.value = it.qtyBags;
          cell.numFmt = intOrDecNumFmt(it.qtyBags);
          cell.font = { name: FONT_NAME, size: 11, bold: true };
        } else if (col.key === "totalKg") {
          cell.value =
            packCol && qtyCol
              ? { formula: `${packCol}${r}*${qtyCol}${r}`, result: it.totalKg }
              : it.totalKg;
          cell.numFmt = intOrDecNumFmt(it.totalKg);
        } else if (col.key === "unitPrice") {
          cell.value = it.unitPrice;
          cell.alignment = { vertical: "middle", horizontal: "right" };
          cell.numFmt = "#,##0";
        } else if (col.key === "discountPct") {
          cell.value = it.discountPct / 100;
          cell.alignment = { vertical: "middle", horizontal: "center" };
          cell.numFmt = intOrDecPctFmt(it.discountPct);
        } else if (col.key === "discountedPrice") {
          cell.value =
            priceCol && discCol
              ? { formula: `ROUND(${priceCol}${r}*(1-${discCol}${r}),0)`, result: it.discountedPrice }
              : it.discountedPrice;
          cell.alignment = { vertical: "middle", horizontal: "right" };
          cell.numFmt = "#,##0";
        } else if (col.key === "lineTotal") {
          if (afterCol && qtyCol) {
            cell.value = { formula: `${afterCol}${r}*${qtyCol}${r}`, result: it.lineTotal };
          } else if (priceCol && discCol && qtyCol) {
            cell.value = { formula: `ROUND(${priceCol}${r}*(1-${discCol}${r}),0)*${qtyCol}${r}`, result: it.lineTotal };
          } else if (priceCol && qtyCol && it.discountPct === 0) {
            cell.value = { formula: `${priceCol}${r}*${qtyCol}${r}`, result: it.lineTotal };
          } else {
            cell.value = it.lineTotal;
          }
          cell.alignment = { vertical: "middle", horizontal: "right" };
          cell.numFmt = "#,##0";
          cell.font = { name: FONT_NAME, size: 11, bold: true };
        } else if (col.key === "note") {
          cell.value = it.note || "";
          cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        }
      }
    });

    // Total Row
    const lastDataRow = startRow + filledItems.length - 1;
    const totalRowIdx = lastDataRow + 1;
    const totalRow = ws.getRow(totalRowIdx);
    totalRow.height = 25;

    for (let c = 1; c <= totalGridCols; c++) {
      const cell = totalRow.getCell(c);
      cell.border = thinBorder;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
      cell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: "FF0F172A" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    }

    const summableGridIdxs = ["qtyBags", "totalKg", "lineTotal"]
      .map((k) => colIndexByKey[k])
      .filter((n) => Number.isInteger(n))
      .sort((a, b) => a - b);

    const mergeEndForTotalLabel =
      summableGridIdxs.length > 0 ? Math.max(3, summableGridIdxs[0] - 1) : 3;
    safeMerge(ws, 1, totalRowIdx, mergeEndForTotalLabel, totalRowIdx);
    totalRow.getCell("A").value = "TỔNG:";

    if (colLetterByKey.qtyBags) {
      const colL = colLetterByKey.qtyBags;
      totalRow.getCell(colL).value = { formula: `SUM(${colL}${startRow}:${colL}${lastDataRow})`, result: totalBags };
      totalRow.getCell(colL).numFmt = intOrDecNumFmt(totalBags);
    }
    if (colLetterByKey.totalKg) {
      const colL = colLetterByKey.totalKg;
      totalRow.getCell(colL).value = { formula: `SUM(${colL}${startRow}:${colL}${lastDataRow})`, result: totalKg };
      totalRow.getCell(colL).numFmt = intOrDecNumFmt(totalKg);
    }
    if (colLetterByKey.lineTotal) {
      const colL = colLetterByKey.lineTotal;
      totalRow.getCell(colL).value = { formula: `SUM(${colL}${startRow}:${colL}${lastDataRow})`, result: totalAmount };
      totalRow.getCell(colL).numFmt = "#,##0";
      totalRow.getCell(colL).alignment = { vertical: "middle", horizontal: "right" };
    }

    // Signatures Block + Generous Handwritten Signing Space (~3.5cm / 5 blank rows included in printArea)
    const sigTitleRowIdx = totalRowIdx + 2;
    const sigSubRowIdx = totalRowIdx + 3;
    ws.getRow(sigTitleRowIdx).height = 20;
    ws.getRow(sigSubRowIdx).height = 28;

    const partitions = buildSignaturePartitions(totalGridCols);
    const sigMeta = partitions
      ? [
          { span: partitions[0], title: "Thủ kho", sub: "(Ký, ghi rõ họ tên)" },
          { span: partitions[1], title: "Kế toán", sub: "(Ký, ghi rõ họ tên)" },
          { span: partitions[2], title: "Người bán", sub: "(Ký, ghi rõ họ tên)" },
          { span: partitions[3], title: "Người nhận", sub: "(Ký và ghi rõ họ tên, xác nhận đã nhận đầy đủ hàng hóa)" }
        ]
      : [
          { span: [1, 1], title: "Thủ kho", sub: "(Ký, ghi rõ họ tên)" },
          { span: [2, 2], title: "Kế toán / Người bán", sub: "(Ký, ghi rõ họ tên)" },
          { span: [3, 3], title: "Người nhận", sub: "(Ký và ghi rõ họ tên, xác nhận đã nhận đầy đủ hàng hóa)" }
        ];

    sigMeta.forEach((sc) => {
      const [c1, c2] = sc.span;
      safeMerge(ws, c1, sigTitleRowIdx, c2, sigTitleRowIdx);
      safeMerge(ws, c1, sigSubRowIdx, c2, sigSubRowIdx);

      const tCell = ws.getCell(sigTitleRowIdx, c1);
      tCell.value = sc.title;
      tCell.font = { name: FONT_NAME, size: 11, bold: true };
      tCell.alignment = { vertical: "middle", horizontal: "center" };

      const sCell = ws.getCell(sigSubRowIdx, c1);
      sCell.value = sc.sub;
      sCell.font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: "FF475569" } };
      sCell.alignment = { vertical: "top", horizontal: "center", wrapText: true };
    });

    // Reserve 5 rows (100pt total ≈ 3.5cm) below signature labels for physical signing
    const sigBottomRow = sigSubRowIdx + 5;
    for (let r = sigSubRowIdx + 1; r <= sigBottomRow; r++) {
      ws.getRow(r).height = 20;
    }
    ws.getCell(`A${sigBottomRow}`).value = " ";
    ws.pageSetup.printArea = `A1:${lastColLetter}${sigBottomRow}`;

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    Shared.downloadBlob(blob, Data.buildExportFilename(slip, "xlsx"));
    return true;
  }

  async function waitForImages(container) {
    const imgs = Array.from(container.querySelectorAll("img"));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise((resolve) => {
            if (img.complete) return resolve();
            img.onload = resolve;
            img.onerror = resolve;
          })
      )
    );
  }

  async function exportToPdf(slip) {
    const { filledItems } = Data.computeSlipTotals(slip.items || []);
    if (!filledItems.length) {
      throw new Error("Chưa có sản phẩm nào có số lượng > 0 để xuất PDF.");
    }

    const [html2canvas, PDFLib] = await Promise.all([
      Shared.ensureHtml2CanvasLib(),
      Shared.ensurePdfLib()
    ]);

    const stage = document.createElement("div");
    stage.className = "pxk-pdf-render-stage";
    stage.innerHTML = buildSlipPreviewHtml(slip);
    document.body.appendChild(stage);

    try {
      await waitForImages(stage);
      const paperEl = stage.querySelector(".pxk-paper") || stage;
      const canvas = await html2canvas(paperEl, {
        scale: 2.2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false
      });

      const pdfDoc = await PDFLib.PDFDocument.create();
      const pageW = 841.89;
      const pageH = 595.28;
      const margin = 22;
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;

      const scaleToFitW = availW / canvas.width;
      const renderedTotalH = canvas.height * scaleToFitW;

      if (renderedTotalH <= availH) {
        const pngDataUrl = canvas.toDataURL("image/png");
        const pngBytes = await fetch(pngDataUrl).then((r) => r.arrayBuffer());
        const pngImg = await pdfDoc.embedPng(pngBytes);
        const page = pdfDoc.addPage([pageW, pageH]);
        page.drawImage(pngImg, {
          x: margin,
          y: pageH - margin - renderedTotalH,
          width: availW,
          height: renderedTotalH
        });
      } else {
        const sliceCanvasH = Math.floor(availH / scaleToFitW);
        let yOffset = 0;
        while (yOffset < canvas.height) {
          const h = Math.min(sliceCanvasH, canvas.height - yOffset);
          const slice = document.createElement("canvas");
          slice.width = canvas.width;
          slice.height = h;
          const ctx2d = slice.getContext("2d");
          ctx2d.fillStyle = "#ffffff";
          ctx2d.fillRect(0, 0, slice.width, slice.height);
          ctx2d.drawImage(canvas, 0, yOffset, canvas.width, h, 0, 0, canvas.width, h);

          const pngBytes = await fetch(slice.toDataURL("image/png")).then((r) => r.arrayBuffer());
          const pngImg = await pdfDoc.embedPng(pngBytes);
          const drawH = h * scaleToFitW;
          const page = pdfDoc.addPage([pageW, pageH]);
          page.drawImage(pngImg, {
            x: margin,
            y: pageH - margin - drawH,
            width: availW,
            height: drawH
          });
          yOffset += h;
        }
      }

      const pdfBytes = await pdfDoc.save();
      Shared.downloadBytes(pdfBytes, Data.buildExportFilename(slip, "pdf"), "application/pdf");
      return true;
    } finally {
      stage.remove();
    }
  }

  function printSlipA4(slip) {
    const { filledItems } = Data.computeSlipTotals(slip.items || []);
    if (!filledItems.length) {
      throw new Error("Chưa có sản phẩm nào có số lượng > 0 để in.");
    }

    const win = window.open("", "_blank", "width=1160,height=800");
    if (!win) {
      throw new Error("Trình duyệt đang chặn cửa sổ bật lên. Hãy cho phép popup hoặc dùng nút Xuất PDF.");
    }

    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Phiếu xuất kho — ${esc(slip.customerName || "Gạo Ông Du")}</title>
  <style>
    @page { size: A4 landscape; margin: 9mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: #fff; color: #0f172a; font-family: "Times New Roman", Times, Georgia, serif; }
    .pxk-paper { width: 100%; background: #fff; color: #0f172a; padding: 8px 10px 16px; }
    .pxk-paper-header { display: flex; align-items: center; gap: 18px; margin-bottom: 6px; }
    .pxk-paper-logo { width: 88px; height: auto; object-fit: contain; display: block; }
    .pxk-paper-company { font-size: 13px; line-height: 1.42; }
    .pxk-co-name { font-size: 15px; font-weight: 700; letter-spacing: 0.01em; }
    .pxk-paper-title-block { text-align: center; margin: 4px 0 10px; }
    .pxk-paper-title { font-size: 21px; font-weight: 700; letter-spacing: 0.04em; }
    .pxk-paper-warehouse { font-size: 13px; font-style: italic; margin-top: 2px; }
    .pxk-info-grid { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 13px; }
    .pxk-info-grid td { padding: 2px 4px; vertical-align: top; }
    .pxk-info-lbl { width: 11%; font-weight: 700; white-space: nowrap; }
    .pxk-info-val { width: 49%; }
    .pxk-info-lbl-r { width: 14%; font-weight: 700; text-align: right; white-space: nowrap; padding-right: 8px; }
    .pxk-info-val-r { width: 26%; }
    .pxk-manual-date { letter-spacing: 0.03em; white-space: nowrap; }
    .pxk-items-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    .pxk-items-table th, .pxk-items-table td { border: 1px solid #1e293b; padding: 5px 6px; vertical-align: middle; }
    .pxk-items-table th { background: #e2e8f0; font-weight: 700; text-align: center; font-size: 11.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pxk-total-row td { background: #f1f5f9; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pxk-c { text-align: center; }
    .pxk-l { text-align: left; }
    .pxk-r { text-align: right; }
    .pxk-bold { font-weight: 700; }
    .pxk-signatures { display: grid; grid-template-columns: 1fr 1fr 1fr 1.35fr; gap: 12px; margin-top: 22px; text-align: center; page-break-inside: avoid; }
    .pxk-sig-title { font-size: 13px; font-weight: 700; }
    .pxk-sig-sub { font-size: 11px; font-style: italic; color: #475569; margin-top: 2px; }
    .pxk-sig-space { height: 96px; }
  </style>
</head>
<body>
  ${buildSlipPreviewHtml(slip)}
  <script>
    window.onload = function () {
      setTimeout(function () { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    return true;
  }

  return {
    MANUAL_RECEIVE_DATE_DISPLAY,
    buildSlipPreviewHtml,
    exportToExcel,
    exportToPdf,
    printSlipA4
  };
})();
