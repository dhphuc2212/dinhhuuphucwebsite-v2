window.createDhpPdfEdit = function (ctx) {
  const {
    pdfFiles,
    esc,
    notify,
    setStatus,
    requirePdfCount,
    parsePageRanges,
    renderTextToPngBytes,
    dataUrlToUint8,
    isAsciiSafe,
    encodeWinAnsiSafe
  } = ctx;
  const deps = ctx.deps;

  const editorState = {
    pageNum: 1,
    totalPages: 0,
    mode: "signature",
    overlays: [],
    sigDataUrl: "",
    uploadedImgUrl: "",
    viewportW: 1,
    viewportH: 1
  };

  const redactState = {
    pageNum: 1,
    totalPages: 0,
    boxes: [],
    drawing: false,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0
  };

  function reset() {
    editorState.overlays = [];
    editorState.pageNum = 1;
    editorState.totalPages = 0;
    redactState.boxes = [];
    redactState.pageNum = 1;
    redactState.totalPages = 0;
    redactState.drawing = false;
  }

  /* =========================================================
     TOOL 9: SIGN, ADD TEXT & LOGO (INTERACTIVE PDF EDITOR)
     ========================================================= */
  function renderSignAnnotateStage(bodyEl) {
    bodyEl.innerHTML = `
      <div class="pdf-editor-toolbar">
        <button type="button" id="psEdPrev" class="btn btn-outline btn-sm">◀</button>
        <span id="psEdPageLabel" style="font-size:0.8rem;font-weight:700;">Trang 0 / 0</span>
        <button type="button" id="psEdNext" class="btn btn-outline btn-sm">▶</button>
        <select id="psEdMode" class="tool-select" style="width:auto;">
          <option value="signature">✍️ Ký tay (vẽ bảng ký)</option>
          <option value="text">🔤 Chèn văn bản / Chữ ký gõ</option>
          <option value="image">🖼️ Chèn ảnh / Con dấu / Logo</option>
        </select>
        <label style="font-size:0.78rem;display:inline-flex;align-items:center;gap:4px;">
          Cỡ: <input type="range" id="psEdScale" min="10" max="45" value="22" style="width:80px;" />
        </label>
        <button type="button" id="psEdUndo" class="btn btn-outline btn-sm">↩ Hoàn tác</button>
        <button type="button" id="psEdExport" class="btn btn-primary btn-sm">💾 Xuất PDF đã ký</button>
      </div>

      <div id="psEdSigBox" style="display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="ai-hint" style="margin:0;">1) Ký tay vào khung trắng bên dưới → 2) Bấm lên đúng vị trí trang PDF để đóng chữ ký.</span>
          <div style="display:flex;gap:6px;align-items:center;">
            <input type="color" id="psSigColor" value="#1d4ed8" style="width:30px;height:26px;border:none;background:none;" title="Màu mực ký" />
            <button type="button" id="psSigClearBtn" class="btn btn-outline btn-sm">Xóa nét ký</button>
          </div>
        </div>
        <canvas id="psSigPad" class="pdf-sig-pad" width="520" height="120"></canvas>
      </div>

      <div id="psEdTextBox" class="tool-row-3 hidden">
        <input type="text" id="psEdTextVal" class="tool-field" value="Đinh Hữu Phúc" placeholder="Nhập chữ cần chèn lên trang..." />
        <input type="number" id="psEdTextSize" class="tool-field" value="18" min="8" max="60" placeholder="Cỡ chữ (pt)" />
        <input type="color" id="psEdTextColor" class="tool-field" value="#0f172a" style="height:38px;padding:3px;" />
      </div>

      <div id="psEdImgBox" class="hidden" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <input type="file" id="psEdImgInput" accept="image/png,image/jpeg,image/webp" />
        <span class="ai-hint" style="margin:0;">Chọn ảnh logo/con dấu PNG trong suốt rồi bấm lên trang PDF để đặt.</span>
      </div>

      <div class="pdf-canvas-viewport">
        <div class="pdf-canvas-stack">
          <canvas id="psEdBaseCanvas"></canvas>
          <canvas id="psEdOverlayCanvas" class="pdf-overlay-canvas"></canvas>
        </div>
      </div>
    `;

    // Bind signature drawing pad
    const sigPad = document.getElementById("psSigPad");
    const sigCtx = sigPad.getContext("2d");
    let sigDrawing = false;
    const getPadPt = (e) => {
      const rect = sigPad.getBoundingClientRect();
      const cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
      const cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
      return [cx * (sigPad.width / rect.width), cy * (sigPad.height / rect.height)];
    };
    const startSig = (e) => {
      e.preventDefault();
      sigDrawing = true;
      const [x, y] = getPadPt(e);
      sigCtx.strokeStyle = document.getElementById("psSigColor")?.value || "#1d4ed8";
      sigCtx.lineWidth = 3;
      sigCtx.lineCap = "round";
      sigCtx.lineJoin = "round";
      sigCtx.beginPath();
      sigCtx.moveTo(x, y);
    };
    const moveSig = (e) => {
      if (!sigDrawing) return;
      e.preventDefault();
      const [x, y] = getPadPt(e);
      sigCtx.lineTo(x, y);
      sigCtx.stroke();
    };
    const endSig = () => {
      if (!sigDrawing) return;
      sigDrawing = false;
      editorState.sigDataUrl = sigPad.toDataURL("image/png");
    };
    sigPad.addEventListener("pointerdown", startSig);
    sigPad.addEventListener("pointermove", moveSig);
    sigPad.addEventListener("pointerup", endSig);
    sigPad.addEventListener("pointerleave", endSig);
    document.getElementById("psSigClearBtn").onclick = () => {
      sigCtx.clearRect(0, 0, sigPad.width, sigPad.height);
      editorState.sigDataUrl = "";
    };

    const modeSel = document.getElementById("psEdMode");
    modeSel.value = editorState.mode;
    const syncModeBoxes = () => {
      editorState.mode = modeSel.value;
      document.getElementById("psEdSigBox").classList.toggle("hidden", editorState.mode !== "signature");
      document.getElementById("psEdTextBox").classList.toggle("hidden", editorState.mode !== "text");
      document.getElementById("psEdImgBox").classList.toggle("hidden", editorState.mode !== "image");
    };
    modeSel.onchange = syncModeBoxes;
    syncModeBoxes();

    document.getElementById("psEdImgInput").onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        editorState.uploadedImgUrl = String(reader.result || "");
        notify("Đã nạp ảnh! Bấm trực tiếp lên trang PDF để đặt.");
      };
      reader.readAsDataURL(f);
    };

    document.getElementById("psEdPrev").onclick = () => {
      if (editorState.pageNum > 1) {
        editorState.pageNum--;
        renderEditorPage();
      }
    };
    document.getElementById("psEdNext").onclick = () => {
      if (editorState.pageNum < editorState.totalPages) {
        editorState.pageNum++;
        renderEditorPage();
      }
    };
    document.getElementById("psEdUndo").onclick = () => {
      editorState.overlays.pop();
      paintEditorOverlays();
    };
    document.getElementById("psEdExport").onclick = exportSignedPdf;

    // Click on page overlay to stamp item
    const ovCv = document.getElementById("psEdOverlayCanvas");
    ovCv.addEventListener("click", (e) => {
      if (!editorState.totalPages) return notify("Hãy chọn file PDF ở khung phía trên trước.");
      const rect = ovCv.getBoundingClientRect();
      const xNorm = (e.clientX - rect.left) / rect.width;
      const yNorm = (e.clientY - rect.top) / rect.height;
      const sizePct = Number(document.getElementById("psEdScale")?.value || 22) / 100;

      if (editorState.mode === "signature") {
        if (!editorState.sigDataUrl) return notify("Hãy vẽ chữ ký vào khung trắng trước khi bấm lên trang.");
        const wNorm = sizePct;
        const hNorm = wNorm * (120 / 520) * (ovCv.width / ovCv.height);
        editorState.overlays.push({
          pageIndex: editorState.pageNum - 1,
          type: "image",
          xNorm: Math.max(0, xNorm - wNorm / 2),
          yNorm: Math.max(0, yNorm - hNorm / 2),
          wNorm,
          hNorm,
          dataUrl: editorState.sigDataUrl
        });
      } else if (editorState.mode === "text") {
        const txt = (document.getElementById("psEdTextVal")?.value || "").trim();
        if (!txt) return notify("Hãy nhập chữ cần chèn.");
        const fSize = Number(document.getElementById("psEdTextSize")?.value || 18);
        const col = document.getElementById("psEdTextColor")?.value || "#0f172a";
        const rendered = renderTextToPngBytes(txt, { fontSize: fSize, color: col, fontWeight: "700", pad: 4, scale: 3 });
        const wNorm = Math.min(0.85, rendered.widthPt / Math.max(200, editorState.viewportW));
        const hNorm = Math.min(0.4, rendered.heightPt / Math.max(200, editorState.viewportH));
        editorState.overlays.push({
          pageIndex: editorState.pageNum - 1,
          type: "image",
          xNorm: Math.max(0, Math.min(1 - wNorm, xNorm - wNorm / 2)),
          yNorm: Math.max(0, Math.min(1 - hNorm, yNorm - hNorm / 2)),
          wNorm,
          hNorm,
          dataUrl: rendered.dataUrl
        });
      } else if (editorState.mode === "image") {
        if (!editorState.uploadedImgUrl) return notify("Hãy chọn file ảnh/con dấu trước.");
        const img = new Image();
        img.onload = () => {
          const wNorm = sizePct;
          const hNorm = wNorm * (img.height / Math.max(1, img.width)) * (ovCv.width / ovCv.height);
          editorState.overlays.push({
            pageIndex: editorState.pageNum - 1,
            type: "image",
            xNorm: Math.max(0, xNorm - wNorm / 2),
            yNorm: Math.max(0, yNorm - hNorm / 2),
            wNorm,
            hNorm,
            dataUrl: editorState.uploadedImgUrl
          });
          paintEditorOverlays();
        };
        img.src = editorState.uploadedImgUrl;
        return;
      }
      paintEditorOverlays();
    });

    if (pdfFiles.length) renderEditorPage();
  }

  async function renderEditorPage() {
    if (!pdfFiles.length) return;
    try {
      const pdfjsLib = await deps.ensurePdfJs();
      const pdf = await pdfjsLib.getDocument({ data: await pdfFiles[0].arrayBuffer() }).promise;
      editorState.totalPages = pdf.numPages;
      editorState.pageNum = Math.min(Math.max(1, editorState.pageNum), pdf.numPages);
      const page = await pdf.getPage(editorState.pageNum);
      const vp1 = page.getViewport({ scale: 1 });
      editorState.viewportW = vp1.width;
      editorState.viewportH = vp1.height;
      const vp = page.getViewport({ scale: 1.35 });

      const baseCv = document.getElementById("psEdBaseCanvas");
      const ovCv = document.getElementById("psEdOverlayCanvas");
      if (!baseCv || !ovCv) return;
      baseCv.width = vp.width;
      baseCv.height = vp.height;
      ovCv.width = vp.width;
      ovCv.height = vp.height;
      const ctx = baseCv.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, baseCv.width, baseCv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const lbl = document.getElementById("psEdPageLabel");
      if (lbl) lbl.textContent = `Trang ${editorState.pageNum} / ${editorState.totalPages}`;
      paintEditorOverlays();
    } catch (err) {
      setStatus("Lỗi hiển thị PDF Editor: " + (err?.message || ""));
    }
  }

  function paintEditorOverlays() {
    const ovCv = document.getElementById("psEdOverlayCanvas");
    if (!ovCv) return;
    const ctx = ovCv.getContext("2d");
    ctx.clearRect(0, 0, ovCv.width, ovCv.height);
    const items = editorState.overlays.filter((o) => o.pageIndex === editorState.pageNum - 1);
    for (const item of items) {
      const img = new Image();
      img.onload = () => {
        const x = item.xNorm * ovCv.width;
        const y = item.yNorm * ovCv.height;
        const w = item.wNorm * ovCv.width;
        const h = item.hNorm * ovCv.height;
        ctx.drawImage(img, x, y, w, h);
        ctx.strokeStyle = "rgba(59,130,246,0.55)";
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
      };
      img.src = item.dataUrl;
    }
  }

  async function exportSignedPdf() {
    if (!requirePdfCount(1)) return;
    if (!editorState.overlays.length) return notify("Bạn chưa đặt chữ ký / văn bản / ảnh nào lên trang PDF.");
    try {
      setStatus("Đang nhúng chữ ký & chú thích vào PDF...");
      const { PDFDocument } = await deps.ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const pages = doc.getPages();
      const imgCache = new Map();

      for (const ov of editorState.overlays) {
        const pg = pages[ov.pageIndex];
        if (!pg) continue;
        let embedded = imgCache.get(ov.dataUrl);
        if (!embedded) {
          const bytes = dataUrlToUint8(ov.dataUrl);
          embedded = ov.dataUrl.startsWith("data:image/jpeg") ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
          imgCache.set(ov.dataUrl, embedded);
        }
        const { width, height } = pg.getSize();
        const w = ov.wNorm * width;
        const h = ov.hNorm * height;
        const x = ov.xNorm * width;
        const y = height - (ov.yNorm * height) - h;
        pg.drawImage(embedded, { x, y, width: w, height: h });
      }
      deps.downloadBytes(await doc.save(), `da-ky-${pdfFiles[0].name}`);
      setStatus(`Đã chèn ${editorState.overlays.length} mục và xuất PDF thành công.`);
      notify("Đã tải file PDF đã ký!");
    } catch (err) {
      setStatus("Lỗi xuất PDF đã ký: " + (err?.message || ""));
    }
  }

  /* =========================================================
     TOOL 10: SECURE REDACT (TRUE FLATTENED REDACTION)
     ========================================================= */
  function renderRedactStage(bodyEl) {
    bodyEl.innerHTML = `
      <div class="pdf-editor-toolbar">
        <button type="button" id="psRedPrev" class="btn btn-outline btn-sm">◀</button>
        <span id="psRedPageLabel" style="font-size:0.8rem;font-weight:700;">Trang 0 / 0</span>
        <button type="button" id="psRedNext" class="btn btn-outline btn-sm">▶</button>
        <button type="button" id="psRedUndo" class="btn btn-outline btn-sm">↩ Bỏ khung cuối</button>
        <button type="button" id="psRedClear" class="btn btn-outline btn-sm">Xóa hết khung</button>
        <button type="button" id="psRedExport" class="btn btn-primary btn-sm">⬛ Phẳng hóa & Xuất PDF an toàn</button>
      </div>
      <p class="ai-hint" style="margin:0;">Kéo chuột vẽ các ô màu đen trên vùng nhạy cảm. Khi xuất, trang có vùng che được render thành ảnh 2.0x để <strong>xóa vĩnh viễn lớp chữ bên dưới</strong>.</p>
      <div class="pdf-canvas-viewport">
        <div class="pdf-canvas-stack">
          <canvas id="psRedBaseCanvas"></canvas>
          <canvas id="psRedOverlayCanvas" class="pdf-overlay-canvas"></canvas>
        </div>
      </div>
    `;

    document.getElementById("psRedPrev").onclick = () => {
      if (redactState.pageNum > 1) {
        redactState.pageNum--;
        renderRedactPage();
      }
    };
    document.getElementById("psRedNext").onclick = () => {
      if (redactState.pageNum < redactState.totalPages) {
        redactState.pageNum++;
        renderRedactPage();
      }
    };
    document.getElementById("psRedUndo").onclick = () => {
      redactState.boxes.pop();
      paintRedactOverlay();
    };
    document.getElementById("psRedClear").onclick = () => {
      redactState.boxes = redactState.boxes.filter((b) => b.pageIndex !== redactState.pageNum - 1);
      paintRedactOverlay();
    };
    document.getElementById("psRedExport").onclick = exportRedactedPdf;

    const ovCv = document.getElementById("psRedOverlayCanvas");
    const ptOf = (e) => {
      const r = ovCv.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    };
    ovCv.addEventListener("pointerdown", (e) => {
      if (!redactState.totalPages) return;
      e.preventDefault();
      const [x, y] = ptOf(e);
      redactState.drawing = true;
      redactState.startX = redactState.curX = x;
      redactState.startY = redactState.curY = y;
    });
    ovCv.addEventListener("pointermove", (e) => {
      if (!redactState.drawing) return;
      e.preventDefault();
      const [x, y] = ptOf(e);
      redactState.curX = x;
      redactState.curY = y;
      paintRedactOverlay();
    });
    const finishBox = () => {
      if (!redactState.drawing) return;
      redactState.drawing = false;
      const xNorm = Math.min(redactState.startX, redactState.curX);
      const yNorm = Math.min(redactState.startY, redactState.curY);
      const wNorm = Math.abs(redactState.curX - redactState.startX);
      const hNorm = Math.abs(redactState.curY - redactState.startY);
      if (wNorm > 0.008 && hNorm > 0.006) {
        redactState.boxes.push({ pageIndex: redactState.pageNum - 1, xNorm, yNorm, wNorm, hNorm });
      }
      paintRedactOverlay();
    };
    ovCv.addEventListener("pointerup", finishBox);
    ovCv.addEventListener("pointerleave", finishBox);

    if (pdfFiles.length) renderRedactPage();
  }

  async function renderRedactPage() {
    if (!pdfFiles.length) return;
    try {
      const pdfjsLib = await deps.ensurePdfJs();
      const pdf = await pdfjsLib.getDocument({ data: await pdfFiles[0].arrayBuffer() }).promise;
      redactState.totalPages = pdf.numPages;
      redactState.pageNum = Math.min(Math.max(1, redactState.pageNum), pdf.numPages);
      const page = await pdf.getPage(redactState.pageNum);
      const vp = page.getViewport({ scale: 1.35 });
      const baseCv = document.getElementById("psRedBaseCanvas");
      const ovCv = document.getElementById("psRedOverlayCanvas");
      if (!baseCv || !ovCv) return;
      baseCv.width = vp.width;
      baseCv.height = vp.height;
      ovCv.width = vp.width;
      ovCv.height = vp.height;
      const ctx = baseCv.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, baseCv.width, baseCv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const lbl = document.getElementById("psRedPageLabel");
      if (lbl) lbl.textContent = `Trang ${redactState.pageNum} / ${redactState.totalPages}`;
      paintRedactOverlay();
    } catch (err) {
      setStatus("Lỗi hiển thị trang Redact: " + (err?.message || ""));
    }
  }

  function paintRedactOverlay() {
    const ovCv = document.getElementById("psRedOverlayCanvas");
    if (!ovCv) return;
    const ctx = ovCv.getContext("2d");
    ctx.clearRect(0, 0, ovCv.width, ovCv.height);
    ctx.fillStyle = "#000000";
    for (const b of redactState.boxes) {
      if (b.pageIndex !== redactState.pageNum - 1) continue;
      ctx.fillRect(b.xNorm * ovCv.width, b.yNorm * ovCv.height, b.wNorm * ovCv.width, b.hNorm * ovCv.height);
    }
    if (redactState.drawing) {
      const x = Math.min(redactState.startX, redactState.curX) * ovCv.width;
      const y = Math.min(redactState.startY, redactState.curY) * ovCv.height;
      const w = Math.abs(redactState.curX - redactState.startX) * ovCv.width;
      const h = Math.abs(redactState.curY - redactState.startY) * ovCv.height;
      ctx.fillStyle = "rgba(0,0,0,0.72)";
      ctx.fillRect(x, y, w, h);
    }
  }

  async function exportRedactedPdf() {
    if (!requirePdfCount(1)) return;
    if (!redactState.boxes.length) return notify("Hãy kéo chuột vẽ ít nhất 1 khung che đen trên trang PDF.");
    try {
      setStatus("Đang phẳng hóa bảo mật các trang có vùng che...");
      const [{ PDFDocument }, pdfjsLib] = await Promise.all([deps.ensurePdfLib(), deps.ensurePdfJs()]);
      const rawBuf = await pdfFiles[0].arrayBuffer();
      const srcDoc = await PDFDocument.load(rawBuf, { ignoreEncryption: true });
      const pdfJsDoc = await pdfjsLib.getDocument({ data: rawBuf.slice(0) }).promise;
      const outDoc = await PDFDocument.create();
      const redactedPages = new Set(redactState.boxes.map((b) => b.pageIndex));

      for (let i = 0; i < srcDoc.getPageCount(); i++) {
        if (!redactedPages.has(i)) {
          const [copied] = await outDoc.copyPages(srcDoc, [i]);
          outDoc.addPage(copied);
          continue;
        }
        const jsPage = await pdfJsDoc.getPage(i + 1);
        const vp1 = jsPage.getViewport({ scale: 1 });
        const vp = jsPage.getViewport({ scale: 2.0 });
        const cv = document.createElement("canvas");
        cv.width = vp.width;
        cv.height = vp.height;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cv.width, cv.height);
        await jsPage.render({ canvasContext: ctx, viewport: vp }).promise;
        ctx.fillStyle = "#000000";
        redactState.boxes
          .filter((b) => b.pageIndex === i)
          .forEach((b) => ctx.fillRect(b.xNorm * cv.width, b.yNorm * cv.height, b.wNorm * cv.width, b.hNorm * cv.height));
        const jpgBytes = dataUrlToUint8(cv.toDataURL("image/jpeg", 0.92));
        const emb = await outDoc.embedJpg(jpgBytes);
        const newPg = outDoc.addPage([vp1.width, vp1.height]);
        newPg.drawImage(emb, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      }
      deps.downloadBytes(await outDoc.save(), `redacted-${pdfFiles[0].name}`);
      setStatus(`Đã phẳng hóa bảo mật ${redactedPages.size} trang và xóa vĩnh viễn văn bản dưới vùng che.`);
      notify("Đã tải PDF đã che thông tin bảo mật!");
    } catch (err) {
      setStatus("Lỗi Redact PDF: " + (err?.message || ""));
    }
  }

  /* =========================================================
     TOOLS 11–14: WATERMARK, HEADER/FOOTER, BATES, FLATTEN
     ========================================================= */
  async function runWatermarkPdf() {
    if (!requirePdfCount(1)) return;
    const text = (document.getElementById("psWmText")?.value || "").trim();
    if (!text) return notify("Hãy nhập nội dung Watermark.");
    const color = document.getElementById("psWmColor")?.value || "#64748b";
    const fontSize = Math.max(14, Number(document.getElementById("psWmSize")?.value || 40));
    const angle = Number(document.getElementById("psWmAngle")?.value || 35);
    const opacity = Math.min(1, Math.max(0.05, Number(document.getElementById("psWmOpacity")?.value || 0.22)));

    try {
      setStatus("Đang đóng dấu Watermark...");
      const { PDFDocument, degrees } = await deps.ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const rendered = renderTextToPngBytes(text, { fontSize, color, fontWeight: "800", pad: 10, scale: 3 });
      const wmImg = await doc.embedPng(rendered.bytes);
      const pages = doc.getPages();
      pages.forEach((pg) => {
        const { width, height } = pg.getSize();
        const scaleFit = Math.min(1, (width * 0.78) / Math.max(1, rendered.widthPt));
        const w = rendered.widthPt * scaleFit;
        const h = rendered.heightPt * scaleFit;
        pg.drawImage(wmImg, {
          x: (width - w) / 2,
          y: (height - h) / 2,
          width: w,
          height: h,
          opacity,
          rotate: degrees(angle)
        });
      });
      deps.downloadBytes(await doc.save(), `watermark-${pdfFiles[0].name}`);
      setStatus(`Đã đóng dấu Watermark lên ${pages.length} trang.`);
      notify("Đã tải PDF có Watermark!");
    } catch (err) {
      setStatus("Lỗi Watermark: " + (err?.message || ""));
    }
  }

  async function runHeaderFooterPdf() {
    if (!requirePdfCount(1)) return;
    const tpl = (document.getElementById("psHfTemplate")?.value || "Trang {n} / {total}").trim();
    const pos = document.getElementById("psHfPos")?.value || "bottom-center";
    const startNum = parseInt(document.getElementById("psHfStart")?.value || "1", 10) || 1;
    const fontSize = Math.max(7, Number(document.getElementById("psHfSize")?.value || 10));
    const headerExtra = (document.getElementById("psHfHeaderExtra")?.value || "").trim();
    const todayStr = new Date().toLocaleDateString("vi-VN");
    const fname = pdfFiles[0].name;

    try {
      setStatus("Đang đóng Header/Footer & số trang...");
      const { PDFDocument, StandardFonts, rgb } = await deps.ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const pages = doc.getPages();
      const total = pages.length;

      const drawLabel = async (pg, rawStr, position) => {
        const { width, height } = pg.getSize();
        const isTop = position.startsWith("top-");
        const align = position.split("-")[1] || "center";
        if (isAsciiSafe(rawStr)) {
          const w = font.widthOfTextAtSize(rawStr, fontSize);
          const x = align === "left" ? 28 : align === "right" ? Math.max(12, width - w - 28) : Math.max(12, (width - w) / 2);
          const y = isTop ? height - 26 : 16;
          pg.drawText(rawStr, { x, y, size: fontSize, font, color: rgb(0.22, 0.27, 0.35), opacity: 0.9 });
        } else {
          const r = renderTextToPngBytes(rawStr, { fontSize, color: "#334155", fontWeight: "700", pad: 2, scale: 3 });
          const emb = await doc.embedPng(r.bytes);
          const x = align === "left" ? 26 : align === "right" ? Math.max(10, width - r.widthPt - 26) : Math.max(10, (width - r.widthPt) / 2);
          const y = isTop ? height - r.heightPt - 14 : 12;
          pg.drawImage(emb, { x, y, width: r.widthPt, height: r.heightPt, opacity: 0.92 });
        }
      };

      for (let i = 0; i < total; i++) {
        const text = tpl
          .replace(/\{n\}/g, String(startNum + i))
          .replace(/\{total\}/g, String(total + startNum - 1))
          .replace(/\{date\}/g, todayStr)
          .replace(/\{filename\}/g, fname);
        await drawLabel(pages[i], text, pos);
        if (headerExtra) {
          const hText = headerExtra
            .replace(/\{n\}/g, String(startNum + i))
            .replace(/\{total\}/g, String(total + startNum - 1))
            .replace(/\{date\}/g, todayStr)
            .replace(/\{filename\}/g, fname);
          await drawLabel(pages[i], hText, "top-left");
        }
      }
      deps.downloadBytes(await doc.save(), `so-trang-${fname}`);
      setStatus(`Đã đóng Header/Footer cho ${total} trang.`);
      notify("Đã tải PDF đã đánh số trang!");
    } catch (err) {
      setStatus("Lỗi đánh số trang: " + (err?.message || ""));
    }
  }

  async function runBatesPdf() {
    if (!requirePdfCount(1)) return;
    const prefix = encodeWinAnsiSafe(document.getElementById("psBatesPrefix")?.value || "HS-");
    const suffix = encodeWinAnsiSafe(document.getElementById("psBatesSuffix")?.value || "");
    let seq = parseInt(document.getElementById("psBatesStart")?.value || "1", 10) || 1;
    const digits = Math.max(2, Math.min(10, parseInt(document.getElementById("psBatesDigits")?.value || "6", 10) || 6));
    const pos = document.getElementById("psBatesPos")?.value || "bottom-right";

    try {
      setStatus("Đang đóng mã Bates liên tiếp...");
      const { PDFDocument, StandardFonts, rgb } = await deps.ensurePdfLib();
      const singleFile = pdfFiles.length === 1;
      const zip = singleFile ? null : new (await deps.ensureJsZipLib())();
      const firstSeq = seq;

      for (const f of pdfFiles) {
        const doc = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
        const font = await doc.embedFont(StandardFonts.CourierBold);
        for (const pg of doc.getPages()) {
          const code = `${prefix}${String(seq).padStart(digits, "0")}${suffix}`;
          const { width, height } = pg.getSize();
          const w = font.widthOfTextAtSize(code, 10);
          const x = pos.endsWith("left") ? 24 : Math.max(12, width - w - 24);
          const y = pos.startsWith("top") ? height - 24 : 16;
          pg.drawText(code, { x, y, size: 10, font, color: rgb(0.15, 0.2, 0.3) });
          seq++;
        }
        const bytes = await doc.save();
        if (singleFile) {
          deps.downloadBytes(bytes, `bates-${f.name}`);
        } else {
          zip.file(`bates-${f.name}`, bytes);
        }
      }
      if (!singleFile) {
        deps.downloadBlob(await zip.generateAsync({ type: "blob" }), "bates-ho-so.zip");
      }
      setStatus(`Đã đóng mã Bates từ ${prefix}${String(firstSeq).padStart(digits, "0")}${suffix} đến ${prefix}${String(seq - 1).padStart(digits, "0")}${suffix}.`);
      notify("Đã hoàn tất đánh số Bates!");
    } catch (err) {
      setStatus("Lỗi Bates Numbering: " + (err?.message || ""));
    }
  }

  async function runFlattenPdf() {
    if (!requirePdfCount(1)) return;
    try {
      setStatus("Đang làm phẳng các trường biểu mẫu PDF...");
      const { PDFDocument } = await deps.ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const form = doc.getForm();
      const fieldCount = form.getFields().length;
      if (fieldCount > 0) form.flatten();
      deps.downloadBytes(await doc.save(), `flattened-${pdfFiles[0].name}`);
      setStatus(fieldCount > 0 ? `Đã làm phẳng ${fieldCount} trường biểu mẫu thành công.` : "File không có trường biểu mẫu tương tác; đã xuất bản sạch.");
      notify("Đã xuất PDF làm phẳng!");
    } catch (err) {
      setStatus("Lỗi làm phẳng Form: " + (err?.message || ""));
    }
  }


  return {
    reset,
    renderSignAnnotateStage,
    renderRedactStage,
    runWatermarkPdf,
    runHeaderFooterPdf,
    runBatesPdf,
    runFlattenPdf
  };
};
