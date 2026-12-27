window.createDhpPdfInspect = function (ctx) {
  const {
    pdfFiles,
    esc,
    notify,
    setStatus,
    formatSize,
    requirePdfCount,
    detectPaperName
  } = ctx;
  const deps = ctx.deps;

  const compareState = {
    pageNum: 1,
    maxPages: 1,
    mode: "side"
  };

  function reset() {
    compareState.pageNum = 1;
  }

  /* =========================================================
     TOOLS 24–26: METADATA, INSPECTOR, COMPARE
     ========================================================= */
  function renderMetadataStage(bodyEl) {
    bodyEl.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="psMetaReadBtn" class="btn btn-outline btn-sm">📖 Đọc Metadata hiện tại</button>
        <button type="button" id="psMetaSaveBtn" class="btn btn-primary btn-sm">💾 Lưu Metadata mới & Tải PDF</button>
        <button type="button" id="psMetaStripBtn" class="btn btn-outline btn-sm">🧹 Xóa sạch toàn bộ Metadata</button>
      </div>
      <div class="tool-row-2">
        <div><label class="mini-label">Tiêu đề (Title)</label><input type="text" id="psMetaTitle" class="tool-field" /></div>
        <div><label class="mini-label">Tác giả (Author)</label><input type="text" id="psMetaAuthor" class="tool-field" /></div>
        <div><label class="mini-label">Chủ đề (Subject)</label><input type="text" id="psMetaSubject" class="tool-field" /></div>
        <div><label class="mini-label">Từ khóa (Keywords — cách bằng dấu phẩy)</label><input type="text" id="psMetaKeywords" class="tool-field" /></div>
        <div><label class="mini-label">Phần mềm tạo (Creator)</label><input type="text" id="psMetaCreator" class="tool-field" /></div>
        <div><label class="mini-label">Trình xuất (Producer)</label><input type="text" id="psMetaProducer" class="tool-field" /></div>
      </div>
    `;
    const loadMeta = async () => {
      if (!requirePdfCount(1)) return;
      try {
        const { PDFDocument } = await deps.ensurePdfLib();
        const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
        document.getElementById("psMetaTitle").value = doc.getTitle() || "";
        document.getElementById("psMetaAuthor").value = doc.getAuthor() || "";
        document.getElementById("psMetaSubject").value = doc.getSubject() || "";
        document.getElementById("psMetaKeywords").value = doc.getKeywords() || "";
        document.getElementById("psMetaCreator").value = doc.getCreator() || "";
        document.getElementById("psMetaProducer").value = doc.getProducer() || "";
        setStatus(`Đã đọc Metadata của ${pdfFiles[0].name}.`);
      } catch (err) {
        setStatus("Lỗi đọc Metadata: " + (err?.message || ""));
      }
    };
    const saveMeta = async (stripAll) => {
      if (!requirePdfCount(1)) return;
      try {
        const { PDFDocument } = await deps.ensurePdfLib();
        const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
        if (stripAll) {
          doc.setTitle("");
          doc.setAuthor("");
          doc.setSubject("");
          doc.setKeywords([]);
          doc.setCreator("");
          doc.setProducer("");
        } else {
          doc.setTitle(document.getElementById("psMetaTitle").value || "");
          doc.setAuthor(document.getElementById("psMetaAuthor").value || "");
          doc.setSubject(document.getElementById("psMetaSubject").value || "");
          const kw = (document.getElementById("psMetaKeywords").value || "").split(",").map((s) => s.trim()).filter(Boolean);
          doc.setKeywords(kw);
          doc.setCreator(document.getElementById("psMetaCreator").value || "");
          doc.setProducer(document.getElementById("psMetaProducer").value || "");
        }
        deps.downloadBytes(await doc.save(), `${stripAll ? "clean-meta" : "meta"}-${pdfFiles[0].name}`);
        setStatus(stripAll ? "Đã xóa sạch Metadata ẩn và xuất PDF!" : "Đã cập nhật Metadata mới!");
        notify(stripAll ? "Đã tải PDF sạch Metadata!" : "Đã lưu Metadata PDF!");
      } catch (err) {
        setStatus("Lỗi ghi Metadata: " + (err?.message || ""));
      }
    };
    document.getElementById("psMetaReadBtn").onclick = loadMeta;
    document.getElementById("psMetaSaveBtn").onclick = () => saveMeta(false);
    document.getElementById("psMetaStripBtn").onclick = () => saveMeta(true);
    if (pdfFiles.length) loadMeta();
  }

  function renderInspectorStage(bodyEl) {
    bodyEl.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" id="psInspectRunBtn" class="btn btn-primary btn-sm">🔎 Phân tích cấu trúc, kích thước & Link</button>
        <button type="button" id="psInspectLinksCsvBtn" class="btn btn-outline btn-sm hidden">📥 Tải danh sách Link (.CSV)</button>
      </div>
      <div id="psInspectSummary" class="pdf-inspect-grid"></div>
      <div id="psInspectPagesTable" class="pdf-table-wrap hidden"></div>
      <div id="psInspectLinksBox" class="ai-hint" style="margin:0;"></div>
    `;
    let extractedLinks = [];
    const runInspect = async () => {
      if (!requirePdfCount(1)) return;
      try {
        setStatus("Đang phân tích cấu trúc & liên kết PDF...");
        const [{ PDFDocument }, pdfjsLib] = await Promise.all([deps.ensurePdfLib(), deps.ensurePdfJs()]);
        const buf = await pdfFiles[0].arrayBuffer();
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
        const pdfJs = await pdfjsLib.getDocument({ data: buf.slice(0) }).promise;
        const pages = doc.getPages();
        const avgKb = pdfFiles[0].size / Math.max(1, pages.length) / 1024;

        let portrait = 0;
        let landscape = 0;
        const rowsHtml = [];
        extractedLinks = [];

        for (let i = 0; i < pages.length; i++) {
          const { width, height } = pages[i].getSize();
          const rot = pages[i].getRotation().angle || 0;
          const isLand = width > height;
          if (isLand) landscape++;
          else portrait++;
          const wMm = (width * 0.352778).toFixed(1);
          const hMm = (height * 0.352778).toFixed(1);
          rowsHtml.push(`
            <tr>
              <td>${i + 1}</td>
              <td>${detectPaperName(width, height)}</td>
              <td>${wMm} × ${hMm} mm</td>
              <td>${Math.round(width)} × ${Math.round(height)} pt</td>
              <td>${isLand ? "Ngang" : "Dọc"} (${rot}°)</td>
            </tr>
          `);

          const jsPage = await pdfJs.getPage(i + 1);
          const annots = await jsPage.getAnnotations();
          for (const a of annots) {
            if (a.url) extractedLinks.push({ page: i + 1, url: a.url });
          }
          const txtContent = await jsPage.getTextContent();
          const joined = txtContent.items.map((x) => x.str || "").join(" ");
          const urlMatches = joined.match(/https?:\/\/[^\s)>"']+/gi) || [];
          urlMatches.forEach((u) => {
            if (!extractedLinks.some((x) => x.page === i + 1 && x.url === u)) {
              extractedLinks.push({ page: i + 1, url: u });
            }
          });
        }

        document.getElementById("psInspectSummary").innerHTML = `
          <div class="pdf-inspect-box"><span>Dung lượng</span><strong>${formatSize(pdfFiles[0].size)}</strong></div>
          <div class="pdf-inspect-box"><span>Tổng số trang</span><strong>${pages.length} trang</strong></div>
          <div class="pdf-inspect-box"><span>Trung bình / trang</span><strong>${avgKb.toFixed(1)} KB</strong></div>
          <div class="pdf-inspect-box"><span>Dọc / Ngang</span><strong>${portrait} / ${landscape}</strong></div>
          <div class="pdf-inspect-box"><span>Form AcroForm</span><strong>${doc.getForm().getFields().length} ô</strong></div>
          <div class="pdf-inspect-box"><span>Số đường link</span><strong>${extractedLinks.length} link</strong></div>
        `;

        const tblWrap = document.getElementById("psInspectPagesTable");
        tblWrap.classList.remove("hidden");
        tblWrap.innerHTML = `
          <table class="pdf-mini-table">
            <thead><tr><th>Trang</th><th>Khổ chuẩn</th><th>Kích thước (mm)</th><th>Kích thước (pt)</th><th>Hướng / Góc</th></tr></thead>
            <tbody>${rowsHtml.join("")}</tbody>
          </table>
        `;

        const linkBox = document.getElementById("psInspectLinksBox");
        const csvBtn = document.getElementById("psInspectLinksCsvBtn");
        if (extractedLinks.length) {
          csvBtn.classList.remove("hidden");
          linkBox.innerHTML = `🔗 Tìm thấy <strong>${extractedLinks.length}</strong> đường link (VD: ${esc(extractedLinks[0].url)}).`;
        } else {
          csvBtn.classList.add("hidden");
          linkBox.textContent = "Không tìm thấy đường link URL nào trong file PDF này.";
        }
        setStatus(`Đã kiểm tra xong ${pages.length} trang của ${pdfFiles[0].name}.`);
      } catch (err) {
        setStatus("Lỗi kiểm tra PDF: " + (err?.message || ""));
      }
    };

    document.getElementById("psInspectRunBtn").onclick = runInspect;
    document.getElementById("psInspectLinksCsvBtn").onclick = () => {
      const csv = ["Page,URL", ...extractedLinks.map((x) => `${x.page},"${String(x.url).replace(/"/g, '""')}"`)].join("\n");
      deps.downloadBlob(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }), "pdf-links.csv");
    };
    if (pdfFiles.length) runInspect();
  }

  function renderCompareStage(bodyEl) {
    bodyEl.innerHTML = `
      <div class="pdf-editor-toolbar">
        <button type="button" id="psCmpPrev" class="btn btn-outline btn-sm">◀</button>
        <span id="psCmpPageLbl" style="font-size:0.8rem;font-weight:700;">Trang 1 / 1</span>
        <button type="button" id="psCmpNext" class="btn btn-outline btn-sm">▶</button>
        <select id="psCmpMode" class="tool-select" style="width:auto;">
          <option value="side" selected>Song song cạnh nhau (File 1 vs File 2)</option>
          <option value="diff">Bản đồ khác biệt pixel (đánh dấu đỏ)</option>
          <option value="overlay">Phủ chồng bán trong suốt</option>
        </select>
        <button type="button" id="psCmpRun" class="btn btn-primary btn-sm">⚖️ So sánh</button>
        <span id="psCmpScore" class="tool-badge" style="margin-left:auto;">Chưa so sánh</span>
      </div>
      <div id="psCmpViewport" class="pdf-compare-grid">
        <div class="ai-hint" style="grid-column:1/-1;">Hãy nạp <strong>2 file PDF</strong> ở khung phía trên (File 1 = bản cũ, File 2 = bản mới) rồi bấm <strong>So sánh</strong>.</div>
      </div>
    `;
    const runCompare = async () => {
      if (!requirePdfCount(2)) return;
      compareState.mode = document.getElementById("psCmpMode")?.value || "side";
      try {
        setStatus("Đang so sánh 2 file PDF...");
        const pdfjsLib = await deps.ensurePdfJs();
        const [pdfA, pdfB] = await Promise.all([
          pdfjsLib.getDocument({ data: await pdfFiles[0].arrayBuffer() }).promise,
          pdfjsLib.getDocument({ data: await pdfFiles[1].arrayBuffer() }).promise
        ]);
        compareState.maxPages = Math.max(pdfA.numPages, pdfB.numPages);
        compareState.pageNum = Math.min(Math.max(1, compareState.pageNum), compareState.maxPages);
        document.getElementById("psCmpPageLbl").textContent = `Trang ${compareState.pageNum} / ${compareState.maxPages}`;

        const renderToCanvas = async (pdfDoc, pNum) => {
          const cv = document.createElement("canvas");
          if (pNum > pdfDoc.numPages) {
            cv.width = 500;
            cv.height = 700;
            const c = cv.getContext("2d");
            c.fillStyle = "#f8fafc";
            c.fillRect(0, 0, cv.width, cv.height);
            c.fillStyle = "#64748b";
            c.font = "bold 18px sans-serif";
            c.fillText("(Không có trang này)", 140, 350);
            return cv;
          }
          const page = await pdfDoc.getPage(pNum);
          const vp = page.getViewport({ scale: 1.25 });
          cv.width = vp.width;
          cv.height = vp.height;
          const ctx = cv.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, cv.width, cv.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          return cv;
        };

        const [cvA, cvB] = await Promise.all([renderToCanvas(pdfA, compareState.pageNum), renderToCanvas(pdfB, compareState.pageNum)]);

        // Tính điểm khác biệt pixel & tạo diff canvas
        const w = Math.max(cvA.width, cvB.width);
        const h = Math.max(cvA.height, cvB.height);
        const normA = document.createElement("canvas");
        const normB = document.createElement("canvas");
        const diffCv = document.createElement("canvas");
        normA.width = normB.width = diffCv.width = w;
        normA.height = normB.height = diffCv.height = h;
        const cA = normA.getContext("2d");
        const cB = normB.getContext("2d");
        const cD = diffCv.getContext("2d");
        cA.fillStyle = cB.fillStyle = "#ffffff";
        cA.fillRect(0, 0, w, h);
        cB.fillRect(0, 0, w, h);
        cA.drawImage(cvA, 0, 0);
        cB.drawImage(cvB, 0, 0);

        const dA = cA.getImageData(0, 0, w, h).data;
        const dB = cB.getImageData(0, 0, w, h).data;
        const outImg = cD.createImageData(w, h);
        const dO = outImg.data;
        let diffPixels = 0;
        const totalPixels = w * h;

        for (let i = 0; i < dA.length; i += 4) {
          const delta = Math.abs(dA[i] - dB[i]) + Math.abs(dA[i + 1] - dB[i + 1]) + Math.abs(dA[i + 2] - dB[i + 2]);
          if (delta > 36) {
            diffPixels++;
            dO[i] = 239;
            dO[i + 1] = 68;
            dO[i + 2] = 68;
            dO[i + 3] = 255;
          } else {
            const g = Math.round((dB[i] + dB[i + 1] + dB[i + 2]) / 3);
            const faded = Math.min(255, g + 85);
            dO[i] = dO[i + 1] = dO[i + 2] = faded;
            dO[i + 3] = 255;
          }
        }
        cD.putImageData(outImg, 0, 0);
        const changePct = ((diffPixels / Math.max(1, totalPixels)) * 100).toFixed(2);
        document.getElementById("psCmpScore").textContent = diffPixels === 0 ? "✅ Giống hệt 100%" : `⚠️ Khác biệt ${changePct}%`;

        const vpEl = document.getElementById("psCmpViewport");
        vpEl.innerHTML = "";
        if (compareState.mode === "side") {
          const paneA = document.createElement("div");
          paneA.className = "pdf-compare-pane";
          paneA.innerHTML = `<strong style="font-size:0.78rem;">File 1: ${esc(pdfFiles[0].name)}</strong>`;
          paneA.appendChild(cvA);
          const paneB = document.createElement("div");
          paneB.className = "pdf-compare-pane";
          paneB.innerHTML = `<strong style="font-size:0.78rem;">File 2: ${esc(pdfFiles[1].name)}</strong>`;
          paneB.appendChild(cvB);
          vpEl.append(paneA, paneB);
        } else if (compareState.mode === "diff") {
          const pane = document.createElement("div");
          pane.className = "pdf-compare-pane";
          pane.style.gridColumn = "1 / -1";
          pane.innerHTML = `<strong style="font-size:0.78rem;">Vùng màu đỏ là điểm thay đổi giữa File 1 & File 2 (${changePct}%)</strong>`;
          pane.appendChild(diffCv);
          vpEl.appendChild(pane);
        } else {
          const ovCv = document.createElement("canvas");
          ovCv.width = w;
          ovCv.height = h;
          const oCtx = ovCv.getContext("2d");
          oCtx.fillStyle = "#ffffff";
          oCtx.fillRect(0, 0, w, h);
          oCtx.drawImage(cvA, 0, 0);
          oCtx.globalAlpha = 0.5;
          oCtx.drawImage(cvB, 0, 0);
          const pane = document.createElement("div");
          pane.className = "pdf-compare-pane";
          pane.style.gridColumn = "1 / -1";
          pane.innerHTML = `<strong style="font-size:0.78rem;">Phủ chồng 50/50 (File 1 + File 2)</strong>`;
          pane.appendChild(ovCv);
          vpEl.appendChild(pane);
        }
        setStatus(`So sánh xong trang ${compareState.pageNum}: khác biệt ${changePct}%.`);
      } catch (err) {
        setStatus("Lỗi so sánh PDF: " + (err?.message || ""));
      }
    };

    document.getElementById("psCmpRun").onclick = runCompare;
    document.getElementById("psCmpMode").onchange = runCompare;
    document.getElementById("psCmpPrev").onclick = () => {
      if (compareState.pageNum > 1) {
        compareState.pageNum--;
        runCompare();
      }
    };
    document.getElementById("psCmpNext").onclick = () => {
      if (compareState.pageNum < compareState.maxPages) {
        compareState.pageNum++;
        runCompare();
      }
    };
    if (pdfFiles.length >= 2) runCompare();
  }


  return {
    reset,
    renderMetadataStage,
    renderInspectorStage,
    renderCompareStage
  };
};
