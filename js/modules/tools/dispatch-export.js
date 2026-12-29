window.DhpDispatchExport = (function () {
  const Data = window.DhpDispatchData;
  const Shared = window.DhpToolsShared;

  const esc = (s) => (Shared?.esc ? Shared.esc(s) : String(s || ""));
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

  function buildSlipPreviewHtml(slip) {
    const C = Data.COMPANY_INFO;
    const { filledItems, totalBags, totalKg, totalAmount } = Data.computeSlipTotals(slip.items || []);
    const showPricing = Boolean(slip.showPricing);
    const warehouseText = String(slip.warehouse || Data.DEFAULT_WAREHOUSE).trim() || Data.DEFAULT_WAREHOUSE;
    const warehouseDisplay = warehouseText.startsWith("(") ? warehouseText : `(${warehouseText})`;

    const rowsHtml = filledItems.length
      ? filledItems
          .map((it, idx) => {
            const priceCell = showPricing ? Data.formatCurrency(it.unitPrice) : "";
            const discPctCell = showPricing ? Data.formatPercent(it.discountPct) : "";
            const discPriceCell = showPricing ? Data.formatCurrency(it.discountedPrice) : "";
            const totalCell = showPricing ? Data.formatCurrency(it.lineTotal) : "";
            return `
              <tr>
                <td class="pxk-c">${idx + 1}</td>
                <td class="pxk-l pxk-prod-name">${esc(it.name)}</td>
                <td class="pxk-c">${esc(Data.formatNumber(it.packKg))}</td>
                <td class="pxk-c pxk-bold">${esc(Data.formatNumber(it.qtyBags))}</td>
                <td class="pxk-c">${esc(Data.formatNumber(it.totalKg))}</td>
                <td class="pxk-r">${esc(priceCell)}</td>
                <td class="pxk-c">${esc(discPctCell)}</td>
                <td class="pxk-r">${esc(discPriceCell)}</td>
                <td class="pxk-r pxk-bold">${esc(totalCell)}</td>
                <td class="pxk-l pxk-note-cell">${esc(it.note || "")}</td>
              </tr>`;
          })
          .join("")
      : `
          <tr>
            <td colspan="10" class="pxk-c pxk-empty-row">Chưa có sản phẩm nào có số lượng &gt; 0. Hãy nhập số lượng (gói) ở bảng trên.</td>
          </tr>`;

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
              <td class="pxk-info-val-r">${esc(Data.formatDateDisplay(slip.receiveDate))}</td>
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
            <tr>
              <th style="width:4%;">STT</th>
              <th style="width:22%;">TÊN SẢN PHẨM</th>
              <th style="width:7%;">ĐÓNG GÓI<br/>(KG/1 TÚI)</th>
              <th style="width:8%;">SỐ LƯỢNG<br/>(GÓI)</th>
              <th style="width:8%;">SỐ LƯỢNG<br/>(KG)</th>
              <th style="width:9%;">ĐƠN GIÁ</th>
              <th style="width:7%;">CHIẾT<br/>KHẤU</th>
              <th style="width:10%;">GIÁ SAU<br/>CHIẾT KHẤU</th>
              <th style="width:11%;">THÀNH TIỀN</th>
              <th style="width:14%;">GHI CHÚ</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr class="pxk-total-row">
              <td colspan="3" class="pxk-c pxk-bold">TỔNG:</td>
              <td class="pxk-c pxk-bold">${filledItems.length ? esc(Data.formatNumber(totalBags)) : ""}</td>
              <td class="pxk-c pxk-bold">${filledItems.length ? esc(Data.formatNumber(totalKg)) : ""}</td>
              <td></td>
              <td></td>
              <td></td>
              <td class="pxk-r pxk-bold">${showPricing && filledItems.length ? esc(Data.formatCurrency(totalAmount)) : ""}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>

        <div class="pxk-signatures">
          <div class="pxk-sig-col">
            <div class="pxk-sig-title">Thủ kho</div>
            <div class="pxk-sig-sub">(Ký, ghi rõ họ tên)</div>
          </div>
          <div class="pxk-sig-col">
            <div class="pxk-sig-title">Kế toán</div>
            <div class="pxk-sig-sub">(Ký, ghi rõ họ tên)</div>
          </div>
          <div class="pxk-sig-col">
            <div class="pxk-sig-title">Người bán</div>
            <div class="pxk-sig-sub">(Ký, ghi rõ họ tên)</div>
          </div>
          <div class="pxk-sig-col pxk-sig-col-wide">
            <div class="pxk-sig-title">Người nhận</div>
            <div class="pxk-sig-sub">(Ký và ghi rõ họ tên, xác nhận đã nhận đầy đủ hàng hóa)</div>
          </div>
        </div>
      </div>
    `;
  }

  async function exportToExcel(slip) {
    const { filledItems, totalBags, totalKg, totalAmount } = Data.computeSlipTotals(slip.items || []);
    if (!filledItems.length) {
      throw new Error("Chưa có sản phẩm nào có số lượng > 0 để xuất Excel.");
    }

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

    // 11 columns A..K tailored cleanly for A4 Landscape (1 page wide)
    ws.columns = [
      { key: "stt", width: 6 },       // A: STT
      { key: "prod1", width: 17 },    // B: TÊN SẢN PHẨM (merged B:C)
      { key: "prod2", width: 17 },    // C: TÊN SẢN PHẨM
      { key: "pack", width: 11 },     // D: ĐÓNG GÓI (KG/1 TÚI)
      { key: "qty", width: 11 },      // E: SỐ LƯỢNG (GÓI)
      { key: "kg", width: 12 },       // F: SỐ LƯỢNG (KG)
      { key: "price", width: 13 },    // G: ĐƠN GIÁ
      { key: "disc", width: 11 },     // H: CHIẾT KHẤU
      { key: "after", width: 14 },    // I: GIÁ SAU CHIẾT KHẤU
      { key: "total", width: 16 },    // J: THÀNH TIỀN
      { key: "note", width: 18 }      // K: GHI CHÚ
    ];

    // Embed company logo at top-left (A1:B3)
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

    // Company Info merged C1:K2
    const C = Data.COMPANY_INFO;
    ws.mergeCells("C1:K2");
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
    ws.mergeCells("A4:K4");
    const titleCell = ws.getCell("A4");
    titleCell.value = "PHIẾU XUẤT KHO";
    titleCell.font = { name: FONT_NAME, size: 18, bold: true, color: { argb: "FF0F172A" } };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(4).height = 30;

    // Warehouse Subtitle Row 5
    const warehouseText = String(slip.warehouse || Data.DEFAULT_WAREHOUSE).trim() || Data.DEFAULT_WAREHOUSE;
    ws.mergeCells("A5:K5");
    const whCell = ws.getCell("A5");
    whCell.value = warehouseText.startsWith("(") ? warehouseText : `(${warehouseText})`;
    whCell.font = { name: FONT_NAME, size: 11, italic: true, color: { argb: "FF334155" } };
    whCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(5).height = 20;

    // Header Info Rows 6..9
    const infoRows = [
      { r: 6, lLabel: "Khách hàng:", lVal: slip.customerName || "", lBold: true, rLabel: "Ngày giao hàng:", rVal: Data.formatDateDisplay(slip.deliveryDate) },
      { r: 7, lLabel: "Người nhận:", lVal: slip.receiverName || "", lBold: false, rLabel: "Ngày nhận hàng:", rVal: Data.formatDateDisplay(slip.receiveDate) },
      { r: 8, lLabel: "Địa chỉ:", lVal: slip.address || "", lBold: false, rLabel: "SĐT:", rVal: slip.phone || "" }
    ];

    for (const ir of infoRows) {
      ws.getRow(ir.r).height = 20;
      ws.mergeCells(`A${ir.r}:B${ir.r}`);
      ws.mergeCells(`C${ir.r}:F${ir.r}`);
      ws.mergeCells(`G${ir.r}:H${ir.r}`);
      ws.mergeCells(`I${ir.r}:K${ir.r}`);

      const cLL = ws.getCell(`A${ir.r}`);
      cLL.value = ir.lLabel;
      cLL.font = { name: FONT_NAME, size: 11, bold: true };
      cLL.alignment = { vertical: "middle", horizontal: "left" };

      const cLV = ws.getCell(`C${ir.r}`);
      cLV.value = ir.lVal;
      cLV.font = { name: FONT_NAME, size: 11, bold: ir.lBold };
      cLV.alignment = { vertical: "middle", horizontal: "left", wrapText: true };

      const cRL = ws.getCell(`G${ir.r}`);
      cRL.value = ir.rLabel;
      cRL.font = { name: FONT_NAME, size: 11, bold: true };
      cRL.alignment = { vertical: "middle", horizontal: "right" };

      const cRV = ws.getCell(`I${ir.r}`);
      cRV.value = ir.rVal;
      cRV.font = { name: FONT_NAME, size: 11 };
      cRV.alignment = { vertical: "middle", horizontal: "left" };
    }

    // Row 9: Ghi chú chung
    ws.getRow(9).height = 20;
    ws.mergeCells("A9:B9");
    ws.mergeCells("C9:K9");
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
    const headers = [
      { col: "A", text: "STT" },
      { col: "B", text: "TÊN SẢN PHẨM" },
      { col: "D", text: "ĐÓNG GÓI\n(KG/1 TÚI)" },
      { col: "E", text: "SỐ LƯỢNG\n(GÓI)" },
      { col: "F", text: "SỐ LƯỢNG\n(KG)" },
      { col: "G", text: "ĐƠN GIÁ" },
      { col: "H", text: "CHIẾT KHẤU" },
      { col: "I", text: "GIÁ SAU\nCHIẾT KHẤU" },
      { col: "J", text: "THÀNH TIỀN" },
      { col: "K", text: "GHI CHÚ" }
    ];

    for (let colIdx = 1; colIdx <= 11; colIdx++) {
      const cell = ws.getRow(10).getCell(colIdx);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      cell.border = thinBorder;
      cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: "FF0F172A" } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    }
    headers.forEach((h) => {
      ws.getCell(`${h.col}10`).value = h.text;
    });

    // Data Rows (ONLY filled items with qtyBags > 0!)
    const startRow = 11;
    const showPricing = Boolean(slip.showPricing);

    filledItems.forEach((it, idx) => {
      const r = startRow + idx;
      const row = ws.getRow(r);
      row.height = 23;
      ws.mergeCells(`B${r}:C${r}`);

      row.getCell("A").value = idx + 1;
      row.getCell("B").value = it.name;
      row.getCell("D").value = it.packKg;
      row.getCell("E").value = it.qtyBags;
      row.getCell("F").value = { formula: `D${r}*E${r}`, result: it.totalKg };

      if (showPricing) {
        row.getCell("G").value = it.unitPrice;
        row.getCell("H").value = it.discountPct / 100;
        row.getCell("I").value = { formula: `ROUND(G${r}*(1-H${r}),0)`, result: it.discountedPrice };
        row.getCell("J").value = { formula: `I${r}*E${r}`, result: it.lineTotal };
      } else {
        row.getCell("G").value = null;
        row.getCell("H").value = null;
        row.getCell("I").value = null;
        row.getCell("J").value = null;
      }

      row.getCell("K").value = it.note || "";

      for (let c = 1; c <= 11; c++) {
        const cell = row.getCell(c);
        cell.border = thinBorder;
        cell.font = { name: FONT_NAME, size: 11, color: { argb: "FF0F172A" } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      }

      row.getCell("B").alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      row.getCell("K").alignment = { vertical: "middle", horizontal: "left", wrapText: true };

      row.getCell("D").numFmt = "#,##0.##";
      row.getCell("E").numFmt = "#,##0.##";
      row.getCell("E").font = { name: FONT_NAME, size: 11, bold: true };
      row.getCell("F").numFmt = "#,##0.##";

      if (showPricing) {
        row.getCell("G").alignment = { vertical: "middle", horizontal: "right" };
        row.getCell("G").numFmt = "#,##0";
        row.getCell("H").alignment = { vertical: "middle", horizontal: "center" };
        row.getCell("H").numFmt = "0.##%";
        row.getCell("I").alignment = { vertical: "middle", horizontal: "right" };
        row.getCell("I").numFmt = "#,##0";
        row.getCell("J").alignment = { vertical: "middle", horizontal: "right" };
        row.getCell("J").numFmt = "#,##0";
        row.getCell("J").font = { name: FONT_NAME, size: 11, bold: true };
      }
    });

    // Total Row
    const lastDataRow = startRow + filledItems.length - 1;
    const totalRowIdx = lastDataRow + 1;
    const totalRow = ws.getRow(totalRowIdx);
    totalRow.height = 25;
    ws.mergeCells(`A${totalRowIdx}:D${totalRowIdx}`);

    for (let c = 1; c <= 11; c++) {
      const cell = totalRow.getCell(c);
      cell.border = thinBorder;
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
      cell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: "FF0F172A" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    }

    totalRow.getCell("A").value = "TỔNG:";
    totalRow.getCell("E").value = { formula: `SUM(E${startRow}:E${lastDataRow})`, result: totalBags };
    totalRow.getCell("E").numFmt = "#,##0.##";
    totalRow.getCell("F").value = { formula: `SUM(F${startRow}:F${lastDataRow})`, result: totalKg };
    totalRow.getCell("F").numFmt = "#,##0.##";

    if (showPricing) {
      totalRow.getCell("J").value = { formula: `SUM(J${startRow}:J${lastDataRow})`, result: totalAmount };
      totalRow.getCell("J").numFmt = "#,##0";
      totalRow.getCell("J").alignment = { vertical: "middle", horizontal: "right" };
    }

    // Signatures Row
    const sigTitleRowIdx = totalRowIdx + 2;
    const sigSubRowIdx = totalRowIdx + 3;
    ws.getRow(sigTitleRowIdx).height = 20;
    ws.getRow(sigSubRowIdx).height = 28;

    const sigCols = [
      { range: `A${sigTitleRowIdx}:B${sigTitleRowIdx}`, subRange: `A${sigSubRowIdx}:B${sigSubRowIdx}`, title: "Thủ kho", sub: "(Ký, ghi rõ họ tên)" },
      { range: `C${sigTitleRowIdx}:E${sigTitleRowIdx}`, subRange: `C${sigSubRowIdx}:E${sigSubRowIdx}`, title: "Kế toán", sub: "(Ký, ghi rõ họ tên)" },
      { range: `F${sigTitleRowIdx}:H${sigTitleRowIdx}`, subRange: `F${sigSubRowIdx}:H${sigSubRowIdx}`, title: "Người bán", sub: "(Ký, ghi rõ họ tên)" },
      { range: `I${sigTitleRowIdx}:K${sigTitleRowIdx}`, subRange: `I${sigSubRowIdx}:K${sigSubRowIdx}`, title: "Người nhận", sub: "(Ký và ghi rõ họ tên, xác nhận đã nhận đầy đủ hàng hóa)" }
    ];

    sigCols.forEach((sc) => {
      ws.mergeCells(sc.range);
      ws.mergeCells(sc.subRange);
      const tCell = ws.getCell(sc.range.split(":")[0]);
      tCell.value = sc.title;
      tCell.font = { name: FONT_NAME, size: 11, bold: true };
      tCell.alignment = { vertical: "middle", horizontal: "center" };

      const sCell = ws.getCell(sc.subRange.split(":")[0]);
      sCell.value = sc.sub;
      sCell.font = { name: FONT_NAME, size: 9.5, italic: true, color: { argb: "FF475569" } };
      sCell.alignment = { vertical: "top", horizontal: "center", wrapText: true };
    });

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

    // Mount an isolated crisp A4 Landscape stage off-screen (1122px ≈ 297mm @ 96dpi)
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
      // Exact A4 Landscape dimensions in PDF points: 297mm × 210mm = 841.89 × 595.28 pt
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
        // Multi-page vertical slicing if user adds many custom items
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
    .pxk-paper { width: 100%; background: #fff; color: #0f172a; padding: 8px 10px; }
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
    .pxk-items-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    .pxk-items-table th, .pxk-items-table td { border: 1px solid #1e293b; padding: 5px 6px; vertical-align: middle; }
    .pxk-items-table th { background: #e2e8f0; font-weight: 700; text-align: center; font-size: 11.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pxk-total-row td { background: #f1f5f9; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pxk-c { text-align: center; }
    .pxk-l { text-align: left; }
    .pxk-r { text-align: right; }
    .pxk-bold { font-weight: 700; }
    .pxk-signatures { display: grid; grid-template-columns: 1fr 1fr 1fr 1.35fr; gap: 12px; margin-top: 20px; text-align: center; page-break-inside: avoid; }
    .pxk-sig-title { font-size: 13px; font-weight: 700; }
    .pxk-sig-sub { font-size: 11px; font-style: italic; color: #475569; margin-top: 2px; }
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
    buildSlipPreviewHtml,
    exportToExcel,
    exportToPdf,
    printSlipA4
  };
})();
