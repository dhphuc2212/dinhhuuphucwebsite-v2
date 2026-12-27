window.createDhpPdfOrganize = function (ctx) {
  const {
    pdfFiles,
    esc,
    notify,
    setStatus,
    requirePdfCount,
    parsePageRanges,
    PAPER_SIZES
  } = ctx;
  const deps = ctx.deps;

  let studioPages = [];
  let studioDragIdx = -1;

  function reset() {
    studioPages = [];
    studioDragIdx = -1;
  }

  /* =========================================================
     TOOL 1: PDF STUDIO (VISUAL PAGE ORGANIZER)
     ========================================================= */
  function renderStudioStage(bodyEl) {
    bodyEl.innerHTML = `
      <div class="pdf-studio-toolbar">
        <button type="button" id="psStudioLoadBtn" class="btn btn-primary btn-sm">🔄 Nạp lưới trang PDF</button>
        <button type="button" id="psStudioAddBlankBtn" class="btn btn-outline btn-sm hidden">+ Chèn trang trắng</button>
        <button type="button" id="psStudioReverseBtn" class="btn btn-outline btn-sm hidden">🔁 Đảo ngược</button>
        <button type="button" id="psStudioExportBtn" class="btn btn-primary btn-sm hidden">💾 Xuất PDF mới</button>
      </div>
      <div id="psStudioGrid" class="pdf-studio-grid">
        <div class="ai-hint" style="grid-column:1/-1;">Chọn 1 hoặc nhiều file PDF ở trên rồi bấm <strong>Nạp lưới trang PDF</strong> để kéo-thả sắp xếp, xoay từng trang riêng, nhân bản hoặc xóa trang.</div>
      </div>
    `;
    document.getElementById("psStudioLoadBtn").onclick = loadStudioPages;
    document.getElementById("psStudioAddBlankBtn").onclick = () => {
      studioPages.push({
        uid: `blank_${Date.now()}_${Math.random()}`,
        fileIdx: -1,
        pageIndex: -1,
        rotation: 0,
        blank: true,
        width: 595.28,
        height: 841.89,
        thumbUrl: "",
        jpgUrl: ""
      });
      paintStudioGrid();
    };
    document.getElementById("psStudioReverseBtn").onclick = () => {
      studioPages.reverse();
      paintStudioGrid();
    };
    document.getElementById("psStudioExportBtn").onclick = exportStudioPdf;

    if (studioPages.length) {
      paintStudioGrid();
    } else if (pdfFiles.length) {
      loadStudioPages();
    }
  }

  async function loadStudioPages() {
    if (!requirePdfCount(1)) return;
    try {
      setStatus("Đang render lưới trang PDF Studio...");
      const pdfjsLib = await deps.ensurePdfJs();
      studioPages = [];
      let totalRendered = 0;
      const MAX_PAGES = 48;

      for (let fIdx = 0; fIdx < pdfFiles.length && totalRendered < MAX_PAGES; fIdx++) {
        const pdf = await pdfjsLib.getDocument({ data: await pdfFiles[fIdx].arrayBuffer() }).promise;
        for (let p = 1; p <= pdf.numPages && totalRendered < MAX_PAGES; p++) {
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 0.75 });
          const cv = document.createElement("canvas");
          cv.width = vp.width;
          cv.height = vp.height;
          const ctx = cv.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, cv.width, cv.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          studioPages.push({
            uid: `p_${fIdx}_${p}_${Date.now()}_${Math.random()}`,
            fileIdx: fIdx,
            fileName: pdfFiles[fIdx].name,
            pageIndex: p - 1,
            rotation: 0,
            blank: false,
            thumbUrl: cv.toDataURL("image/png"),
            jpgUrl: cv.toDataURL("image/jpeg", 0.9)
          });
          totalRendered++;
        }
      }
      paintStudioGrid();
      setStatus(`PDF Studio đã nạp ${studioPages.length} trang (kéo-thả để đổi vị trí).`);
    } catch (err) {
      setStatus("Lỗi nạp PDF Studio: " + (err?.message || ""));
    }
  }

  function paintStudioGrid() {
    const grid = document.getElementById("psStudioGrid");
    if (!grid) return;
    const hasPages = studioPages.length > 0;
    document.getElementById("psStudioAddBlankBtn")?.classList.toggle("hidden", !hasPages);
    document.getElementById("psStudioReverseBtn")?.classList.toggle("hidden", !hasPages);
    document.getElementById("psStudioExportBtn")?.classList.toggle("hidden", !hasPages);

    if (!hasPages) {
      grid.innerHTML = `<div class="ai-hint" style="grid-column:1/-1;">Danh sách trang đang trống.</div>`;
      return;
    }

    grid.innerHTML = studioPages
      .map(
        (pg, idx) => `
        <div class="pdf-studio-card" draggable="true" data-st-idx="${idx}">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;font-weight:700;">
            <span>#${idx + 1} ${pg.blank ? "(Trắng)" : `(T.${pg.pageIndex + 1})`}</span>
            ${
              pg.blank
                ? `<span style="color:var(--text-secondary);">A4</span>`
                : `<span style="display:inline-flex;gap:5px;">
                    <a href="${pg.thumbUrl}" download="trang-${idx + 1}.png" style="color:var(--accent);">PNG</a>
                    <a href="${pg.jpgUrl}" download="trang-${idx + 1}.jpg" style="color:var(--text-secondary);">JPG</a>
                  </span>`
            }
          </div>
          <div class="pdf-studio-thumb-wrap">
            ${
              pg.blank
                ? `<span style="font-size:0.75rem;color:#64748b;">Trang trắng A4</span>`
                : `<img src="${pg.thumbUrl}" alt="Trang ${idx + 1}" style="transform:rotate(${pg.rotation}deg);" />`
            }
          </div>
          <div class="pdf-studio-actions">
            <button type="button" class="pdf-mini-icon-btn" data-st-act="left" data-st-idx="${idx}" title="Sang trái">←</button>
            <button type="button" class="pdf-mini-icon-btn" data-st-act="right" data-st-idx="${idx}" title="Sang phải">→</button>
            <button type="button" class="pdf-mini-icon-btn" data-st-act="rot" data-st-idx="${idx}" title="Xoay 90°">↻</button>
            <button type="button" class="pdf-mini-icon-btn" data-st-act="dup" data-st-idx="${idx}" title="Nhân bản trang">⧉</button>
            <button type="button" class="pdf-mini-icon-btn" data-st-act="del" data-st-idx="${idx}" title="Xóa trang">✕</button>
          </div>
        </div>
      `
      )
      .join("");

    grid.querySelectorAll(".pdf-studio-card").forEach((card) => {
      card.addEventListener("dragstart", () => {
        studioDragIdx = Number(card.dataset.stIdx);
        card.classList.add("is-dragging");
      });
      card.addEventListener("dragend", () => {
        card.classList.remove("is-dragging");
        grid.querySelectorAll(".is-dragtarget").forEach((c) => c.classList.remove("is-dragtarget"));
      });
      card.addEventListener("dragover", (e) => {
        e.preventDefault();
        card.classList.add("is-dragtarget");
      });
      card.addEventListener("dragleave", () => card.classList.remove("is-dragtarget"));
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        const targetIdx = Number(card.dataset.stIdx);
        if (studioDragIdx >= 0 && studioDragIdx !== targetIdx) {
          const [moved] = studioPages.splice(studioDragIdx, 1);
          studioPages.splice(targetIdx, 0, moved);
          paintStudioGrid();
        }
      });
    });

    grid.onclick = (e) => {
      const btn = e.target.closest("[data-st-act]");
      if (!btn) return;
      const idx = Number(btn.dataset.stIdx);
      const act = btn.dataset.stAct;
      if (act === "left" && idx > 0) {
        [studioPages[idx - 1], studioPages[idx]] = [studioPages[idx], studioPages[idx - 1]];
      } else if (act === "right" && idx < studioPages.length - 1) {
        [studioPages[idx + 1], studioPages[idx]] = [studioPages[idx], studioPages[idx + 1]];
      } else if (act === "rot") {
        studioPages[idx].rotation = (studioPages[idx].rotation + 90) % 360;
      } else if (act === "dup") {
        studioPages.splice(idx + 1, 0, { ...studioPages[idx], uid: `dup_${Date.now()}_${Math.random()}` });
      } else if (act === "del") {
        studioPages.splice(idx, 1);
      }
      paintStudioGrid();
    };
  }

  async function exportStudioPdf() {
    if (!studioPages.length) return notify("Không còn trang nào để xuất.");
    try {
      setStatus("Đang dựng file PDF từ PDF Studio...");
      const { PDFDocument, degrees } = await deps.ensurePdfLib();
      const loadedSrcs = new Map();
      for (const pg of studioPages) {
        if (!pg.blank && !loadedSrcs.has(pg.fileIdx) && pdfFiles[pg.fileIdx]) {
          loadedSrcs.set(pg.fileIdx, await PDFDocument.load(await pdfFiles[pg.fileIdx].arrayBuffer(), { ignoreEncryption: true }));
        }
      }
      const out = await PDFDocument.create();
      for (const pg of studioPages) {
        if (pg.blank) {
          out.addPage(PAPER_SIZES.A4);
        } else {
          const src = loadedSrcs.get(pg.fileIdx);
          if (!src) continue;
          const [copied] = await out.copyPages(src, [pg.pageIndex]);
          if (pg.rotation) {
            const cur = copied.getRotation().angle || 0;
            copied.setRotation(degrees((cur + pg.rotation) % 360));
          }
          out.addPage(copied);
        }
      }
      deps.downloadBytes(await out.save(), `studio-${pdfFiles[0]?.name || "document.pdf"}`);
      setStatus(`Đã xuất thành công ${studioPages.length} trang từ PDF Studio.`);
      notify("Đã tải file PDF từ PDF Studio!");
    } catch (err) {
      setStatus("Lỗi xuất PDF Studio: " + (err?.message || ""));
    }
  }

  /* =========================================================
     TOOLS 2–8: ORGANIZE
     ========================================================= */
  async function runMergePdf() {
    if (!requirePdfCount(1)) return;
    try {
      setStatus("Đang gộp các file PDF...");
      const { PDFDocument } = await deps.ensurePdfLib();
      const merged = await PDFDocument.create();
      for (const f of pdfFiles) {
        const src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
        const pages = await merged.copyPages(src, src.getPageIndices());
        pages.forEach((p) => merged.addPage(p));
      }
      deps.downloadBytes(await merged.save(), "gop-tai-lieu.pdf");
      setStatus(`Đã gộp ${pdfFiles.length} file PDF (${merged.getPageCount()} trang).`);
      notify("Đã tải file PDF đã gộp!");
    } catch (err) {
      setStatus("Lỗi gộp PDF: " + (err?.message || ""));
    }
  }

  async function runSplitPdf() {
    if (!requirePdfCount(1)) return;
    const mode = document.getElementById("psSplitMode")?.value || "range";
    const param = document.getElementById("psSplitParam")?.value || "";
    try {
      const { PDFDocument } = await deps.ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const total = src.getPageCount();
      const base = pdfFiles[0].name.replace(/\.pdf$/i, "");

      if (mode === "range") {
        const idxs = parsePageRanges(param, total);
        if (!idxs.length) return setStatus(`Dải trang không hợp lệ (tổng ${total} trang).`);
        const out = await PDFDocument.create();
        (await out.copyPages(src, idxs)).forEach((p) => out.addPage(p));
        deps.downloadBytes(await out.save(), `${base}-tach.pdf`);
        setStatus(`Đã xuất ${idxs.length}/${total} trang.`);
        notify("Đã tải PDF sau khi tách!");
        return;
      }

      setStatus("Đang đóng gói các phần tách thành file .ZIP...");
      const JSZip = await deps.ensureJsZipLib();
      const zip = new JSZip();
      const step = mode === "single" ? 1 : Math.max(1, parseInt(param, 10) || 1);
      let partNum = 1;

      for (let i = 0; i < total; i += step) {
        const slice = [];
        for (let k = i; k < Math.min(total, i + step); k++) slice.push(k);
        const sub = await PDFDocument.create();
        (await sub.copyPages(src, slice)).forEach((p) => sub.addPage(p));
        const bytes = await sub.save();
        const label = step === 1 ? `trang-${String(i + 1).padStart(3, "0")}` : `phan-${String(partNum).padStart(2, "0")}-t${i + 1}-${i + slice.length}`;
        zip.file(`${base}-${label}.pdf`, bytes);
        partNum++;
      }

      const blob = await zip.generateAsync({ type: "blob" });
      deps.downloadBlob(blob, `${base}-split.zip`);
      setStatus(`Đã tách ${total} trang thành ${partNum - 1} file PDF trong gói .ZIP.`);
      notify("Đã tải gói .ZIP các file PDF đã tách!");
    } catch (err) {
      setStatus("Lỗi tách PDF: " + (err?.message || ""));
    }
  }

  async function runDeletePages() {
    if (!requirePdfCount(1)) return;
    const expr = document.getElementById("psDeleteRange")?.value || "";
    try {
      const { PDFDocument } = await deps.ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const total = src.getPageCount();
      const toRemove = new Set(parsePageRanges(expr, total));
      const kept = [];
      for (let i = 0; i < total; i++) {
        if (!toRemove.has(i)) kept.push(i);
      }
      if (!kept.length) return notify("Không thể xóa sạch toàn bộ trang của file PDF.");
      const out = await PDFDocument.create();
      (await out.copyPages(src, kept)).forEach((p) => out.addPage(p));
      deps.downloadBytes(await out.save(), `da-xoa-trang-${pdfFiles[0].name}`);
      setStatus(`Đã xóa ${toRemove.size} trang, giữ lại ${kept.length}/${total} trang.`);
      notify("Đã tải PDF sau khi xóa trang!");
    } catch (err) {
      setStatus("Lỗi xóa trang: " + (err?.message || ""));
    }
  }

  async function runOddEven(kind) {
    if (!requirePdfCount(1)) return;
    try {
      const { PDFDocument } = await deps.ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const total = src.getPageCount();
      const base = pdfFiles[0].name.replace(/\.pdf$/i, "");
      const oddIdx = [];
      const evenIdx = [];
      for (let i = 0; i < total; i++) (i % 2 === 0 ? oddIdx : evenIdx).push(i);

      const buildSub = async (idxs) => {
        const d = await PDFDocument.create();
        (await d.copyPages(src, idxs)).forEach((p) => d.addPage(p));
        return d.save();
      };

      if (kind === "odd") {
        if (!oddIdx.length) return notify("Không có trang lẻ.");
        deps.downloadBytes(await buildSub(oddIdx), `${base}-trang-le.pdf`);
        setStatus(`Đã xuất ${oddIdx.length} trang lẻ.`);
      } else if (kind === "even") {
        if (!evenIdx.length) return notify("File chỉ có 1 trang, không có trang chẵn.");
        deps.downloadBytes(await buildSub(evenIdx), `${base}-trang-chan.pdf`);
        setStatus(`Đã xuất ${evenIdx.length} trang chẵn.`);
      } else {
        const JSZip = await deps.ensureJsZipLib();
        const zip = new JSZip();
        if (oddIdx.length) zip.file(`${base}-trang-le.pdf`, await buildSub(oddIdx));
        if (evenIdx.length) zip.file(`${base}-trang-chan.pdf`, await buildSub(evenIdx));
        deps.downloadBlob(await zip.generateAsync({ type: "blob" }), `${base}-le-chan.zip`);
        setStatus(`Đã tách ${oddIdx.length} trang lẻ & ${evenIdx.length} trang chẵn vào .ZIP.`);
      }
      notify("Đã tách trang Lẻ/Chẵn thành công!");
    } catch (err) {
      setStatus("Lỗi tách Lẻ/Chẵn: " + (err?.message || ""));
    }
  }

  async function runReversePdf() {
    if (!requirePdfCount(1)) return;
    try {
      const { PDFDocument } = await deps.ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const reversed = src.getPageIndices().reverse();
      const out = await PDFDocument.create();
      (await out.copyPages(src, reversed)).forEach((p) => out.addPage(p));
      deps.downloadBytes(await out.save(), `dao-nguoc-${pdfFiles[0].name}`);
      setStatus(`Đã đảo ngược ${reversed.length} trang.`);
      notify("Đã tải file PDF đảo ngược trang!");
    } catch (err) {
      setStatus("Lỗi đảo ngược trang: " + (err?.message || ""));
    }
  }

  async function runRotatePdf() {
    if (!requirePdfCount(1)) return;
    const angle = Number(document.getElementById("psRotateAngle")?.value || "90");
    const rangeExpr = (document.getElementById("psRotateRange")?.value || "").trim();
    try {
      const { PDFDocument, degrees } = await deps.ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const pages = doc.getPages();
      const targets = rangeExpr ? parsePageRanges(rangeExpr, pages.length) : pages.map((_, i) => i);
      if (!targets.length) return notify("Không có trang hợp lệ để xoay.");
      targets.forEach((idx) => {
        const cur = pages[idx].getRotation().angle || 0;
        pages[idx].setRotation(degrees((cur + angle) % 360));
      });
      deps.downloadBytes(await doc.save(), `xoay-${angle}-${pdfFiles[0].name}`);
      setStatus(`Đã xoay ${targets.length}/${pages.length} trang (${angle}°).`);
      notify("Đã tải PDF đã xoay!");
    } catch (err) {
      setStatus("Lỗi xoay PDF: " + (err?.message || ""));
    }
  }

  async function runInterleavePdf() {
    if (!requirePdfCount(2)) return;
    const revBack = Boolean(document.getElementById("psInterleaveReverseBack")?.checked);
    try {
      setStatus("Đang ghép xen kẽ mặt trước & mặt sau...");
      const { PDFDocument } = await deps.ensurePdfLib();
      const frontDoc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const backDoc = await PDFDocument.load(await pdfFiles[1].arrayBuffer(), { ignoreEncryption: true });
      const frontIdx = frontDoc.getPageIndices();
      const backIdx = revBack ? backDoc.getPageIndices().reverse() : backDoc.getPageIndices();
      const out = await PDFDocument.create();
      const maxLen = Math.max(frontIdx.length, backIdx.length);
      for (let i = 0; i < maxLen; i++) {
        if (i < frontIdx.length) {
          const [p1] = await out.copyPages(frontDoc, [frontIdx[i]]);
          out.addPage(p1);
        }
        if (i < backIdx.length) {
          const [p2] = await out.copyPages(backDoc, [backIdx[i]]);
          out.addPage(p2);
        }
      }
      deps.downloadBytes(await out.save(), "ghep-scan-2-mat.pdf");
      setStatus(`Đã ghép xen kẽ ${out.getPageCount()} trang từ 2 file scan.`);
      notify("Đã tải file PDF ghép scan 2 mặt!");
    } catch (err) {
      setStatus("Lỗi ghép xen kẽ: " + (err?.message || ""));
    }
  }


  return {
    reset,
    renderStudioStage,
    runMergePdf,
    runSplitPdf,
    runDeletePages,
    runOddEven,
    runReversePdf,
    runRotatePdf,
    runInterleavePdf
  };
};
