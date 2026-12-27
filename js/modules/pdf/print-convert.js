window.createDhpPdfPrintConvert = function (ctx) {
  const {
    pdfFiles,
    esc,
    notify,
    setStatus,
    formatSize,
    requirePdfCount,
    parsePageRanges,
    embedImageFileAsPdfImage,
    dataUrlToUint8,
    PAPER_SIZES
  } = ctx;
  const deps = ctx.deps;

  let imagesToPdfFiles = [];

  function addImages(files) {
    imagesToPdfFiles = imagesToPdfFiles.concat(Array.from(files || []));
  }

  /* =========================================================
     TOOLS 15–19: COMPRESS, RESIZE, CROP/MARGIN, N-UP, GRAYSCALE
     ========================================================= */
  async function runCompressPdf() {
    if (!requirePdfCount(1)) return;
    const level = document.getElementById("psCompressLevel")?.value || "balanced";
    const stripMeta = Boolean(document.getElementById("psCompressStripMeta")?.checked);
    const reportEl = document.getElementById("psCompressReport");
    const origSize = pdfFiles[0].size;

    try {
      setStatus("Đang nén file PDF cục bộ...");
      const { PDFDocument } = await deps.ensurePdfLib();
      const rawBuf = await pdfFiles[0].arrayBuffer();
      let outBytes;

      if (level === "lossless") {
        const src = await PDFDocument.load(rawBuf, { ignoreEncryption: true });
        const clean = await PDFDocument.create();
        (await clean.copyPages(src, src.getPageIndices())).forEach((p) => clean.addPage(p));
        if (stripMeta) {
          clean.setTitle("");
          clean.setAuthor("");
          clean.setSubject("");
          clean.setKeywords([]);
          clean.setCreator("");
          clean.setProducer("");
        }
        outBytes = await clean.save({ useObjectStreams: true });
      } else {
        const preset =
          level === "light"
            ? { scale: 2.0, quality: 0.84 }
            : level === "strong"
              ? { scale: 1.15, quality: 0.56 }
              : { scale: 1.55, quality: 0.72 };

        const pdfjsLib = await deps.ensurePdfJs();
        const pdfJsDoc = await pdfjsLib.getDocument({ data: rawBuf.slice(0) }).promise;
        const outDoc = await PDFDocument.create();
        for (let p = 1; p <= pdfJsDoc.numPages; p++) {
          setStatus(`Đang nén trang ${p}/${pdfJsDoc.numPages}...`);
          const page = await pdfJsDoc.getPage(p);
          const vp1 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: preset.scale });
          const cv = document.createElement("canvas");
          cv.width = vp.width;
          cv.height = vp.height;
          const ctx = cv.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, cv.width, cv.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const jpgBytes = dataUrlToUint8(cv.toDataURL("image/jpeg", preset.quality));
          const emb = await outDoc.embedJpg(jpgBytes);
          const pg = outDoc.addPage([vp1.width, vp1.height]);
          pg.drawImage(emb, { x: 0, y: 0, width: vp1.width, height: vp1.height });
        }
        outBytes = await outDoc.save({ useObjectStreams: true });
      }

      const newSize = outBytes.byteLength;
      const savedPct = ((origSize - newSize) / Math.max(1, origSize)) * 100;
      if (newSize >= origSize) {
        if (reportEl) {
          reportEl.textContent = `ℹ️ File gốc đã rất gọn (${formatSize(origSize)} → ${formatSize(newSize)}). Hãy thử mức nén mạnh hơn hoặc giữ nguyên file gốc.`;
        }
        setStatus("File đã tối ưu sẵn, chưa giảm thêm.");
        return;
      }

      deps.downloadBytes(outBytes, `compressed-${pdfFiles[0].name}`);
      const msg = `✅ Giảm ${savedPct.toFixed(1)}%: ${formatSize(origSize)} → ${formatSize(newSize)}`;
      if (reportEl) reportEl.textContent = msg;
      setStatus(msg);
      notify(`Đã nén PDF giảm ${savedPct.toFixed(1)}%!`);
    } catch (err) {
      setStatus("Lỗi nén PDF: " + (err?.message || ""));
    }
  }

  async function runResizePdf() {
    if (!requirePdfCount(1)) return;
    const paperKey = document.getElementById("psResizePaper")?.value || "A4";
    const orient = document.getElementById("psResizeOrient")?.value || "auto";
    const [pw, ph] = PAPER_SIZES[paperKey] || PAPER_SIZES.A4;

    try {
      setStatus(`Đang chuẩn hóa khổ giấy sang ${paperKey}...`);
      const { PDFDocument } = await deps.ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const embeddedPages = await out.embedPages(src.getPages());

      embeddedPages.forEach((ep) => {
        const isSrcLand = ep.width > ep.height;
        const targetW = orient === "landscape" || (orient === "auto" && isSrcLand) ? ph : pw;
        const targetH = orient === "landscape" || (orient === "auto" && isSrcLand) ? pw : ph;
        const page = out.addPage([targetW, targetH]);
        const scale = Math.min(targetW / ep.width, targetH / ep.height);
        const w = ep.width * scale;
        const h = ep.height * scale;
        page.drawPage(ep, { x: (targetW - w) / 2, y: (targetH - h) / 2, width: w, height: h });
      });

      deps.downloadBytes(await out.save(), `${paperKey.toLowerCase()}-${pdfFiles[0].name}`);
      setStatus(`Đã đổi khổ ${embeddedPages.length} trang sang chuẩn ${paperKey}.`);
      notify(`Đã tải PDF khổ ${paperKey}!`);
    } catch (err) {
      setStatus("Lỗi đổi khổ giấy: " + (err?.message || ""));
    }
  }

  async function runCropOrMarginPdf() {
    if (!requirePdfCount(1)) return;
    const mode = document.getElementById("psCmMode")?.value || "crop";
    const top = Math.max(0, Number(document.getElementById("psCmTop")?.value || 0));
    const bottom = Math.max(0, Number(document.getElementById("psCmBottom")?.value || 0));
    const left = Math.max(0, Number(document.getElementById("psCmLeft")?.value || 0));
    const right = Math.max(0, Number(document.getElementById("psCmRight")?.value || 0));

    try {
      const { PDFDocument } = await deps.ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });

      if (mode === "crop") {
        src.getPages().forEach((pg) => {
          const box = pg.getCropBox();
          const l = Math.min(box.width * 0.4, left);
          const r = Math.min(box.width * 0.4, right);
          const t = Math.min(box.height * 0.4, top);
          const b = Math.min(box.height * 0.4, bottom);
          pg.setCropBox(box.x + l, box.y + b, Math.max(50, box.width - l - r), Math.max(50, box.height - t - b));
        });
        deps.downloadBytes(await src.save(), `cat-le-${pdfFiles[0].name}`);
        setStatus("Đã cắt gọn lề trang PDF.");
      } else {
        const out = await PDFDocument.create();
        const embedded = await out.embedPages(src.getPages());
        embedded.forEach((ep) => {
          const pg = out.addPage([ep.width + left + right, ep.height + top + bottom]);
          pg.drawPage(ep, { x: left, y: bottom, width: ep.width, height: ep.height });
        });
        deps.downloadBytes(await out.save(), `them-le-${pdfFiles[0].name}`);
        setStatus(`Đã thêm lề trắng (T:${top}, D:${bottom}, Tr:${left}, Ph:${right} pt).`);
      }
      notify("Đã tải file PDF sau khi chỉnh lề!");
    } catch (err) {
      setStatus("Lỗi chỉnh lề PDF: " + (err?.message || ""));
    }
  }

  async function runNupPdf() {
    if (!requirePdfCount(1)) return;
    const perSheet = Number(document.getElementById("psNupCount")?.value || "2");
    const gap = Math.max(0, Number(document.getElementById("psNupGap")?.value || 14));

    try {
      setStatus(`Đang dàn trang ${perSheet}-Up lên khổ A4...`);
      const { PDFDocument } = await deps.ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const embedded = await out.embedPages(src.getPages());

      const cols = 2;
      const rows = perSheet === 4 ? 2 : 1;
      const sheetW = perSheet === 2 ? PAPER_SIZES.A4[1] : PAPER_SIZES.A4[0];
      const sheetH = perSheet === 2 ? PAPER_SIZES.A4[0] : PAPER_SIZES.A4[1];
      const cellW = (sheetW - gap * (cols + 1)) / cols;
      const cellH = (sheetH - gap * (rows + 1)) / rows;

      for (let i = 0; i < embedded.length; i += perSheet) {
        const sheet = out.addPage([sheetW, sheetH]);
        for (let k = 0; k < perSheet && i + k < embedded.length; k++) {
          const ep = embedded[i + k];
          const col = k % cols;
          const row = Math.floor(k / cols);
          const scale = Math.min(cellW / ep.width, cellH / ep.height);
          const w = ep.width * scale;
          const h = ep.height * scale;
          const cellX = gap + col * (cellW + gap);
          const cellY = sheetH - gap - (row + 1) * cellH - row * gap;
          sheet.drawPage(ep, { x: cellX + (cellW - w) / 2, y: cellY + (cellH - h) / 2, width: w, height: h });
        }
      }
      deps.downloadBytes(await out.save(), `${perSheet}up-${pdfFiles[0].name}`);
      setStatus(`Đã gộp ${embedded.length} trang thành ${out.getPageCount()} tờ A4 (${perSheet} trang/tờ).`);
      notify("Đã tải PDF N-Up!");
    } catch (err) {
      setStatus("Lỗi tạo N-Up PDF: " + (err?.message || ""));
    }
  }

  async function runGrayscalePdf() {
    if (!requirePdfCount(1)) return;
    const scale = Number(document.getElementById("psGrayScale")?.value || "2.0");
    try {
      setStatus("Đang chuyển PDF sang thang Đen Trắng...");
      const [{ PDFDocument }, pdfjsLib] = await Promise.all([deps.ensurePdfLib(), deps.ensurePdfJs()]);
      const pdfJsDoc = await pdfjsLib.getDocument({ data: await pdfFiles[0].arrayBuffer() }).promise;
      const out = await PDFDocument.create();

      for (let p = 1; p <= pdfJsDoc.numPages; p++) {
        setStatus(`Đang chuyển đen trắng trang ${p}/${pdfJsDoc.numPages}...`);
        const page = await pdfJsDoc.getPage(p);
        const vp1 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale });
        const cv = document.createElement("canvas");
        cv.width = vp.width;
        cv.height = vp.height;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cv.width, cv.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const imgData = ctx.getImageData(0, 0, cv.width, cv.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
          d[i] = d[i + 1] = d[i + 2] = g;
        }
        ctx.putImageData(imgData, 0, 0);
        const emb = await out.embedJpg(dataUrlToUint8(cv.toDataURL("image/jpeg", 0.88)));
        const pg = out.addPage([vp1.width, vp1.height]);
        pg.drawImage(emb, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      }
      deps.downloadBytes(await out.save(), `grayscale-${pdfFiles[0].name}`);
      setStatus(`Đã chuyển ${pdfJsDoc.numPages} trang sang Đen Trắng.`);
      notify("Đã tải PDF Đen Trắng!");
    } catch (err) {
      setStatus("Lỗi chuyển Đen Trắng: " + (err?.message || ""));
    }
  }

  /* =========================================================
     TOOLS 20–23: CONVERT (PDF <-> IMAGES, TEXT/MARKDOWN)
     ========================================================= */
  async function runPdfToImagesZip() {
    if (!requirePdfCount(1)) return;
    const fmt = document.getElementById("psImgOutFmt")?.value || "png";
    const scale = Number(document.getElementById("psImgOutScale")?.value || "2.0");
    const rangeStr = (document.getElementById("psImgOutRange")?.value || "").trim();
    const mime = fmt === "jpeg" ? "image/jpeg" : fmt === "webp" ? "image/webp" : "image/png";
    const ext = fmt === "jpeg" ? "jpg" : fmt;

    try {
      const [pdfjsLib, JSZip] = await Promise.all([deps.ensurePdfJs(), deps.ensureJsZipLib()]);
      const pdf = await pdfjsLib.getDocument({ data: await pdfFiles[0].arrayBuffer() }).promise;
      const targets = rangeStr ? parsePageRanges(rangeStr, pdf.numPages) : Array.from({ length: pdf.numPages }, (_, i) => i);
      if (!targets.length) return notify("Không có trang hợp lệ để xuất ảnh.");

      const zip = new JSZip();
      const base = pdfFiles[0].name.replace(/\.pdf$/i, "");
      for (let i = 0; i < targets.length; i++) {
        const pNum = targets[i] + 1;
        setStatus(`Đang xuất ảnh ${ext.toUpperCase()} trang ${pNum} (${i + 1}/${targets.length})...`);
        const page = await pdf.getPage(pNum);
        const vp = page.getViewport({ scale });
        const cv = document.createElement("canvas");
        cv.width = vp.width;
        cv.height = vp.height;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cv.width, cv.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const dataUrl = cv.toDataURL(mime, 0.92);
        zip.file(`${base}-trang-${String(pNum).padStart(3, "0")}.${ext}`, dataUrlToUint8(dataUrl));
      }
      deps.downloadBlob(await zip.generateAsync({ type: "blob" }), `${base}-images-${ext}.zip`);
      setStatus(`Đã xuất ${targets.length} ảnh ${ext.toUpperCase()} vào file .ZIP.`);
      notify("Đã tải gói .ZIP ảnh từ PDF!");
    } catch (err) {
      setStatus("Lỗi xuất ảnh từ PDF: " + (err?.message || ""));
    }
  }

  function renderImagesToPdfStage(bodyEl) {
    bodyEl.innerHTML = `
      <div class="tool-row-2">
        <div>
          <label class="mini-label">Chọn nhiều ảnh (JPG, PNG, WebP)</label>
          <input type="file" id="psImg2PdfInput" accept="image/png,image/jpeg,image/webp" multiple />
        </div>
        <div>
          <label class="mini-label">Khổ trang PDF xuất ra</label>
          <select id="psImg2PdfFit" class="tool-select">
            <option value="a4" selected>Chuẩn A4 căn giữa (có lề gọn gàng)</option>
            <option value="original">Vừa khít kích thước gốc từng ảnh</option>
          </select>
        </div>
      </div>
      <div id="psImg2PdfList" class="pdf-file-chips"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="psImg2PdfRunBtn" class="btn btn-primary btn-sm">📷 Tạo & Tải file PDF</button>
        <button type="button" id="psImg2PdfClearBtn" class="btn btn-outline btn-sm">Xóa danh sách ảnh</button>
      </div>
    `;
    const paintImgs = () => {
      const box = document.getElementById("psImg2PdfList");
      if (!box) return;
      if (!imagesToPdfFiles.length) {
        box.innerHTML = `<span class="ai-hint" style="margin:0;">Chưa chọn ảnh nào (cũng có thể kéo-thả ảnh trực tiếp vào khung thả phía trên).</span>`;
        return;
      }
      box.innerHTML = imagesToPdfFiles
        .map(
          (f, i) => `
          <span class="pdf-file-chip">
            <span>${i + 1}. ${esc(f.name)}</span>
            ${i > 0 ? `<button type="button" data-img-mv="${i},-1">↑</button>` : ""}
            ${i < imagesToPdfFiles.length - 1 ? `<button type="button" data-img-mv="${i},1">↓</button>` : ""}
            <button type="button" data-img-del="${i}">✕</button>
          </span>
        `
        )
        .join("");
    };
    paintImgs();

    document.getElementById("psImg2PdfInput").onchange = (e) => {
      imagesToPdfFiles = imagesToPdfFiles.concat(Array.from(e.target.files || []));
      e.target.value = "";
      paintImgs();
    };
    document.getElementById("psImg2PdfList").onclick = (e) => {
      const mv = e.target.closest("[data-img-mv]");
      if (mv) {
        const [i, d] = mv.dataset.imgMv.split(",").map(Number);
        [imagesToPdfFiles[i], imagesToPdfFiles[i + d]] = [imagesToPdfFiles[i + d], imagesToPdfFiles[i]];
        paintImgs();
        return;
      }
      const del = e.target.closest("[data-img-del]");
      if (del) {
        imagesToPdfFiles.splice(Number(del.dataset.imgDel), 1);
        paintImgs();
      }
    };
    document.getElementById("psImg2PdfClearBtn").onclick = () => {
      imagesToPdfFiles = [];
      paintImgs();
    };
    document.getElementById("psImg2PdfRunBtn").onclick = async () => {
      if (!imagesToPdfFiles.length) return notify("Hãy chọn ít nhất 1 ảnh.");
      const fit = document.getElementById("psImg2PdfFit")?.value || "a4";
      try {
        setStatus("Đang ghép ảnh thành PDF...");
        const { PDFDocument } = await deps.ensurePdfLib();
        const doc = await PDFDocument.create();
        for (const f of imagesToPdfFiles) {
          const img = await embedImageFileAsPdfImage(doc, f);
          if (fit === "a4") {
            const isLand = img.width > img.height;
            const [pw, ph] = isLand ? [PAPER_SIZES.A4[1], PAPER_SIZES.A4[0]] : PAPER_SIZES.A4;
            const margin = 24;
            const scale = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            const pg = doc.addPage([pw, ph]);
            pg.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
          } else {
            const pg = doc.addPage([img.width, img.height]);
            pg.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
          }
        }
        deps.downloadBytes(await doc.save(), "anh-gop-pdf.pdf");
        setStatus(`Đã tạo PDF gồm ${imagesToPdfFiles.length} trang ảnh.`);
        notify("Đã tải file PDF từ ảnh!");
      } catch (err) {
        setStatus("Lỗi ghép ảnh sang PDF: " + (err?.message || ""));
      }
    };
  }

  async function runPdfToText() {
    if (!requirePdfCount(1)) return;
    try {
      setStatus("Đang trích xuất lớp văn bản từ PDF...");
      const pdfjsLib = await deps.ensurePdfJs();
      const pdf = await pdfjsLib.getDocument({ data: await pdfFiles[0].arrayBuffer() }).promise;
      const pageBlocks = [];
      let totalWords = 0;

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        let lastY = null;
        let line = "";
        const lines = [];
        for (const item of content.items) {
          const str = item.str || "";
          const y = item.transform ? Math.round(item.transform[5]) : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
            lines.push(line.trim());
            line = str;
          } else {
            line += (line && str && !line.endsWith(" ") && !str.startsWith(" ") ? " " : "") + str;
          }
          lastY = y;
        }
        if (line.trim()) lines.push(line.trim());
        const pageText = lines.filter(Boolean).join("\n");
        const words = pageText.trim() ? pageText.trim().split(/\s+/).length : 0;
        totalWords += words;
        pageBlocks.push({ page: p, text: pageText });
      }

      const plainOut = pageBlocks.map((b) => `--- Trang ${b.page} ---\n${b.text}`).join("\n\n");
      const mdOut = pageBlocks.map((b) => `## Trang ${b.page}\n\n${b.text}`).join("\n\n---\n\n");
      const ta = document.getElementById("psTextOutput");
      if (ta) ta.value = plainOut;

      const statsEl = document.getElementById("psTextStats");
      if (statsEl) {
        const readMin = Math.max(1, Math.ceil(totalWords / 220));
        statsEl.classList.remove("hidden");
        statsEl.innerHTML = `
          <div class="pdf-inspect-box"><span>Số trang</span><strong>${pdf.numPages}</strong></div>
          <div class="pdf-inspect-box"><span>Tổng số từ</span><strong>${totalWords.toLocaleString("vi-VN")}</strong></div>
          <div class="pdf-inspect-box"><span>Tổng ký tự</span><strong>${plainOut.length.toLocaleString("vi-VN")}</strong></div>
          <div class="pdf-inspect-box"><span>Thời gian đọc</span><strong>~${readMin} phút</strong></div>
        `;
      }

      const copyBtn = document.getElementById("psCopyTextBtn");
      const txtBtn = document.getElementById("psDownloadTxtBtn");
      const mdBtn = document.getElementById("psDownloadMdBtn");
      [copyBtn, txtBtn, mdBtn].forEach((b) => b?.classList.remove("hidden"));
      const base = pdfFiles[0].name.replace(/\.pdf$/i, "");
      if (copyBtn) {
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(ta.value).catch(() => {});
          notify("Đã sao chép văn bản PDF!");
        };
      }
      if (txtBtn) txtBtn.onclick = () => deps.downloadBlob(new Blob([plainOut], { type: "text/plain;charset=utf-8" }), `${base}.txt`);
      if (mdBtn) mdBtn.onclick = () => deps.downloadBlob(new Blob([mdOut], { type: "text/markdown;charset=utf-8" }), `${base}.md`);

      setStatus(`Đã trích xuất văn bản từ ${pdf.numPages} trang (${totalWords} từ).`);
    } catch (err) {
      setStatus("Lỗi trích xuất chữ PDF: " + (err?.message || ""));
    }
  }

  async function runTextToPdf() {
    const rawText = (document.getElementById("psT2pInput")?.value || "").trim();
    const docTitle = (document.getElementById("psT2pTitle")?.value || "").trim();
    const fontSizePt = Math.max(9, Math.min(24, Number(document.getElementById("psT2pFontSize")?.value || 13)));
    if (!rawText && !docTitle) return notify("Hãy nhập nội dung văn bản hoặc Markdown cần tạo PDF.");

    try {
      setStatus("Đang phân trang văn bản tiếng Việt sang PDF khổ A4...");
      const { PDFDocument } = await deps.ensurePdfLib();
      const doc = await PDFDocument.create();
      const scale = 2.5;
      const pageW = Math.round(PAPER_SIZES.A4[0] * scale);
      const pageH = Math.round(PAPER_SIZES.A4[1] * scale);
      const padX = Math.round(48 * scale);
      const padY = Math.round(52 * scale);
      const maxW = pageW - padX * 2;

      const pagesCanvas = [];
      const newPageCanvas = () => {
        const cv = document.createElement("canvas");
        cv.width = pageW;
        cv.height = pageH;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, pageW, pageH);
        pagesCanvas.push(cv);
        return { cv, ctx, y: padY };
      };

      let cur = newPageCanvas();
      const ensureSpace = (neededH) => {
        if (cur.y + neededH > pageH - padY) cur = newPageCanvas();
      };

      const drawWrapped = (text, opts = {}) => {
        const fSize = (opts.size || fontSizePt) * scale;
        const weight = opts.weight || "400";
        const color = opts.color || "#0f172a";
        const lineH = fSize * 1.5;
        const indent = (opts.indent || 0) * scale;
        cur.ctx.font = `${weight} ${fSize}px Inter, -apple-system, Arial, sans-serif`;
        cur.ctx.fillStyle = color;
        cur.ctx.textBaseline = "top";

        const words = text.split(/\s+/);
        let line = "";
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (cur.ctx.measureText(test).width > maxW - indent && line) {
            ensureSpace(lineH);
            cur.ctx.font = `${weight} ${fSize}px Inter, -apple-system, Arial, sans-serif`;
            cur.ctx.fillStyle = color;
            cur.ctx.fillText(line, padX + indent, cur.y);
            cur.y += lineH;
            line = w;
          } else {
            line = test;
          }
        }
        if (line) {
          ensureSpace(lineH);
          cur.ctx.font = `${weight} ${fSize}px Inter, -apple-system, Arial, sans-serif`;
          cur.ctx.fillStyle = color;
          cur.ctx.fillText(line, padX + indent, cur.y);
          cur.y += lineH;
        }
        cur.y += (opts.gapAfter || 4) * scale;
      };

      if (docTitle) {
        drawWrapped(docTitle, { size: fontSizePt + 7, weight: "800", color: "#0f172a", gapAfter: 10 });
      }
      for (const rawLine of rawText.split(/\r?\n/)) {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          cur.y += fontSizePt * 0.7 * scale;
          continue;
        }
        if (trimmed.startsWith("### ")) {
          drawWrapped(trimmed.slice(4), { size: fontSizePt + 2, weight: "700", color: "#1e293b", gapAfter: 6 });
        } else if (trimmed.startsWith("## ")) {
          drawWrapped(trimmed.slice(3), { size: fontSizePt + 4, weight: "800", color: "#1e293b", gapAfter: 7 });
        } else if (trimmed.startsWith("# ")) {
          drawWrapped(trimmed.slice(2), { size: fontSizePt + 6, weight: "800", color: "#0f172a", gapAfter: 9 });
        } else if (/^[-*]\s+/.test(trimmed)) {
          drawWrapped(`• ${trimmed.replace(/^[-*]\s+/, "").replace(/\*\*(.+?)\*\*/g, "$1")}`, { indent: 12, gapAfter: 3 });
        } else {
          drawWrapped(trimmed.replace(/\*\*(.+?)\*\*/g, "$1"), { gapAfter: 5 });
        }
      }

      for (const cv of pagesCanvas) {
        const emb = await doc.embedJpg(dataUrlToUint8(cv.toDataURL("image/jpeg", 0.94)));
        const pg = doc.addPage(PAPER_SIZES.A4);
        pg.drawImage(emb, { x: 0, y: 0, width: PAPER_SIZES.A4[0], height: PAPER_SIZES.A4[1] });
      }
      deps.downloadBytes(await doc.save(), `${(docTitle || "tai-lieu").slice(0, 40).replace(/[^\w\-\u00C0-\u024F ]/g, "").trim() || "tai-lieu"}.pdf`);
      setStatus(`Đã tạo PDF khổ A4 gồm ${pagesCanvas.length} trang.`);
      notify("Đã tải file PDF tạo từ văn bản!");
    } catch (err) {
      setStatus("Lỗi tạo PDF từ văn bản: " + (err?.message || ""));
    }
  }


  return {
    addImages,
    runCompressPdf,
    runResizePdf,
    runCropOrMarginPdf,
    runNupPdf,
    runGrayscalePdf,
    runPdfToImagesZip,
    renderImagesToPdfStage,
    runPdfToText,
    runTextToPdf
  };
};
