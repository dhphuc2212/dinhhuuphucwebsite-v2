window.DhpToolsManager = (function () {
  const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const TOTP_PERIOD_DEFAULT = 30;
  const LOCAL_TOTP_KEY = "dhp_totp_accounts_local_v1";
  const DRIVE_VAULT_FILENAME = "dhp_2fa_vault.json";

  let pdfFiles = [];
  let thumbPagesMeta = []; // { pageIndex, canvas, dataUrl, checked }
  let totpAccounts = [];
  let totpTickTimer = null;
  let currentCat = "pdf";
  let videoObjectUrl = "";

  const esc = (s) =>
    window.DhpUtils?.escapeHtml
      ? window.DhpUtils.escapeHtml(s)
      : String(s || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

  function notify(msg) {
    if (typeof window.showToast === "function") {
      window.showToast(msg);
    }
  }

  function setPdfStatus(msg) {
    const el = document.getElementById("pdfGlobalStatus");
    if (el) el.textContent = msg || "";
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function downloadBytes(bytes, filename, mime = "application/pdf") {
    downloadBlob(new Blob([bytes], { type: mime }), filename);
  }

  const scriptLoadPromises = new Map();

  async function loadScriptOnce(globalCheckFn, src) {
    if (globalCheckFn()) return;
    if (scriptLoadPromises.has(src)) {
      return scriptLoadPromises.get(src);
    }

    const promise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => {
        if (globalCheckFn()) {
          resolve();
        } else {
          s.remove();
          scriptLoadPromises.delete(src);
          reject(new Error("Thư viện không khởi tạo đúng: " + src));
        }
      };
      s.onerror = () => {
        s.remove();
        scriptLoadPromises.delete(src);
        reject(new Error("Không tải được thư viện: " + src));
      };
      document.head.appendChild(s);
    });

    scriptLoadPromises.set(src, promise);
    return promise;
  }

  async function loadScriptWithFallbacks(globalCheckFn, urls) {
    if (globalCheckFn()) return "";
    let lastErr = null;
    for (const url of urls) {
      try {
        await loadScriptOnce(globalCheckFn, url);
        if (globalCheckFn()) return url;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("Không tải được thư viện.");
  }

  async function ensurePdfLib() {
    await loadScriptWithFallbacks(() => Boolean(window.PDFLib), [
      "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"
    ]);
    return window.PDFLib;
  }

  async function ensurePdfJs() {
    const loadedUrl = await loadScriptWithFallbacks(() => Boolean(window.pdfjsLib), [
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"
    ]);
    if (window.pdfjsLib?.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = loadedUrl
        ? loadedUrl.replace(/pdf\.min\.js$/, "pdf.worker.min.js")
        : "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    }
    return window.pdfjsLib;
  }

  async function ensureXlsxLib() {
    await loadScriptWithFallbacks(() => Boolean(window.XLSX), [
      "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
    ]);
    return window.XLSX;
  }

  async function ensureJsZipLib() {
    await loadScriptWithFallbacks(() => Boolean(window.JSZip), [
      "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"
    ]);
    return window.JSZip;
  }

  async function ensureQrLib() {
    if (typeof window.qrcode === "function") return { kind: "qrcode-generator", lib: window.qrcode };
    if (typeof window.QRious === "function") return { kind: "qrious", lib: window.QRious };

    try {
      await loadScriptWithFallbacks(() => typeof window.qrcode === "function", [
        "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js",
        "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"
      ]);
      return { kind: "qrcode-generator", lib: window.qrcode };
    } catch {
      await loadScriptWithFallbacks(() => typeof window.QRious === "function", [
        "https://cdnjs.cloudflare.com/ajax/libs/qrious/4.0.2/qrious.min.js",
        "https://cdn.jsdelivr.net/npm/qrious@4.0.2/dist/qrious.min.js"
      ]);
      return { kind: "qrious", lib: window.QRious };
    }
  }

  /* =========================================================
     CATEGORY SWITCHING & QUICK FILTER
     ========================================================= */
  function switchCategory(catKey) {
    currentCat = catKey || "pdf";
    document.querySelectorAll(".tool-cat-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.toolCat === currentCat);
    });
    const mapIds = {
      pdf: "toolGroupPdf",
      unit: "toolGroupUnit",
      docs: "toolGroupDocs",
      auth: "toolGroupAuth",
      media: "toolGroupMedia",
      drive: "toolGroupDrive"
    };
    Object.entries(mapIds).forEach(([k, id]) => {
      document.getElementById(id)?.classList.toggle("hidden", k !== currentCat);
    });
    if (currentCat === "auth") {
      startTotpTicker();
      updateTotpDriveBadge();
    } else if (currentCat === "drive") {
      updateDriveCopyAuthBadge();
    }
  }

  function applyQuickToolFilter(keyword) {
    const q = String(keyword || "").trim().toLowerCase();
    const cards = document.querySelectorAll(".tool-card");
    if (!q) {
      cards.forEach((c) => c.classList.remove("hidden"));
      switchCategory(currentCat);
      return;
    }
    document.querySelectorAll(".tool-cat-panel").forEach((p) => p.classList.remove("hidden"));
    cards.forEach((card) => {
      const hay = `${card.textContent || ""} ${card.dataset.toolKeywords || ""}`.toLowerCase();
      card.classList.toggle("hidden", !hay.includes(q));
    });
  }

  /* =========================================================
     1. PDF TOOLS
     ========================================================= */
  function renderPdfFileChips() {
    const wrap = document.getElementById("pdfFileChips");
    if (!wrap) return;
    if (!pdfFiles.length) {
      wrap.innerHTML = `<span class="ai-hint" style="margin:0;">Chưa chọn file PDF nào. Bạn có thể bấm ↑/↓ trên từng file để đổi thứ tự gộp.</span>`;
      return;
    }
    wrap.innerHTML = pdfFiles
      .map(
        (f, idx) => `
        <span class="pdf-file-chip">
          <span>${idx + 1}. ${esc(f.name)} (${(f.size / 1024).toFixed(0)} KB)</span>
          ${idx > 0 ? `<button type="button" data-pdf-move="${idx},-1" title="Chuyển lên">↑</button>` : ""}
          ${idx < pdfFiles.length - 1 ? `<button type="button" data-pdf-move="${idx},1" title="Chuyển xuống">↓</button>` : ""}
          <button type="button" data-pdf-remove="${idx}" title="Xóa file này">✕</button>
        </span>
      `
      )
      .join("");
  }

  function parsePageRanges(rangeStr, totalPages) {
    const raw = String(rangeStr || "").trim().toLowerCase();
    if (!raw) return [];
    const set = new Set();
    const tokens = raw.split(",").map((s) => s.trim()).filter(Boolean);
    for (const tok of tokens) {
      if (tok.includes("-")) {
        const [aRaw, bRaw] = tok.split("-").map((x) => x.trim());
        const start = Math.max(1, parseInt(aRaw || "1", 10) || 1);
        const end =
          !bRaw || bRaw === "end" || bRaw === "cuoi"
            ? totalPages
            : Math.min(totalPages, parseInt(bRaw, 10) || totalPages);
        for (let p = start; p <= end; p++) {
          if (p >= 1 && p <= totalPages) set.add(p - 1);
        }
      } else {
        const p = parseInt(tok, 10);
        if (p >= 1 && p <= totalPages) set.add(p - 1);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  async function pdfMergeAll() {
    if (!pdfFiles.length) return notify("Hãy chọn ít nhất 1 file PDF.");
    try {
      setPdfStatus("Đang gộp các file PDF...");
      const { PDFDocument } = await ensurePdfLib();
      const merged = await PDFDocument.create();
      for (const f of pdfFiles) {
        const src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((pg) => merged.addPage(pg));
      }
      downloadBytes(await merged.save(), "gop-tai-lieu.pdf");
      setPdfStatus(`Đã gộp ${pdfFiles.length} file PDF thành công.`);
      notify("Đã tải file PDF đã gộp!");
    } catch (err) {
      setPdfStatus("Lỗi gộp PDF: " + (err?.message || ""));
    }
  }

  async function pdfExtractByRange() {
    if (!pdfFiles.length) return notify("Hãy chọn 1 file PDF ở khung phía trên.");
    const rangeExpr = document.getElementById("pdfRangeInput")?.value || "2-end";
    try {
      setPdfStatus("Đang trích xuất các trang theo dải đã nhập...");
      const { PDFDocument } = await ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const indices = parsePageRanges(rangeExpr, src.getPageCount());
      if (!indices.length) {
        return setPdfStatus(`Không tìm thấy trang hợp lệ (tổng ${src.getPageCount()} trang).`);
      }
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, indices);
      pages.forEach((pg) => out.addPage(pg));
      downloadBytes(await out.save(), `tach-trang-${pdfFiles[0].name}`);
      setPdfStatus(`Đã xuất ${indices.length}/${src.getPageCount()} trang.`);
      notify("Đã tải file PDF sau khi tách/lọc trang!");
    } catch (err) {
      setPdfStatus("Lỗi tách trang PDF: " + (err?.message || ""));
    }
  }

  async function pdfRotateAll() {
    if (!pdfFiles.length) return notify("Hãy chọn 1 file PDF trước.");
    const angle = Number(document.getElementById("pdfRotateSelect")?.value || "90");
    try {
      setPdfStatus(`Đang xoay toàn bộ trang ${angle}°...`);
      const { PDFDocument, degrees } = await ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      doc.getPages().forEach((pg) => {
        const cur = pg.getRotation().angle || 0;
        pg.setRotation(degrees((cur + angle) % 360));
      });
      downloadBytes(await doc.save(), `xoay-${angle}-${pdfFiles[0].name}`);
      setPdfStatus(`Đã xoay ${doc.getPageCount()} trang (${angle}°).`);
      notify("Đã tải file PDF đã xoay!");
    } catch (err) {
      setPdfStatus("Lỗi xoay PDF: " + (err?.message || ""));
    }
  }

  async function pdfCropMargins() {
    if (!pdfFiles.length) return notify("Hãy chọn 1 file PDF trước.");
    const tb = Math.max(0, Number(document.getElementById("pdfCropTopBottom")?.value || 0));
    const lr = Math.max(0, Number(document.getElementById("pdfCropLeftRight")?.value || 0));
    try {
      setPdfStatus("Đang cắt lề trang PDF...");
      const { PDFDocument } = await ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      doc.getPages().forEach((pg) => {
        const box = pg.getCropBox();
        const nx = Math.min(box.width / 3, lr);
        const ny = Math.min(box.height / 3, tb);
        pg.setCropBox(box.x + nx, box.y + ny, Math.max(50, box.width - nx * 2), Math.max(50, box.height - ny * 2));
      });
      downloadBytes(await doc.save(), `cat-le-${pdfFiles[0].name}`);
      setPdfStatus(`Đã cắt lề ${tb}pt (trên/dưới) & ${lr}pt (trái/phải).`);
      notify("Đã tải file PDF cắt lề!");
    } catch (err) {
      setPdfStatus("Lỗi cắt lề PDF: " + (err?.message || ""));
    }
  }

  function encodeWinAnsiSafe(text = "") {
    // Chuyển tiếng Việt và ký tự ngoài WinAnsi về ASCII an toàn cho StandardFonts.HelveticaBold
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/[—–]/g, "-")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  async function pdfStampWatermarkAndNumbers() {
    if (!pdfFiles.length) return notify("Hãy chọn 1 file PDF trước.");
    const wmText = (document.getElementById("pdfWatermarkInput")?.value || "").trim();
    const addNums = Boolean(document.getElementById("pdfPageNumberCheck")?.checked);
    if (!wmText && !addNums) return notify("Hãy nhập chữ watermark hoặc bật đánh số trang.");

    try {
      setPdfStatus("Đang chèn nhãn & đánh số trang...");
      const { PDFDocument, StandardFonts, rgb, degrees } = await ensurePdfLib();
      const doc = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const pages = doc.getPages();
      const total = pages.length;
      const safeWm = wmText ? encodeWinAnsiSafe(wmText) : "";

      pages.forEach((pg, idx) => {
        const { width, height } = pg.getSize();
        if (safeWm) {
          const wmSize = 36;
          const wmWidth = font.widthOfTextAtSize(safeWm, wmSize);
          pg.drawText(safeWm, {
            x: Math.max(24, (width - wmWidth * 0.85) / 2),
            y: height * 0.44,
            size: wmSize,
            font,
            color: rgb(0.5, 0.55, 0.6),
            opacity: 0.22,
            rotate: degrees(30)
          });
        }
        if (addNums) {
          const label = encodeWinAnsiSafe(`Trang ${idx + 1} / ${total}`);
          const lblWidth = font.widthOfTextAtSize(label, 10);
          pg.drawText(label, {
            x: Math.max(12, (width - lblWidth) / 2),
            y: 16,
            size: 10,
            font,
            color: rgb(0.25, 0.3, 0.38),
            opacity: 0.85
          });
        }
      });

      downloadBytes(await doc.save(), `stamped-${pdfFiles[0].name}`);
      setPdfStatus(`Đã cập nhật ${total} trang.`);
      notify("Đã tải file PDF có nhãn/số trang!");
    } catch (err) {
      setPdfStatus("Lỗi chèn watermark/số trang: " + (err?.message || ""));
    }
  }

  async function embedImageFileAsPdfImage(doc, file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const lower = file.name.toLowerCase();
    try {
      if (file.type === "image/png" || lower.endsWith(".png")) {
        return await doc.embedPng(bytes);
      }
      if (file.type === "image/jpeg" || /\.jpe?g$/i.test(lower)) {
        return await doc.embedJpg(bytes);
      }
    } catch {
      // Fallback giải mã qua Canvas khi file đổi đuôi (VD: ảnh WebP/PNG mang đuôi .jpg)
    }

    const bmp = await createImageBitmap(file);
    const cv = document.createElement("canvas");
    cv.width = bmp.width;
    cv.height = bmp.height;
    cv.getContext("2d").drawImage(bmp, 0, 0);
    bmp.close();
    const pngBlob = await new Promise((r) => cv.toBlob(r, "image/png"));
    return await doc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
  }

  async function imagesToPdf() {
    const inp = document.getElementById("imagesToPdfInput");
    const files = Array.from(inp?.files || []);
    if (!files.length) return notify("Hãy chọn ít nhất 1 file ảnh (JPG/PNG).");

    try {
      setPdfStatus("Đang ghép ảnh thành file PDF...");
      const { PDFDocument } = await ensurePdfLib();
      const doc = await PDFDocument.create();

      for (const f of files) {
        const img = await embedImageFileAsPdfImage(doc, f);
        const page = doc.addPage([img.width, img.height]);
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      }

      downloadBytes(await doc.save(), "anh-gop-pdf.pdf");
      setPdfStatus(`Đã ghép ${files.length} ảnh thành 1 file PDF.`);
      notify("Đã tải file PDF từ ảnh!");
    } catch (err) {
      setPdfStatus("Lỗi ghép ảnh sang PDF: " + (err?.message || ""));
    }
  }

  async function renderPdfThumbnails() {
    if (!pdfFiles.length) return notify("Hãy chọn 1 file PDF trước.");
    const grid = document.getElementById("pdfThumbnailsGrid");
    const exportCheckedBtn = document.getElementById("pdfExportCheckedBtn");
    if (!grid) return;

    const scale = Number(document.getElementById("pdfRenderScaleSelect")?.value || "1.5");
    try {
      setPdfStatus("Đang render các trang PDF...");
      grid.innerHTML = "";
      thumbPagesMeta = [];

      const pdfjsLib = await ensurePdfJs();
      const pdf = await pdfjsLib.getDocument({ data: await pdfFiles[0].arrayBuffer() }).promise;
      const limit = Math.min(pdf.numPages, 30);

      for (let p = 1; p <= limit; p++) {
        const page = await pdf.getPage(p);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL("image/png");
        const jpgUrl = canvas.toDataURL("image/jpeg", 0.92);
        thumbPagesMeta.push({ pageIndex: p - 1, dataUrl, jpgUrl, checked: true });
      }

      grid.innerHTML = thumbPagesMeta
        .map(
          (item, idx) => `
          <div class="pdf-thumb-card" data-thumb-idx="${idx}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
              <label class="dhp-toggle-label" style="font-size:0.78rem;">
                <input type="checkbox" class="pdf-thumb-cb" data-thumb-idx="${idx}" checked />
                <span>Trang ${item.pageIndex + 1}</span>
              </label>
              <span style="display:inline-flex;gap:6px;">
                <a href="${item.dataUrl}" download="trang-${item.pageIndex + 1}.png" style="font-size:0.74rem;font-weight:700;color:var(--accent);">PNG</a>
                <a href="${item.jpgUrl}" download="trang-${item.pageIndex + 1}.jpg" style="font-size:0.74rem;font-weight:700;color:var(--text-secondary);">JPG</a>
              </span>
            </div>
            <img src="${item.dataUrl}" alt="Trang ${item.pageIndex + 1}" />
          </div>
        `
        )
        .join("");

      exportCheckedBtn?.classList.remove("hidden");
      setPdfStatus(
        `Đã hiển thị ${limit}/${pdf.numPages} trang${pdf.numPages > limit ? " (giới hạn 30 trang/lần xem)" : ""}.`
      );
    } catch (err) {
      setPdfStatus("Lỗi render thumbnail PDF: " + (err?.message || ""));
    }
  }

  async function exportCheckedThumbPages() {
    if (!pdfFiles.length || !thumbPagesMeta.length) return;
    const chosenIndices = thumbPagesMeta.filter((m) => m.checked).map((m) => m.pageIndex);
    if (!chosenIndices.length) return notify("Hãy tích chọn ít nhất 1 trang để xuất.");

    try {
      setPdfStatus("Đang xuất file PDF từ các trang đã tích...");
      const { PDFDocument } = await ensurePdfLib();
      const src = await PDFDocument.load(await pdfFiles[0].arrayBuffer(), { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, chosenIndices);
      pages.forEach((pg) => out.addPage(pg));
      downloadBytes(await out.save(), `chon-trang-${pdfFiles[0].name}`);
      setPdfStatus(`Đã xuất ${chosenIndices.length} trang đang tích.`);
      notify("Đã tải file PDF các trang đã chọn!");
    } catch (err) {
      setPdfStatus("Lỗi xuất trang đã chọn: " + (err?.message || ""));
    }
  }

  /* =========================================================
     2. UNIT CONVERTER (KHỐI LƯỢNG + QUY CÁCH BAO 5KG/TÚI 1KG + CHIỀU DÀI)
     ========================================================= */
  const WEIGHT_TO_KG = {
    g: 0.001,
    kg: 1,
    ton: 1000,
    lb: 0.45359237,
    oz: 0.028349523125
  };

  const LENGTH_TO_M = {
    mm: 0.001,
    cm: 0.01,
    dm: 0.1,
    m: 1,
    km: 1000,
    in: 0.0254,
    ft: 0.3048
  };

  function formatCleanNum(n) {
    if (!Number.isFinite(n)) return "0";
    return Number(n.toPrecision(8)).toString();
  }

  function updateWeightConverter(sourceSide = "A") {
    const valA = document.getElementById("weightValA");
    const unitA = document.getElementById("weightUnitA");
    const valB = document.getElementById("weightValB");
    const unitB = document.getElementById("weightUnitB");
    const pkgBox = document.getElementById("weightPackagingBox");
    const quickRef = document.getElementById("weightQuickRef");
    if (!valA || !unitA || !valB || !unitB) return;

    let kgValue = 0;
    if (sourceSide === "A") {
      const numA = parseFloat(valA.value) || 0;
      kgValue = numA * (WEIGHT_TO_KG[unitA.value] || 1);
      valB.value = formatCleanNum(kgValue / (WEIGHT_TO_KG[unitB.value] || 1));
    } else {
      const numB = parseFloat(valB.value) || 0;
      kgValue = numB * (WEIGHT_TO_KG[unitB.value] || 1);
      valA.value = formatCleanNum(kgValue / (WEIGHT_TO_KG[unitA.value] || 1));
    }

    if (pkgBox) {
      if (kgValue > 0) {
        const totalGrams = Math.round(kgValue * 1000);
        const bags5 = Math.floor(totalGrams / 5000);
        const remAfter5 = totalGrams % 5000;
        const bags1 = Math.floor(remAfter5 / 1000);
        const remGrams = remAfter5 % 1000;
        const parts = [];
        if (bags5 > 0) parts.push(`${bags5} bao 5kg`);
        if (bags1 > 0) parts.push(`${bags1} túi 1kg`);
        if (remGrams > 0) parts.push(`${remGrams}g lẻ`);
        pkgBox.innerHTML = `📦 <strong>Gợi ý quy cách (${formatCleanNum(kgValue)} kg):</strong> ${parts.join(" + ") || "0 kg"} (hoặc tương đương ${formatCleanNum(kgValue)} túi 1kg)`;
      } else {
        pkgBox.textContent = "Nhập khối lượng lớn hơn 0 để xem gợi ý tách bao 5kg / túi 1kg.";
      }
    }

    if (quickRef) {
      const entries = [
        ["Gram (g)", kgValue * 1000],
        ["Kilogram (kg)", kgValue],
        ["Tấn (t)", kgValue / 1000],
        ["Pound (lb)", kgValue / 0.45359237]
      ];
      quickRef.innerHTML = entries
        .map(([lbl, v]) => `<div class="unit-quick-cell"><strong>${lbl}</strong><br/>${formatCleanNum(v)}</div>`)
        .join("");
    }
  }

  function updateLengthConverter(sourceSide = "A") {
    const valA = document.getElementById("lengthValA");
    const unitA = document.getElementById("lengthUnitA");
    const valB = document.getElementById("lengthValB");
    const unitB = document.getElementById("lengthUnitB");
    const quickRef = document.getElementById("lengthQuickRef");
    if (!valA || !unitA || !valB || !unitB) return;

    let mValue = 0;
    if (sourceSide === "A") {
      const numA = parseFloat(valA.value) || 0;
      mValue = numA * (LENGTH_TO_M[unitA.value] || 1);
      valB.value = formatCleanNum(mValue / (LENGTH_TO_M[unitB.value] || 1));
    } else {
      const numB = parseFloat(valB.value) || 0;
      mValue = numB * (LENGTH_TO_M[unitB.value] || 1);
      valA.value = formatCleanNum(mValue / (LENGTH_TO_M[unitA.value] || 1));
    }

    if (quickRef) {
      const rows = [
        ["mm", mValue * 1000],
        ["cm", mValue * 100],
        ["dm", mValue * 10],
        ["m", mValue],
        ["km", mValue / 1000],
        ["inch", mValue / 0.0254],
        ["foot", mValue / 0.3048]
      ];
      quickRef.innerHTML = rows
        .map(([lbl, v]) => `<div class="unit-quick-cell"><strong>${lbl}</strong><br/>${formatCleanNum(v)}</div>`)
        .join("");
    }
  }

  /* =========================================================
     3. FILE, BẢNG TÍNH, FONT VIỆT & VĂN BẢN
     ========================================================= */
  async function handleCsvXlsx(targetExt) {
    const file = document.getElementById("csvXlsxFileInput")?.files?.[0];
    if (!file) return notify("Hãy chọn file .csv hoặc .xlsx trước.");
    try {
      const XLSX = await ensureXlsxLib();
      let wb;
      if (file.name.toLowerCase().endsWith(".csv")) {
        const csvText = await file.text();
        wb = XLSX.read(csvText, { type: "string" });
      } else {
        const buf = await file.arrayBuffer();
        wb = XLSX.read(buf, { type: "array" });
      }
      const firstSheetName = wb.SheetNames[0];
      const ws = firstSheetName ? wb.Sheets[firstSheetName] : null;
      if (!ws) return notify("File bảng tính không có dữ liệu.");

      if (targetExt === "xlsx") {
        const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        downloadBytes(
          outBuf,
          file.name.replace(/\.[^.]+$/, "") + ".xlsx",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        notify("Đã xuất file .XLSX!");
      } else {
        const csvStr = XLSX.utils.sheet_to_csv(ws);
        downloadBlob(new Blob(["\uFEFF" + csvStr], { type: "text/csv;charset=utf-8" }), file.name.replace(/\.[^.]+$/, "") + ".csv");
        notify("Đã xuất file .CSV!");
      }
    } catch (err) {
      notify("Lỗi chuyển đổi bảng tính: " + (err?.message || ""));
    }
  }

  async function extractTextFromDocOrDocx(file) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".txt")) {
      return await file.text();
    }
    if (lower.endsWith(".docx")) {
      const JSZip = await ensureJsZipLib();
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const xmlFile = zip.file("word/document.xml");
      if (!xmlFile) return "";
      const xmlText = await xmlFile.async("string");
      return xmlText
        .replace(/<w:tab\b[^>]*\/>/g, "\t")
        .replace(/<w:br\b[^>]*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
    // File .doc cũ: trích xuất các chuỗi ký tự đọc được cơ bản
    const rawBytes = new Uint8Array(await file.arrayBuffer());
    const decoder = new TextDecoder("latin1");
    const rawStr = decoder.decode(rawBytes);
    const matches = rawStr.match(/[\x20-\x7E\u00C0-\u024F]{4,}/g) || [];
    return matches.join("\n");
  }

  async function handleDocExport(targetExt) {
    const file = document.getElementById("docFileInput")?.files?.[0];
    if (!file) return notify("Hãy chọn file .doc, .docx hoặc .txt trước.");
    try {
      const textContent = await extractTextFromDocOrDocx(file);
      if (!textContent.trim()) return notify("Không trích xuất được nội dung văn bản từ file.");

      const baseName = file.name.replace(/\.[^.]+$/, "");
      if (targetExt === "txt") {
        downloadBlob(new Blob(["\uFEFF" + textContent], { type: "text/plain;charset=utf-8" }), `${baseName}.txt`);
        return notify("Đã xuất file .TXT!");
      }

      // Tạo file .docx chuẩn tối giản (Word XML) ngay trên trình duyệt
      const JSZip = await ensureJsZipLib();
      const zip = new JSZip();
      const parasXml = textContent
        .split(/\r?\n/)
        .map(
          (line) =>
            `<w:p><w:r><w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>`
        )
        .join("");

      zip.file(
        "[Content_Types].xml",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
      );
      zip.file(
        "_rels/.rels",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
      );
      zip.file(
        "word/document.xml",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${parasXml}</w:body></w:document>`
      );

      const docxBlob = await zip.generateAsync({
        type: "blob",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      });
      downloadBlob(docxBlob, `${baseName}.docx`);
      notify("Đã xuất file .DOCX!");
    } catch (err) {
      notify("Lỗi chuyển đổi tài liệu: " + (err?.message || ""));
    }
  }

  // Bảng quy đổi chuẩn VNI-Windows <-> Unicode (chữ thường & chữ hoa)
  const VNI_TO_UNI_ENTRIES = [
    // 2 ký tự (ưu tiên khớp trước để tránh xung đột với ký tự đơn)
    ["aù", "á"], ["aø", "à"], ["aû", "ả"], ["aõ", "ã"], ["aï", "ạ"],
    ["aâ", "â"], ["aá", "ấ"], ["aà", "ầ"], ["aå", "ẩ"], ["aã", "ẫ"], ["aä", "ậ"],
    ["aê", "ă"], ["aé", "ắ"], ["aè", "ằ"], ["aú", "ẳ"], ["aü", "ẵ"], ["aë", "ặ"],
    ["eù", "é"], ["eø", "è"], ["eû", "ẻ"], ["eõ", "ẽ"], ["eï", "ẹ"],
    ["eâ", "ê"], ["eá", "ế"], ["eà", "ề"], ["eå", "ể"], ["eã", "ễ"], ["eä", "ệ"],
    ["où", "ó"], ["oø", "ò"], ["oû", "ỏ"], ["oõ", "õ"], ["oï", "ọ"],
    ["oâ", "ô"], ["oá", "ố"], ["oà", "ồ"], ["oå", "ổ"], ["oã", "ỗ"], ["oä", "ộ"],
    ["ôù", "ớ"], ["ôø", "ờ"], ["ôû", "ở"], ["ôõ", "ỡ"], ["ôï", "ợ"],
    ["uù", "ú"], ["uø", "ù"], ["uû", "ủ"], ["uõ", "ũ"], ["uï", "ụ"],
    ["öù", "ứ"], ["öø", "ừ"], ["öû", "ử"], ["öõ", "ữ"], ["öï", "ự"],
    ["yù", "ý"], ["yø", "ỳ"], ["yû", "ỷ"], ["yõ", "ỹ"],
    ["AÙ", "Á"], ["AØ", "À"], ["AÛ", "Ả"], ["AÕ", "Ã"], ["AÏ", "Ạ"],
    ["AÂ", "Â"], ["AÁ", "Ấ"], ["AÀ", "Ầ"], ["AÅ", "Ẩ"], ["AÃ", "Ẫ"], ["AÄ", "Ậ"],
    ["AÊ", "Ă"], ["AÉ", "Ắ"], ["AÈ", "Ằ"], ["AÚ", "Ẳ"], ["AÜ", "Ẵ"], ["AË", "Ặ"],
    ["EÙ", "É"], ["EØ", "È"], ["EÛ", "Ẻ"], ["EÕ", "Ẽ"], ["EÏ", "Ẹ"],
    ["EÂ", "Ê"], ["EÁ", "Ế"], ["EÀ", "Ề"], ["EÅ", "Ể"], ["EÃ", "Ễ"], ["EÄ", "Ệ"],
    ["OÙ", "Ó"], ["OØ", "Ò"], ["OÛ", "Ỏ"], ["OÕ", "Õ"], ["OÏ", "Ọ"],
    ["OÂ", "Ô"], ["OÁ", "Ố"], ["OÀ", "Ồ"], ["OÅ", "Ổ"], ["OÃ", "Ỗ"], ["OÄ", "Ộ"],
    ["ÔÙ", "Ớ"], ["ÔØ", "Ờ"], ["ÔÛ", "Ở"], ["ÔÕ", "Ỡ"], ["ÔÏ", "Ợ"],
    ["UÙ", "Ú"], ["UØ", "Ù"], ["UÛ", "Ủ"], ["UÕ", "Ũ"], ["UÏ", "Ụ"],
    ["ÖÙ", "Ứ"], ["ÖØ", "Ừ"], ["ÖÛ", "Ử"], ["ÖÕ", "Ữ"], ["ÖÏ", "Ự"],
    ["YÙ", "Ý"], ["YØ", "Ỳ"], ["YÛ", "Ỷ"], ["YÕ", "Ỹ"],
    // 1 ký tự
    ["í", "í"], ["ì", "ì"], ["æ", "ỉ"], ["ó", "ĩ"], ["ò", "ị"],
    ["Í", "Í"], ["Ì", "Ì"], ["Æ", "Ỉ"], ["Ó", "Ĩ"], ["Ò", "Ị"],
    ["ô", "ơ"], ["Ô", "Ơ"], ["ö", "ư"], ["Ö", "Ư"],
    ["î", "ỵ"], ["Î", "Ỵ"], ["ñ", "đ"], ["Ñ", "Đ"]
  ];

  const VNI_TO_UNI_MAP = new Map(VNI_TO_UNI_ENTRIES);
  const UNI_TO_VNI_MAP = new Map(VNI_TO_UNI_ENTRIES.map(([vni, uni]) => [uni, vni]));
  const VNI_REGEX = new RegExp(
    VNI_TO_UNI_ENTRIES.map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
    "g"
  );

  // Bảng quy đổi chuẩn TCVN3 (ABC / .VnTime) -> Unicode (1-pass, không bị ghi đè chéo)
  const TCVN3_CHAR_MAP = {
    "\u00A1": "Ă", "\u00A2": "Â", "\u00A3": "Ê", "\u00A4": "Ô", "\u00A5": "Ơ", "\u00A6": "Ư", "\u00A7": "Đ",
    "\u00A8": "ă", "\u00A9": "â", "\u00AA": "ê", "\u00AB": "ô", "\u00AC": "ơ", "\u00AD": "ư", "\u00AE": "đ",
    "\u00B5": "à", "\u00B6": "ả", "\u00B7": "ã", "\u00B8": "á", "\u00B9": "ạ",
    "\u00BB": "ằ", "\u00BC": "ẳ", "\u00BD": "ẵ", "\u00BE": "ắ", "\u00C6": "ặ",
    "\u00C7": "ầ", "\u00C8": "ẩ", "\u00C9": "ẫ", "\u00CA": "ấ", "\u00CB": "ậ",
    "\u00CC": "è", "\u00CE": "ẻ", "\u00CF": "ẽ", "\u00D0": "é", "\u00D1": "ẹ",
    "\u00D2": "ề", "\u00D3": "ể", "\u00D4": "ễ", "\u00D5": "ế", "\u00D6": "ệ",
    "\u00D7": "ì", "\u00D8": "ỉ", "\u00DC": "ĩ", "\u00DD": "í", "\u00DE": "ị",
    "\u00DF": "ò", "\u00E1": "ỏ", "\u00E2": "õ", "\u00E3": "ó", "\u00E4": "ọ",
    "\u00E5": "ồ", "\u00E6": "ổ", "\u00E7": "ỗ", "\u00E8": "ố", "\u00E9": "ộ",
    "\u00EA": "ờ", "\u00EB": "ở", "\u00EC": "ỡ", "\u00ED": "ớ", "\u00EE": "ợ",
    "\u00EF": "ù", "\u00F1": "ủ", "\u00F2": "ũ", "\u00F3": "ú", "\u00F4": "ụ",
    "\u00F5": "ừ", "\u00F6": "ử", "\u00F7": "ữ", "\u00F8": "ứ", "\u00F9": "ự",
    "\u00FA": "ỳ", "\u00FB": "ỷ", "\u00FC": "ỹ", "\u00FD": "ý", "\u00FE": "ỵ"
  };

  function convertVnFont(text, dir) {
    const raw = String(text || "");
    if (dir === "vni_to_uni") {
      return raw.replace(VNI_REGEX, (m) => VNI_TO_UNI_MAP.get(m) || m).normalize("NFC");
    }

    if (dir === "tcvn3_to_uni") {
      let out = "";
      for (const ch of raw) {
        out += TCVN3_CHAR_MAP[ch] || ch;
      }
      return out.normalize("NFC");
    }

    if (dir === "uni_to_vni") {
      let out = "";
      for (const ch of raw.normalize("NFC")) {
        out += UNI_TO_VNI_MAP.get(ch) || ch;
      }
      return out;
    }
    return raw;
  }

  function splitCsvLine(line) {
    const cols = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cols.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  }

  function parseSimpleCsv(csvText) {
    const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return [];
    const headers = splitCsvLine(lines[0]);
    return lines.slice(1).map((line) => {
      const cols = splitCsvLine(line);
      const obj = {};
      headers.forEach((h, i) => {
        obj[h || `col_${i + 1}`] = cols[i] ?? "";
      });
      return obj;
    });
  }

  function updatePercentageCalc() {
    const base = parseFloat(document.getElementById("pctBaseVal")?.value || "0") || 0;
    const rate = parseFloat(document.getElementById("pctRateVal")?.value || "0") || 0;
    const outEl = document.getElementById("pctResultText");
    if (!outEl) return;
    const diffAmt = (base * rate) / 100;
    outEl.textContent = `${rate}% của ${base.toLocaleString("vi-VN")} = ${diffAmt.toLocaleString("vi-VN")} • Sau giảm: ${(base - diffAmt).toLocaleString("vi-VN")} • Sau tăng: ${(base + diffAmt).toLocaleString("vi-VN")}`;
  }

  function runTextDiff() {
    const leftRaw = document.getElementById("diffLeftInput")?.value || "";
    const rightRaw = document.getElementById("diffRightInput")?.value || "";
    const left = leftRaw ? leftRaw.split(/\r?\n/) : [];
    const right = rightRaw ? rightRaw.split(/\r?\n/) : [];
    const outBox = document.getElementById("diffOutputBox");
    if (!outBox) return;

    const linesHtml = [];
    const n = left.length;
    const m = right.length;

    if (n * m <= 250000) {
      const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          dp[i][j] = left[i] === right[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (left[i] === right[j]) {
          linesHtml.push(`<div>  ${esc(left[i])}</div>`);
          i++;
          j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          linesHtml.push(`<div class="diff-line-del">- ${esc(left[i])}</div>`);
          i++;
        } else {
          linesHtml.push(`<div class="diff-line-add">+ ${esc(right[j])}</div>`);
          j++;
        }
      }
      while (i < n) linesHtml.push(`<div class="diff-line-del">- ${esc(left[i++])}</div>`);
      while (j < m) linesHtml.push(`<div class="diff-line-add">+ ${esc(right[j++])}</div>`);
    } else {
      const maxLen = Math.max(n, m);
      for (let i = 0; i < maxLen; i++) {
        if (left[i] === right[i]) {
          linesHtml.push(`<div>  ${esc(left[i] ?? "")}</div>`);
        } else {
          if (left[i] !== undefined) linesHtml.push(`<div class="diff-line-del">- ${esc(left[i])}</div>`);
          if (right[i] !== undefined) linesHtml.push(`<div class="diff-line-add">+ ${esc(right[i])}</div>`);
        }
      }
    }

    outBox.innerHTML = linesHtml.join("") || "<div>Không có khác biệt.</div>";
    outBox.classList.remove("hidden");
  }

  /* =========================================================
     4. 2FA TOTP (30S + GOOGLE DRIVE APPDATA AES-GCM) & QR CODE
     ========================================================= */
  function base32Decode(secretStr) {
    const clean = String(secretStr || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
    let bits = "";
    for (const ch of clean) {
      const idx = BASE32_ALPHABET.indexOf(ch);
      if (idx >= 0) bits += idx.toString(2).padStart(5, "0");
    }
    const bytes = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) {
      bytes.push(parseInt(bits.slice(i, i + 8), 2));
    }
    return new Uint8Array(bytes);
  }

  function parseOtpAuthOrSecret(rawInput, issuerInput) {
    const trim = String(rawInput || "").trim();
    let secret = trim;
    let label = (issuerInput || "").trim();
    let period = TOTP_PERIOD_DEFAULT;

    if (trim.toLowerCase().startsWith("otpauth://")) {
      try {
        const u = new URL(trim);
        const secParam = u.searchParams.get("secret");
        if (secParam) secret = secParam;
        const perParam = Number(u.searchParams.get("period"));
        if (perParam === 30 || perParam === 60) period = perParam;
        if (!label) {
          const rawPath = decodeURIComponent(u.pathname || "").replace(/^\/+/, "");
          label = u.searchParams.get("issuer") || rawPath || "Tài khoản 2FA";
        }
      } catch {}
    }

    return {
      id: "totp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      label: label || "Tài khoản 2FA",
      secret: secret.toUpperCase().replace(/[^A-Z2-7]/g, ""),
      period
    };
  }

  async function generateTotpToken(secret, period = TOTP_PERIOD_DEFAULT, digits = 6) {
    const keyBytes = base32Decode(secret);
    if (!keyBytes.length) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const step = period === 60 ? 60 : TOTP_PERIOD_DEFAULT;
    const counter = Math.floor(nowSec / step);
    const remaining = step - (nowSec % step);

    const buf = new ArrayBuffer(8);
    const view = new DataView(buf);
    view.setUint32(0, Math.floor(counter / 0x100000000), false);
    view.setUint32(4, counter >>> 0, false);

    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "HMAC", hash: { name: "SHA-1" } },
      false,
      ["sign"]
    );
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, buf));
    const offset = sig[sig.length - 1] & 0x0f;
    const bin =
      ((sig[offset] & 0x7f) << 24) |
      ((sig[offset + 1] & 0xff) << 16) |
      ((sig[offset + 2] & 0xff) << 8) |
      (sig[offset + 3] & 0xff);

    const code = String(bin % 10 ** digits).padStart(digits, "0");
    return { code, remaining, step };
  }

  function saveLocalTotp() {
    try {
      localStorage.setItem(LOCAL_TOTP_KEY, JSON.stringify(totpAccounts));
    } catch {}
  }

  function loadLocalTotp() {
    try {
      const raw = localStorage.getItem(LOCAL_TOTP_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      totpAccounts = Array.isArray(arr) ? arr : [];
    } catch {
      totpAccounts = [];
    }
  }

  async function renderTotpVault({ forceRebuild = true } = {}) {
    const wrap = document.getElementById("totpVaultContainer");
    if (!wrap) return;
    if (!totpAccounts.length) {
      wrap.innerHTML = `<div class="calendar-empty-state" style="grid-column:1/-1;">Chưa có tài khoản 2FA nào trong danh sách. Hãy nhập Secret Key ở trên và bấm <strong>+ Thêm vào danh sách</strong>.</div>`;
      return;
    }

    const tokens = await Promise.all(
      totpAccounts.map(async (acc) => {
        const res = await generateTotpToken(acc.secret, acc.period || TOTP_PERIOD_DEFAULT, 6);
        const code = res ? res.code : "------";
        const rem = res ? res.remaining : 30;
        const step = res ? res.step : 30;
        const pct = Math.max(0, Math.min(100, (rem / step) * 100));
        return { acc, code, rem, step, pct };
      })
    );

    const existingCards = wrap.querySelectorAll(".totp-item-card");
    const canPatchInPlace =
      !forceRebuild &&
      existingCards.length === tokens.length &&
      tokens.every((t, i) => existingCards[i]?.dataset.totpId === t.acc.id);

    if (canPatchInPlace) {
      tokens.forEach((t, i) => {
        const card = existingCards[i];
        const codeEl = card.querySelector(".totp-code-big");
        const copyBtn = card.querySelector(".totp-copy-code-btn");
        const fillEl = card.querySelector(".totp-bar-fill");
        const remEl = card.querySelector(".totp-rem-sec");
        if (codeEl && codeEl.textContent !== t.code) codeEl.textContent = t.code;
        if (copyBtn) copyBtn.dataset.totpCode = t.code;
        if (fillEl) fillEl.style.width = `${t.pct}%`;
        if (remEl) remEl.textContent = `${t.rem}s`;
      });
      return;
    }

    wrap.innerHTML = tokens
      .map(
        ({ acc, code, rem, step, pct }) => `
          <div class="totp-item-card" data-totp-id="${esc(acc.id)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <strong style="font-size:0.92rem;">${esc(acc.label)}</strong>
              <button type="button" class="btn btn-outline btn-sm totp-del-btn" data-totp-id="${esc(acc.id)}" style="padding:2px 8px;font-size:0.72rem;">Xóa</button>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span class="totp-code-big">${code}</span>
              <button type="button" class="btn btn-primary btn-sm totp-copy-code-btn" data-totp-code="${code}">Copy</button>
            </div>
            <div class="totp-bar-track"><div class="totp-bar-fill" style="width:${pct}%;"></div></div>
            <div style="font-size:0.75rem;color:var(--text-secondary);">Làm mới sau <strong class="totp-rem-sec">${rem}s</strong> (Chu kỳ ${step}s)</div>
          </div>
        `
      )
      .join("");
  }

  function startTotpTicker() {
    if (totpTickTimer) clearInterval(totpTickTimer);
    renderTotpVault({ forceRebuild: true });
    totpTickTimer = setInterval(() => {
      if (!document.getElementById("totpVaultContainer")) {
        clearInterval(totpTickTimer);
        totpTickTimer = null;
        return;
      }
      if (currentCat === "auth") {
        renderTotpVault({ forceRebuild: false });
      }
    }, 1000);
  }

  async function deriveAesKeyFromPin(pin, saltBytes) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 120000, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptVaultPayload(accounts, pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKeyFromPin(pin, salt);
    const encoded = new TextEncoder().encode(JSON.stringify({ version: 1, accounts }));
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
    return JSON.stringify({
      v: 1,
      salt: Array.from(salt),
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(cipherBuf))
    });
  }

  async function decryptVaultPayload(rawText, pin) {
    const parsed = JSON.parse(rawText);
    const salt = new Uint8Array(parsed.salt || []);
    const iv = new Uint8Array(parsed.iv || []);
    const data = new Uint8Array(parsed.data || []);
    const key = await deriveAesKeyFromPin(pin, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    const obj = JSON.parse(new TextDecoder().decode(plainBuf));
    return Array.isArray(obj.accounts) ? obj.accounts : [];
  }

  function updateTotpDriveBadge() {
    const badge = document.getElementById("totpDriveStatusBadge");
    if (!badge) return;
    const auth = window.CalendarApi?.getAuthState?.();
    if (auth?.isLoggedIn) {
      badge.textContent = `☁️ Drive sẵn sàng (${auth.userEmail || "Google"})`;
      badge.classList.add("cloud");
    } else {
      badge.textContent = "💾 Chỉ lưu cục bộ (Chưa đăng nhập Google)";
      badge.classList.remove("cloud");
    }
  }

  async function findDriveVaultFile() {
    const q = encodeURIComponent(`name = '${DRIVE_VAULT_FILENAME}' and trashed = false`);
    const res = await window.CalendarApi.googleApiFetch(
      `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`
    );
    if (!res.ok) {
      throw new Error(res.status === 403 ? "Thiếu quyền Drive appDataFolder — hãy đăng xuất rồi đăng nhập lại Google." : `HTTP ${res.status}`);
    }
    const json = await res.json();
    return json.files?.[0] || null;
  }

  async function saveTotpToGoogleDrive() {
    const auth = window.CalendarApi?.getAuthState?.();
    if (!auth?.isLoggedIn) {
      return notify("Hãy đăng nhập Google ở góc trên trước khi lưu lên Google Drive.");
    }
    const pin = (document.getElementById("totpMasterPinInput")?.value || "").trim();
    if (pin.length < 4) {
      return notify("Hãy nhập Master PIN (tối thiểu 4 ký tự) để mã hóa kho 2FA trước khi lưu lên Drive.");
    }

    try {
      const cipherJson = await encryptVaultPayload(totpAccounts, pin);
      const existing = await findDriveVaultFile();

      if (existing?.id) {
        const upRes = await window.CalendarApi.googleApiFetch(
          `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=media`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: cipherJson
          }
        );
        if (!upRes.ok) throw new Error("Cập nhật file trên Drive thất bại");
      } else {
        const boundary = "dhp_vault_boundary_" + Date.now();
        const metadata = JSON.stringify({ name: DRIVE_VAULT_FILENAME, parents: ["appDataFolder"] });
        const body =
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
          `--${boundary}\r\nContent-Type: application/json\r\n\r\n${cipherJson}\r\n--${boundary}--`;

        const createRes = await window.CalendarApi.googleApiFetch(
          "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
          {
            method: "POST",
            headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
            body
          }
        );
        if (!createRes.ok) throw new Error("Tạo file kho 2FA trên Drive thất bại");
      }

      notify("☁️ Đã mã hóa & lưu kho 2FA lên Google Drive (appDataFolder)!");
    } catch (err) {
      notify("Lỗi lưu Drive: " + (err?.message || ""));
    }
  }

  async function loadTotpFromGoogleDrive() {
    const auth = window.CalendarApi?.getAuthState?.();
    if (!auth?.isLoggedIn) {
      return notify("Hãy đăng nhập Google ở góc trên trước khi tải từ Google Drive.");
    }
    const pin = (document.getElementById("totpMasterPinInput")?.value || "").trim();
    if (!pin) {
      return notify("Hãy nhập Master PIN đã dùng để mã hóa kho 2FA.");
    }

    try {
      const file = await findDriveVaultFile();
      if (!file?.id) {
        return notify("Chưa có file kho 2FA nào trên Google Drive của tài khoản này.");
      }
      const dlRes = await window.CalendarApi.googleApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`
      );
      if (!dlRes.ok) throw new Error("Không tải được nội dung file từ Drive");
      const rawText = await dlRes.text();
      const loaded = await decryptVaultPayload(rawText, pin);
      totpAccounts = loaded;
      saveLocalTotp();
      await renderTotpVault();
      notify(`☁️ Đã giải mã & tải ${totpAccounts.length} tài khoản 2FA từ Google Drive!`);
    } catch (err) {
      notify("Không thể giải mã/tải từ Drive (kiểm tra lại Master PIN hoặc quyền Drive): " + (err?.message || ""));
    }
  }

  // Tạo mã QR trực tiếp trên Canvas (hỗ trợ đầy đủ tiếng Việt UTF-8, nạp đa CDN fallback)
  async function generateQrCanvas() {
    const text = (document.getElementById("qrTextInput")?.value || "").trim();
    const wrap = document.getElementById("qrCanvasPreview");
    const dlLink = document.getElementById("qrDownloadLink");
    if (!wrap) return;
    if (!text) return notify("Hãy nhập nội dung hoặc đường link để tạo mã QR.");

    try {
      const qrProvider = await ensureQrLib();
      wrap.innerHTML = "";
      const cv = document.createElement("canvas");

      if (qrProvider.kind === "qrcode-generator") {
        const utf8Bytes = new TextEncoder().encode(text);
        const binaryStr = Array.from(utf8Bytes, (b) => String.fromCharCode(b)).join("");
        const qr = qrProvider.lib(0, "M");
        qr.addData(binaryStr, "Byte");
        qr.make();

        const moduleCount = qr.getModuleCount();
        const quietZone = 4;
        const targetSize = 240;
        const cellSize = Math.max(2, Math.floor(targetSize / (moduleCount + quietZone * 2)));
        const actualSize = cellSize * (moduleCount + quietZone * 2);

        cv.width = actualSize;
        cv.height = actualSize;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, actualSize, actualSize);
        ctx.fillStyle = "#111827";

        for (let r = 0; r < moduleCount; r++) {
          for (let c = 0; c < moduleCount; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect((c + quietZone) * cellSize, (r + quietZone) * cellSize, cellSize, cellSize);
            }
          }
        }
      } else {
        new qrProvider.lib({
          element: cv,
          value: text,
          size: 240,
          padding: 16,
          level: "M",
          background: "#ffffff",
          foreground: "#111827"
        });
      }

      cv.style.borderRadius = "12px";
      cv.style.background = "#ffffff";
      cv.style.maxWidth = "100%";
      cv.style.height = "auto";
      wrap.appendChild(cv);

      if (dlLink) {
        dlLink.href = cv.toDataURL("image/png");
        dlLink.classList.remove("hidden");
      }
      notify("Đã tạo mã QR thành công!");
    } catch (err) {
      notify("Không tạo được mã QR: " + (err?.message || "kiểm tra lại kết nối mạng hoặc độ dài nội dung."));
    }
  }

  /* =========================================================
     5. HÌNH ẢNH HÀNG LOẠT, ZIP & TRÍCH KHUNG VIDEO
     ========================================================= */
  async function runImageBatch() {
    const files = Array.from(document.getElementById("imgBatchInput")?.files || []);
    if (!files.length) return notify("Hãy chọn ít nhất 1 file ảnh.");

    const mime = document.getElementById("imgFormatSelect")?.value || "image/webp";
    const maxW = Math.max(100, Number(document.getElementById("imgMaxWidthInput")?.value || 1600));
    const quality = Math.max(0.1, Math.min(1, Number(document.getElementById("imgQualityInput")?.value || 0.82)));
    const statusEl = document.getElementById("imgBatchStatus");

    const extMap = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
    const ext = extMap[mime] || "webp";

    try {
      let doneCount = 0;
      for (const f of files) {
        const bmp = await createImageBitmap(f);
        const ratio = bmp.width > maxW ? maxW / bmp.width : 1;
        const w = Math.max(1, Math.round(bmp.width * ratio));
        const h = Math.max(1, Math.round(bmp.height * ratio));

        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d");
        if (mime === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(bmp, 0, 0, w, h);
        bmp.close();

        const blob = await new Promise((r) => cv.toBlob(r, mime, quality));
        if (!blob) continue;
        const baseName = f.name.replace(/\.[^.]+$/, "");
        downloadBlob(blob, `${baseName}-resized.${ext}`);
        doneCount++;
        if (files.length > 1) {
          await new Promise((r) => setTimeout(r, 180));
        }
      }
      if (statusEl) {
        statusEl.textContent = `✓ Đã xử lý & tải ${doneCount} ảnh (${ext.toUpperCase()}, tối đa ${maxW}px).`;
      }
      notify(`Đã xử lý ${doneCount} ảnh!`);
    } catch (err) {
      notify("Lỗi xử lý ảnh: " + (err?.message || ""));
    }
  }

  async function createZipArchive() {
    const files = Array.from(document.getElementById("zipFilesInput")?.files || []);
    if (!files.length) return notify("Hãy chọn ít nhất 1 file để nén vào .ZIP.");
    try {
      const JSZip = await ensureJsZipLib();
      const zip = new JSZip();
      for (const f of files) {
        zip.file(f.name, await f.arrayBuffer());
      }
      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlob(blob, "tai-lieu-nen.zip");
      notify(`Đã tạo file tai-lieu-nen.zip (${files.length} file)!`);
    } catch (err) {
      notify("Lỗi nén ZIP: " + (err?.message || ""));
    }
  }

  async function inspectZipArchive() {
    const file = document.getElementById("zipFilesInput")?.files?.[0];
    const outEl = document.getElementById("zipOutputList");
    if (!file || !file.name.toLowerCase().endsWith(".zip")) {
      return notify("Hãy chọn 1 file .zip để xem & giải nén.");
    }
    try {
      const JSZip = await ensureJsZipLib();
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const names = Object.keys(zip.files).filter((k) => !zip.files[k].dir);
      if (!outEl) return;
      if (!names.length) {
        outEl.textContent = "File ZIP rỗng.";
        return;
      }

      outEl.innerHTML =
        `<strong>${names.length} file trong ${esc(file.name)}:</strong>` +
        `<div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">` +
        names
          .map(
            (n, idx) =>
              `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.8rem;">
                 <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">• ${esc(n)}</span>
                 <button type="button" class="btn btn-outline btn-sm zip-extract-one-btn" data-zip-idx="${idx}" style="padding:2px 8px;font-size:0.72rem;flex-shrink:0;">Tải</button>
               </div>`
          )
          .join("") +
        `</div>`;

      outEl.querySelectorAll(".zip-extract-one-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const entryName = names[Number(btn.dataset.zipIdx)];
          const entry = entryName ? zip.files[entryName] : null;
          if (!entry) return;
          const blob = await entry.async("blob");
          const cleanName = entryName.split("/").pop() || "extracted-file";
          downloadBlob(blob, cleanName);
          notify(`Đã giải nén: ${cleanName}`);
        });
      });
    } catch (err) {
      notify("Lỗi đọc file ZIP: " + (err?.message || ""));
    }
  }

  function captureVideoFrame() {
    const video = document.getElementById("videoFramePlayer");
    if (!video || !video.videoWidth) return notify("Hãy chọn video và tua tới khung hình cần chụp.");
    const cv = document.createElement("canvas");
    cv.width = video.videoWidth;
    cv.height = video.videoHeight;
    cv.getContext("2d").drawImage(video, 0, 0, cv.width, cv.height);
    cv.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, `frame-${Math.floor(video.currentTime || 0)}s.png`);
        notify("Đã tải ảnh khung hình PNG!");
      }
    }, "image/png");
  }

  /* =========================================================
     NHÓM 6: SAO CHÉP THƯ MỤC GOOGLE DRIVE -> GOOGLE DRIVE
     ========================================================= */
  const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
  const DRIVE_SHORTCUT_MIME = "application/vnd.google-apps.shortcut";
  const DRIVE_RETRY_REASONS = new Set([
    "userRateLimitExceeded",
    "rateLimitExceeded",
    "sharingRateLimitExceeded",
    "backendError",
    "internalError"
  ]);

  let driveCopyState = {
    running: false,
    paused: false,
    stopRequested: false,
    copied: 0,
    skipped: 0,
    errors: 0,
    discoveredFiles: 0,
    processedFiles: 0,
    totalBytes: 0,
    logs: []
  };
  let driveAuthListenerBound = false;

  function escapeDriveQuery(val = "") {
    return String(val || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  }

  function extractDriveIdFromUrl(raw = "") {
    const text = String(raw || "").trim();
    if (!text) return "";

    const patterns = [
      /\/folders\/([-\w]{10,})/i,
      /\/drive\/u\/\d+\/folders\/([-\w]{10,})/i,
      /\/file\/d\/([-\w]{10,})/i,
      /[?&]id=([-\w]{10,})/i,
      /^([-\w]{10,})$/
    ];
    for (const pat of patterns) {
      const m = text.match(pat);
      if (m && m[1]) return m[1];
    }
    const fallback = text.match(/([-\w]{19,})/);
    return fallback ? fallback[1] : "";
  }

  function formatDriveBytes(bytes = 0) {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function updateDriveCopyAuthBadge() {
    const badge = document.getElementById("driveCopyAuthBadge");
    const grantBtn = document.getElementById("driveCopyGrantBtn");
    if (!badge) return;

    const auth = window.CalendarApi?.getAuthState?.();
    if (auth?.isLoggedIn && auth?.hasDriveScope) {
      badge.textContent = `✅ Đã cấp quyền Drive (${auth.userEmail || "Google"})`;
      if (grantBtn) grantBtn.textContent = "🔄 Cấp lại quyền Google Drive";
    } else if (auth?.isLoggedIn) {
      badge.textContent = "⚠️ Đã đăng nhập nhưng chưa cấp quyền Drive";
      if (grantBtn) grantBtn.textContent = "🔑 Cấp quyền Google Drive";
    } else {
      badge.textContent = "🔒 Chưa đăng nhập Google";
      if (grantBtn) grantBtn.textContent = "🔑 Đăng nhập & Cấp quyền Drive";
    }
  }

  function setDriveCopyStatus(msg) {
    const el = document.getElementById("driveCopyStatusText");
    if (el) el.textContent = msg;
  }

  function appendDriveCopyLog(line) {
    const ts = new Date().toTimeString().slice(0, 8);
    driveCopyState.logs.push(`[${ts}] ${line}`);
    if (driveCopyState.logs.length > 400) {
      driveCopyState.logs = driveCopyState.logs.slice(-400);
    }
    const box = document.getElementById("driveCopyLogBox");
    if (box) {
      box.textContent = driveCopyState.logs.join("\n");
      box.scrollTop = box.scrollHeight;
    }
  }

  function syncDriveCopyUi() {
    const copiedEl = document.getElementById("driveCopyStatCopied");
    const skippedEl = document.getElementById("driveCopyStatSkipped");
    const errorsEl = document.getElementById("driveCopyStatErrors");
    const sizeEl = document.getElementById("driveCopyStatSize");
    const barFill = document.getElementById("driveCopyBarFill");
    const startBtn = document.getElementById("driveCopyStartBtn");
    const pauseBtn = document.getElementById("driveCopyPauseBtn");
    const stopBtn = document.getElementById("driveCopyStopBtn");

    if (copiedEl) copiedEl.textContent = `${driveCopyState.copied} file`;
    if (skippedEl) skippedEl.textContent = `${driveCopyState.skipped} file`;
    if (errorsEl) errorsEl.textContent = `${driveCopyState.errors} file`;
    if (sizeEl) sizeEl.textContent = formatDriveBytes(driveCopyState.totalBytes);

    if (barFill) {
      const pct =
        driveCopyState.discoveredFiles > 0
          ? Math.min(100, Math.round((driveCopyState.processedFiles / driveCopyState.discoveredFiles) * 100))
          : driveCopyState.running
            ? 8
            : 0;
      barFill.style.width = `${pct}%`;
    }

    if (startBtn) startBtn.disabled = driveCopyState.running;
    if (pauseBtn) {
      pauseBtn.classList.toggle("hidden", !driveCopyState.running);
      pauseBtn.textContent = driveCopyState.paused ? "▶ Tiếp tục" : "⏸ Tạm dừng";
    }
    if (stopBtn) stopBtn.classList.toggle("hidden", !driveCopyState.running);
  }

  async function waitIfDrivePaused() {
    while (driveCopyState.paused && !driveCopyState.stopRequested) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async function driveApiRequest(url, options = {}, maxRetries = 5) {
    let delayMs = 1200;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      await waitIfDrivePaused();
      if (driveCopyState.stopRequested) throw new Error("JOB_STOPPED");

      const res = await window.CalendarApi.googleApiFetch(url, options);
      if (res.ok) {
        return await res.json();
      }

      const errPayload = await res.json().catch(() => ({}));
      const errObj = errPayload?.error || {};
      const errReason = errObj?.errors?.[0]?.reason || errObj?.status || "";
      const errMsg = errObj?.message || `HTTP ${res.status}`;

      if (
        res.status === 401 ||
        errReason === "insufficientPermissions" ||
        errReason === "PERMISSION_DENIED" && /insufficient authentication scopes/i.test(errMsg) ||
        /insufficient authentication scopes/i.test(errMsg)
      ) {
        const scopeErr = new Error("INSUFFICIENT_DRIVE_SCOPE");
        scopeErr.detail = errMsg;
        throw scopeErr;
      }

      const retryable =
        res.status === 429 ||
        res.status >= 500 ||
        (res.status === 403 && DRIVE_RETRY_REASONS.has(errReason));

      if (retryable && attempt < maxRetries - 1) {
        appendDriveCopyLog(`⏳ Google giới hạn tốc độ (${res.status} ${errReason || ""}). Thử lại sau ${(delayMs / 1000).toFixed(1)}s...`);
        await new Promise((r) => setTimeout(r, delayMs));
        delayMs = Math.min(delayMs * 2, 16000);
        continue;
      }

      const apiErr = new Error(errMsg);
      apiErr.status = res.status;
      apiErr.reason = errReason;
      throw apiErr;
    }
    throw new Error("Quá số lần thử lại với Google Drive API.");
  }

  async function driveGetMeta(fileId) {
    const qs = new URLSearchParams({
      supportsAllDrives: "true",
      fields: "id,name,mimeType,size,shortcutDetails(targetId,targetMimeType)"
    });
    return driveApiRequest(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${qs.toString()}`);
  }

  async function driveListChildren(folderId, excludedStrings = []) {
    const items = [];
    let pageToken = "";
    let query = `'${escapeDriveQuery(folderId)}' in parents and trashed = false`;
    if (excludedStrings.length > 0) {
      const clauses = excludedStrings.map((s) => `not name contains '${escapeDriveQuery(s)}'`);
      query += ` and (${clauses.join(" and ")})`;
    }

    while (true) {
      const qs = new URLSearchParams({
        q: query,
        orderBy: "folder,name,createdTime",
        pageSize: "100",
        fields: "files(id,name,mimeType,size,shortcutDetails(targetId,targetMimeType)),nextPageToken",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true"
      });
      if (pageToken) qs.set("pageToken", pageToken);

      const data = await driveApiRequest(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`);
      if (Array.isArray(data.files)) items.push(...data.files);
      pageToken = data.nextPageToken || "";
      if (!pageToken) break;
    }
    return items;
  }

  async function driveFindExistingItem(parentId, name, isFolder) {
    const mimeCond = isFolder ? `mimeType = '${DRIVE_FOLDER_MIME}'` : `mimeType != '${DRIVE_FOLDER_MIME}'`;
    const query = `'${escapeDriveQuery(parentId)}' in parents and name = '${escapeDriveQuery(name)}' and ${mimeCond} and trashed = false`;
    const qs = new URLSearchParams({
      q: query,
      pageSize: "1",
      fields: "files(id,name)",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true"
    });
    const data = await driveApiRequest(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`);
    return data.files?.[0]?.id || "";
  }

  async function driveEnsureFolder(parentId, folderName) {
    const existingId = await driveFindExistingItem(parentId, folderName, true);
    if (existingId) return existingId;

    const created = await driveApiRequest("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: folderName,
        mimeType: DRIVE_FOLDER_MIME,
        parents: [parentId]
      })
    });
    return created.id;
  }

  async function runDriveCopyJob() {
    if (driveCopyState.running) return;

    const auth = window.CalendarApi?.getAuthState?.();
    if (!auth?.isLoggedIn) {
      notify("Vui lòng đăng nhập và cấp quyền Google Drive trước.");
      window.CalendarApi?.loginWithDrive?.(true, "drive");
      return;
    }
    if (!auth?.hasDriveScope) {
      notify("Tài khoản chưa có quyền Google Drive đầy đủ. Đang chuyển tới màn hình cấp quyền...");
      window.CalendarApi?.loginWithDrive?.(true, "drive");
      return;
    }

    const srcRaw = document.getElementById("driveCopySourceInput")?.value || "";
    const destRaw = document.getElementById("driveCopyDestInput")?.value || "";
    const excludeRaw = document.getElementById("driveCopyExcludeInput")?.value || "";
    const limitGb = Math.max(0, Number(document.getElementById("driveCopyLimitGbInput")?.value || 700) || 700);
    const wrapRoot = Boolean(document.getElementById("driveCopyWrapRootCheck")?.checked);

    const sourceId = extractDriveIdFromUrl(srcRaw);
    const destId = extractDriveIdFromUrl(destRaw);
    if (!sourceId) return notify("Link / ID Shared Drive nguồn không hợp lệ.");
    if (!destId) return notify("Link / ID thư mục Google Drive đích không hợp lệ.");
    if (sourceId === destId) return notify("Thư mục nguồn và thư mục đích không thể trùng nhau.");

    const excludedStrings = excludeRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    driveCopyState = {
      running: true,
      paused: false,
      stopRequested: false,
      copied: 0,
      skipped: 0,
      errors: 0,
      discoveredFiles: 0,
      processedFiles: 0,
      totalBytes: 0,
      logs: []
    };
    syncDriveCopyUi();
    setDriveCopyStatus("🔎 Đang kiểm tra thư mục nguồn và đích...");
    appendDriveCopyLog(`Bắt đầu kiểm tra nguồn (${sourceId}) -> đích (${destId})...`);

    const limitBytes = limitGb > 0 ? limitGb * 1024 * 1024 * 1024 : Infinity;
    const visitedFolders = new Set();
    const startMs = Date.now();
    let limitReached = false;

    async function processItem(item, targetParentId, pathPrefix) {
      await waitIfDrivePaused();
      if (driveCopyState.stopRequested || limitReached) return;

      let itemId = item.id;
      let itemName = item.name || item.id;
      let itemMime = item.mimeType || "";

      if (itemMime === DRIVE_SHORTCUT_MIME) {
        const targetId = item.shortcutDetails?.targetId;
        const targetMime = item.shortcutDetails?.targetMimeType;
        if (!targetId) {
          driveCopyState.skipped++;
          driveCopyState.processedFiles++;
          appendDriveCopyLog(`⚠️ Bỏ qua shortcut lỗi: ${pathPrefix}${itemName}`);
          syncDriveCopyUi();
          return;
        }
        itemId = targetId;
        itemMime = targetMime || itemMime;
      }

      if (itemMime === DRIVE_FOLDER_MIME) {
        if (visitedFolders.has(itemId)) {
          appendDriveCopyLog(`⚠️ Bỏ qua thư mục vòng lặp: ${pathPrefix}${itemName}`);
          return;
        }
        visitedFolders.add(itemId);
        setDriveCopyStatus(`📁 Đang quét thư mục: ${pathPrefix}${itemName}`);
        appendDriveCopyLog(`📁 Vào thư mục: ${pathPrefix}${itemName}`);

        const subDestId = await driveEnsureFolder(targetParentId, itemName);
        const children = await driveListChildren(itemId, excludedStrings);
        const fileCountInFolder = children.filter((c) => {
          const m = c.mimeType === DRIVE_SHORTCUT_MIME ? c.shortcutDetails?.targetMimeType : c.mimeType;
          return m !== DRIVE_FOLDER_MIME;
        }).length;
        driveCopyState.discoveredFiles += fileCountInFolder;
        syncDriveCopyUi();

        for (const child of children) {
          await processItem(child, subDestId, `${pathPrefix}${itemName}/`);
          if (driveCopyState.stopRequested || limitReached) break;
        }
        return;
      }

      try {
        const existingId = await driveFindExistingItem(targetParentId, itemName, false);
        if (existingId) {
          driveCopyState.skipped++;
          driveCopyState.processedFiles++;
          appendDriveCopyLog(`⏭️ [Đã tồn tại] ${pathPrefix}${itemName}`);
          syncDriveCopyUi();
          return;
        }

        setDriveCopyStatus(`⚡ Đang copy: ${pathPrefix}${itemName}`);
        const t0 = performance.now();
        await driveApiRequest(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(itemId)}/copy?supportsAllDrives=true&fields=id,name,size`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: itemName,
              parents: [targetParentId]
            })
          }
        );

        const elapsedSec = Math.max((performance.now() - t0) / 1000, 0.001);
        const sizeBytes = Number(item.size || 0) || 0;
        const sizeMb = sizeBytes / (1024 * 1024);
        driveCopyState.totalBytes += sizeBytes;
        driveCopyState.copied++;
        driveCopyState.processedFiles++;

        appendDriveCopyLog(
          `✅ [${driveCopyState.copied}] ${pathPrefix}${itemName} (${sizeMb.toFixed(2)} MB • ${(sizeMb / elapsedSec).toFixed(1)} MB/s)`
        );
        syncDriveCopyUi();

        if (driveCopyState.totalBytes >= limitBytes) {
          limitReached = true;
          appendDriveCopyLog(`🛑 Đã chạm giới hạn ${limitGb} GB đã cài đặt — tự động dừng an toàn.`);
        }
      } catch (err) {
        if (err?.message === "JOB_STOPPED" || err?.message === "INSUFFICIENT_DRIVE_SCOPE") throw err;
        driveCopyState.errors++;
        driveCopyState.processedFiles++;
        const reasonTag = err?.reason ? ` [${err.reason}]` : "";
        appendDriveCopyLog(`❌ Lỗi copy ${pathPrefix}${itemName}${reasonTag}: ${err?.message || err}`);
        syncDriveCopyUi();
      }
    }

    try {
      const [sourceMeta, destMeta] = await Promise.all([driveGetMeta(sourceId), driveGetMeta(destId)]);
      if (destMeta.mimeType !== DRIVE_FOLDER_MIME) {
        throw new Error("Link đích không phải là một thư mục Google Drive hợp lệ.");
      }

      appendDriveCopyLog(`📂 Nguồn: "${sourceMeta.name}" | Đích: "${destMeta.name}"`);
      let rootDestId = destId;
      if (wrapRoot && sourceMeta.mimeType === DRIVE_FOLDER_MIME) {
        rootDestId = await driveEnsureFolder(destId, sourceMeta.name);
        appendDriveCopyLog(`📁 Đã chuẩn bị thư mục gốc "${sourceMeta.name}" trong đích.`);
      }

      visitedFolders.add(sourceId);
      if (sourceMeta.mimeType === DRIVE_FOLDER_MIME) {
        const rootChildren = await driveListChildren(sourceId, excludedStrings);
        driveCopyState.discoveredFiles += rootChildren.filter((c) => {
          const m = c.mimeType === DRIVE_SHORTCUT_MIME ? c.shortcutDetails?.targetMimeType : c.mimeType;
          return m !== DRIVE_FOLDER_MIME;
        }).length;
        appendDriveCopyLog(`📦 Tìm thấy ${rootChildren.length} mục ở thư mục gốc. Bắt đầu sao chép...`);
        syncDriveCopyUi();

        for (const child of rootChildren) {
          await processItem(child, rootDestId, "");
          if (driveCopyState.stopRequested || limitReached) break;
        }
      } else {
        driveCopyState.discoveredFiles = 1;
        syncDriveCopyUi();
        await processItem(sourceMeta, rootDestId, "");
      }

      const elapsedSec = Math.max((Date.now() - startMs) / 1000, 0.001);
      const totalMb = driveCopyState.totalBytes / (1024 * 1024);
      const avgSpeed = totalMb / elapsedSec;

      if (driveCopyState.stopRequested) {
        setDriveCopyStatus("⏹ Đã dừng sao chép theo yêu cầu.");
        appendDriveCopyLog(`⏹ Dừng bởi người dùng sau ${Math.round(elapsedSec)}s. Có thể bấm chạy lại để tiếp tục (tự bỏ qua file đã copy).`);
      } else {
        const barFill = document.getElementById("driveCopyBarFill");
        if (barFill) barFill.style.width = "100%";
        setDriveCopyStatus(
          `🎉 Hoàn tất! Đã copy ${driveCopyState.copied} file (${formatDriveBytes(driveCopyState.totalBytes)}) trong ${Math.round(elapsedSec)}s.`
        );
        appendDriveCopyLog(
          `🎉 XONG! Copy: ${driveCopyState.copied} • Bỏ qua: ${driveCopyState.skipped} • Lỗi: ${driveCopyState.errors} • Tổng: ${formatDriveBytes(driveCopyState.totalBytes)} • TB: ${avgSpeed.toFixed(1)} MB/s`
        );
        notify(`Hoàn tất sao chép ${driveCopyState.copied} file sang Google Drive!`);
      }
    } catch (err) {
      if (err?.message === "JOB_STOPPED") {
        setDriveCopyStatus("⏹ Đã dừng sao chép.");
        appendDriveCopyLog("⏹ Tiến trình đã dừng an toàn.");
      } else if (err?.message === "INSUFFICIENT_DRIVE_SCOPE") {
        setDriveCopyStatus("🔒 Cần cấp quyền Google Drive để thực hiện sao chép.");
        appendDriveCopyLog("🔒 Token hiện tại chưa có quyền Google Drive đầy đủ. Vui lòng bấm nút '🔑 Cấp quyền Google Drive' ở phía trên.");
        notify("Vui lòng bấm 'Cấp quyền Google Drive' rồi thử lại.");
      } else {
        setDriveCopyStatus(`❌ Lỗi: ${err?.message || "Không thể kết nối Google Drive."}`);
        appendDriveCopyLog(`❌ Dừng do lỗi: ${err?.message || err}`);
        notify(`Lỗi Google Drive: ${err?.message || "Không thể sao chép."}`);
      }
    } finally {
      driveCopyState.running = false;
      driveCopyState.paused = false;
      driveCopyState.stopRequested = false;
      syncDriveCopyUi();
    }
  }

  /* =========================================================
     BINDING EVENTS FOR TAB
     ========================================================= */
  function bindEvents() {
    document.querySelectorAll(".tool-cat-btn").forEach((btn) => {
      btn.onclick = () => switchCategory(btn.dataset.toolCat);
    });

    const filterInput = document.getElementById("toolsQuickFilterInput");
    if (filterInput) {
      filterInput.oninput = (e) => applyQuickToolFilter(e.target.value);
    }

    // PDF events
    const clearPdfThumbnails = () => {
      thumbPagesMeta = [];
      const thumbsGrid = document.getElementById("pdfThumbnailsGrid");
      if (thumbsGrid) thumbsGrid.innerHTML = "";
      document.getElementById("pdfExportCheckedBtn")?.classList.add("hidden");
    };

    const pdfInput = document.getElementById("pdfFilesInput");
    if (pdfInput) {
      pdfInput.onchange = (e) => {
        const prevFirst = pdfFiles[0];
        const added = Array.from(e.target.files || []);
        pdfFiles = pdfFiles.concat(added);
        e.target.value = "";
        if (pdfFiles[0] !== prevFirst) clearPdfThumbnails();
        renderPdfFileChips();
        setPdfStatus(pdfFiles.length ? `Đang chọn ${pdfFiles.length} file PDF.` : "");
      };
    }

    document.getElementById("pdfClearFilesBtn")?.addEventListener("click", () => {
      pdfFiles = [];
      if (pdfInput) pdfInput.value = "";
      clearPdfThumbnails();
      renderPdfFileChips();
      setPdfStatus("");
    });

    document.getElementById("pdfFileChips")?.addEventListener("click", (e) => {
      const moveBtn = e.target.closest("[data-pdf-move]");
      if (moveBtn) {
        const prevFirst = pdfFiles[0];
        const [idxStr, deltaStr] = moveBtn.dataset.pdfMove.split(",");
        const idx = Number(idxStr);
        const delta = Number(deltaStr);
        const target = idx + delta;
        if (target >= 0 && target < pdfFiles.length) {
          const tmp = pdfFiles[idx];
          pdfFiles[idx] = pdfFiles[target];
          pdfFiles[target] = tmp;
          if (pdfFiles[0] !== prevFirst) clearPdfThumbnails();
          renderPdfFileChips();
        }
        return;
      }
      const remBtn = e.target.closest("[data-pdf-remove]");
      if (remBtn) {
        const prevFirst = pdfFiles[0];
        pdfFiles.splice(Number(remBtn.dataset.pdfRemove), 1);
        if (pdfFiles[0] !== prevFirst) clearPdfThumbnails();
        renderPdfFileChips();
      }
    });

    document.getElementById("pdfMergeActionBtn")?.addEventListener("click", pdfMergeAll);
    document.getElementById("pdfExtractRangeBtn")?.addEventListener("click", pdfExtractByRange);
    document.getElementById("pdfRotateActionBtn")?.addEventListener("click", pdfRotateAll);
    document.getElementById("pdfCropActionBtn")?.addEventListener("click", pdfCropMargins);
    document.getElementById("pdfStampActionBtn")?.addEventListener("click", pdfStampWatermarkAndNumbers);
    document.getElementById("imagesToPdfBtn")?.addEventListener("click", imagesToPdf);
    document.getElementById("pdfRenderThumbsBtn")?.addEventListener("click", renderPdfThumbnails);
    document.getElementById("pdfExportCheckedBtn")?.addEventListener("click", exportCheckedThumbPages);

    document.getElementById("pdfThumbnailsGrid")?.addEventListener("change", (e) => {
      if (e.target.classList.contains("pdf-thumb-cb")) {
        const idx = Number(e.target.dataset.thumbIdx);
        if (thumbPagesMeta[idx]) {
          thumbPagesMeta[idx].checked = Boolean(e.target.checked);
          e.target.closest(".pdf-thumb-card")?.classList.toggle("is-unchecked", !thumbPagesMeta[idx].checked);
        }
      }
    });

    // Unit Converter events
    document.getElementById("weightValA")?.addEventListener("input", () => updateWeightConverter("A"));
    document.getElementById("weightUnitA")?.addEventListener("change", () => updateWeightConverter("A"));
    document.getElementById("weightValB")?.addEventListener("input", () => updateWeightConverter("B"));
    document.getElementById("weightUnitB")?.addEventListener("change", () => updateWeightConverter("A"));
    document.getElementById("weightSwapBtn")?.addEventListener("click", () => {
      const uA = document.getElementById("weightUnitA");
      const uB = document.getElementById("weightUnitB");
      if (uA && uB) {
        const tmp = uA.value;
        uA.value = uB.value;
        uB.value = tmp;
        updateWeightConverter("A");
      }
    });

    document.getElementById("lengthValA")?.addEventListener("input", () => updateLengthConverter("A"));
    document.getElementById("lengthUnitA")?.addEventListener("change", () => updateLengthConverter("A"));
    document.getElementById("lengthValB")?.addEventListener("input", () => updateLengthConverter("B"));
    document.getElementById("lengthUnitB")?.addEventListener("change", () => updateLengthConverter("A"));
    document.getElementById("lengthSwapBtn")?.addEventListener("click", () => {
      const uA = document.getElementById("lengthUnitA");
      const uB = document.getElementById("lengthUnitB");
      if (uA && uB) {
        const tmp = uA.value;
        uA.value = uB.value;
        uB.value = tmp;
        updateLengthConverter("A");
      }
    });

    // Docs, Font, JSON/CSV, Text, Math, Diff events
    document.getElementById("convertToXlsxBtn")?.addEventListener("click", () => handleCsvXlsx("xlsx"));
    document.getElementById("convertToCsvBtn")?.addEventListener("click", () => handleCsvXlsx("csv"));
    document.getElementById("exportDocxBtn")?.addEventListener("click", () => handleDocExport("docx"));
    document.getElementById("exportTxtBtn")?.addEventListener("click", () => handleDocExport("txt"));

    document.getElementById("vnFontConvertBtn")?.addEventListener("click", async () => {
      const srcVal = document.getElementById("vnFontSource")?.value || "";
      const dir = document.getElementById("vnFontDirection")?.value || "vni_to_uni";
      const outEl = document.getElementById("vnFontResult");
      const converted = convertVnFont(srcVal, dir);
      if (outEl) outEl.value = converted;
      if (converted) {
        try {
          await navigator.clipboard.writeText(converted);
          notify("Đã chuyển mã & sao chép kết quả!");
        } catch {
          notify("Đã chuyển mã font!");
        }
      }
    });

    document.getElementById("formatJsonBtn")?.addEventListener("click", () => {
      const ta = document.getElementById("jsonCsvInput");
      if (!ta || !ta.value.trim()) return notify("Hãy dán chuỗi JSON cần định dạng.");
      try {
        ta.value = JSON.stringify(JSON.parse(ta.value), null, 2);
        notify("Đã định dạng JSON chuẩn!");
      } catch {
        notify("Chuỗi JSON không hợp lệ.");
      }
    });

    document.getElementById("csvToJsonBtn")?.addEventListener("click", () => {
      const ta = document.getElementById("jsonCsvInput");
      if (!ta || !ta.value.trim()) return notify("Hãy dán dữ liệu CSV cần chuyển đổi.");
      const rows = parseSimpleCsv(ta.value);
      ta.value = JSON.stringify(rows, null, 2);
      notify(`Đã chuyển ${rows.length} dòng CSV sang JSON!`);
    });

    document.getElementById("jsonToCsvBtn")?.addEventListener("click", async () => {
      const ta = document.getElementById("jsonCsvInput");
      if (!ta || !ta.value.trim()) return notify("Hãy dán dữ liệu JSON cần chuyển sang CSV.");
      try {
        const XLSX = await ensureXlsxLib();
        const arr = JSON.parse(ta.value);
        const rows = Array.isArray(arr) ? arr : [arr];
        if (!rows.length) return notify("Mảng JSON đang rỗng.");
        const ws = XLSX.utils.json_to_sheet(rows);
        ta.value = XLSX.utils.sheet_to_csv(ws);
        notify("Đã chuyển JSON sang CSV!");
      } catch {
        notify("Dữ liệu JSON không đúng định dạng mảng/đối tượng.");
      }
    });

    const textCleanInp = document.getElementById("textCleanInput");
    const refreshTextStats = () => {
      const txt = textCleanInp?.value || "";
      const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
      const lines = txt ? txt.split(/\r?\n/).length : 0;
      const statsEl = document.getElementById("textCleanStats");
      if (statsEl) statsEl.textContent = `${txt.length} ký tự • ${words} từ • ${lines} dòng`;
    };
    textCleanInp?.addEventListener("input", refreshTextStats);

    document.getElementById("textDedupeBtn")?.addEventListener("click", () => {
      if (!textCleanInp) return;
      const seen = new Set();
      const lines = textCleanInp.value.split(/\r?\n/).filter((ln) => {
        const k = ln.trim();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      textCleanInp.value = lines.join("\n");
      refreshTextStats();
      notify(`Đã lọc trùng, còn ${lines.length} dòng.`);
    });

    document.getElementById("textUpperBtn")?.addEventListener("click", () => {
      if (!textCleanInp) return;
      textCleanInp.value = textCleanInp.value.toUpperCase();
      refreshTextStats();
    });

    document.getElementById("textTrimLinesBtn")?.addEventListener("click", () => {
      if (!textCleanInp) return;
      textCleanInp.value = textCleanInp.value
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .join("\n");
      refreshTextStats();
    });

    document.getElementById("pctBaseVal")?.addEventListener("input", updatePercentageCalc);
    document.getElementById("pctRateVal")?.addEventListener("input", updatePercentageCalc);
    document.getElementById("runDiffBtn")?.addEventListener("click", runTextDiff);

    // 2FA TOTP & QR events
    document.getElementById("totpAddAccountBtn")?.addEventListener("click", async () => {
      const issuer = document.getElementById("totpIssuerInput")?.value || "";
      const secretField = document.getElementById("totpSecretField");
      const rawSec = secretField?.value || "";
      const parsed = parseOtpAuthOrSecret(rawSec, issuer);
      if (!parsed.secret || parsed.secret.length < 8) {
        return notify("Secret Key Base32 không hợp lệ (chỉ gồm chữ cái A-Z và số 2-7).");
      }
      totpAccounts.push(parsed);
      saveLocalTotp();
      if (secretField) secretField.value = "";
      await renderTotpVault();
      notify(`Đã thêm tài khoản 2FA: ${parsed.label}`);
    });

    document.getElementById("totpVaultContainer")?.addEventListener("click", async (e) => {
      const copyBtn = e.target.closest(".totp-copy-code-btn");
      if (copyBtn) {
        const code = copyBtn.dataset.totpCode || "";
        if (/^\d{6}$/.test(code)) {
          try {
            await navigator.clipboard.writeText(code);
            notify(`Đã sao chép mã 2FA: ${code}`);
          } catch {}
        }
        return;
      }

      const delBtn = e.target.closest(".totp-del-btn");
      if (delBtn) {
        const id = delBtn.dataset.totpId;
        totpAccounts = totpAccounts.filter((x) => x.id !== id);
        saveLocalTotp();
        await renderTotpVault();
        notify("Đã xóa tài khoản 2FA khỏi danh sách.");
      }
    });

    document.getElementById("totpSyncSaveDriveBtn")?.addEventListener("click", saveTotpToGoogleDrive);
    document.getElementById("totpSyncLoadDriveBtn")?.addEventListener("click", loadTotpFromGoogleDrive);
    document.getElementById("qrMakeBtn")?.addEventListener("click", generateQrCanvas);

    // Image Batch, ZIP & Video Frame events
    document.getElementById("imgBatchRunBtn")?.addEventListener("click", runImageBatch);
    document.getElementById("createZipBtn")?.addEventListener("click", createZipArchive);
    document.getElementById("inspectZipBtn")?.addEventListener("click", inspectZipArchive);

    const videoInp = document.getElementById("videoFrameInput");
    const videoEl = document.getElementById("videoFramePlayer");
    const capBtn = document.getElementById("captureVideoFrameBtn");
    if (videoInp && videoEl) {
      videoInp.onchange = () => {
        const f = videoInp.files?.[0];
        if (!f) return;
        if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
        videoObjectUrl = URL.createObjectURL(f);
        videoEl.src = videoObjectUrl;
        videoEl.classList.remove("hidden");
        capBtn?.classList.remove("hidden");
      };
    }
    capBtn?.addEventListener("click", captureVideoFrame);

    // Google Drive Folder Copier events
    document.getElementById("driveCopyGrantBtn")?.addEventListener("click", () => {
      window.CalendarApi?.loginWithDrive?.(true, "drive");
    });
    document.getElementById("driveCopyStartBtn")?.addEventListener("click", runDriveCopyJob);
    document.getElementById("driveCopyPauseBtn")?.addEventListener("click", () => {
      if (!driveCopyState.running) return;
      driveCopyState.paused = !driveCopyState.paused;
      setDriveCopyStatus(driveCopyState.paused ? "⏸ Đang tạm dừng sao chép..." : "▶ Đang tiếp tục sao chép...");
      appendDriveCopyLog(driveCopyState.paused ? "⏸ Người dùng tạm dừng." : "▶ Tiếp tục sao chép.");
      syncDriveCopyUi();
    });
    document.getElementById("driveCopyStopBtn")?.addEventListener("click", () => {
      if (!driveCopyState.running) return;
      driveCopyState.stopRequested = true;
      driveCopyState.paused = false;
      setDriveCopyStatus("⏹ Đang dừng tiến trình...");
      syncDriveCopyUi();
    });
    document.getElementById("driveCopyClearLogBtn")?.addEventListener("click", () => {
      driveCopyState.logs = [];
      const box = document.getElementById("driveCopyLogBox");
      if (box) box.textContent = "Chưa có nhật ký sao chép.";
    });

    if (!driveAuthListenerBound) {
      driveAuthListenerBound = true;
      window.addEventListener("dhp:auth-updated", () => {
        updateDriveCopyAuthBadge();
        updateTotpDriveBadge();
      });
    }
  }

  async function initTab() {
    loadLocalTotp();
    bindEvents();

    const queryCat = new URLSearchParams(window.location.search).get("tool_cat") || "";
    let pendingCat = "";
    try {
      pendingCat = sessionStorage.getItem("dhp_pending_tool_cat") || "";
      if (pendingCat) sessionStorage.removeItem("dhp_pending_tool_cat");
    } catch {}
    const validCats = ["pdf", "unit", "docs", "auth", "media", "drive"];
    const targetCat = [queryCat, pendingCat, currentCat].find((c) => validCats.includes(c)) || "pdf";

    switchCategory(targetCat);
    renderPdfFileChips();
    updateWeightConverter("A");
    updateLengthConverter("A");
    updatePercentageCalc();
    updateTotpDriveBadge();
    updateDriveCopyAuthBadge();
    syncDriveCopyUi();
    if (targetCat === "auth") {
      await renderTotpVault();
    }
  }

  return { initTab };
})();
