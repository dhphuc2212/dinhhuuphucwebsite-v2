window.DhpPdfSuite = (function () {
  const FAV_STORAGE_KEY = "dhp_pdf_fav_tools_v1";
  const PAPER_SIZES = {
    A4: [595.28, 841.89],
    Letter: [612, 792],
    A3: [841.89, 1190.55],
    A5: [419.53, 595.28],
    Legal: [612, 1008]
  };

  const PDF_TOOLS = [
    // TỔ CHỨC TRANG (8)
    { id: "studio", cat: "organize", popular: true, icon: "🧩", title: "PDF Studio (Tổ chức trang)", badge: "PDF STUDIO", desc: "Xem lưới trang trực quan: kéo-thả sắp xếp, xoay từng trang riêng, nhân bản, xóa, chèn trang trắng và tải PDF mới.", keywords: "studio organize grid thumbnail reorder sap xep keo tha xoay nhan ban" },
    { id: "merge", cat: "organize", popular: true, icon: "🔗", title: "Gộp nhiều file PDF", badge: "MERGE PDF", desc: "Nối toàn bộ các file PDF trong danh sách phía trên theo đúng thứ tự đã sắp xếp (không nén lại chất lượng).", keywords: "gop merge noi nhieu file" },
    { id: "split", cat: "organize", popular: true, icon: "✂️", title: "Tách PDF (Dải / N trang / ZIP)", badge: "SPLIT PDF", desc: "Tách theo dải số (VD: 2-5, 8-end), chia mỗi N trang thành nhiều file (.ZIP) hoặc tách từng trang riêng (.ZIP).", keywords: "tach split extract zip range" },
    { id: "delete_pages", cat: "organize", popular: false, icon: "🗑️", title: "Xóa trang theo dải số", badge: "DELETE PAGES", desc: "Nhập danh sách trang cần bỏ đi (VD: 1, 4-6), tự động giữ lại toàn bộ các trang còn lại.", keywords: "xoa trang delete remove pages" },
    { id: "odd_even", cat: "organize", popular: false, icon: "🔢", title: "Tách trang Lẻ / Chẵn", badge: "ODD / EVEN", desc: "Trích riêng trang lẻ (1, 3, 5...), trang chẵn (2, 4, 6...) hoặc xuất cả 2 file (hữu ích khi scan 1 mặt).", keywords: "le chan odd even scan" },
    { id: "reverse", cat: "organize", popular: false, icon: "🔁", title: "Đảo ngược thứ tự trang", badge: "REVERSE", desc: "Lật ngược toàn bộ thứ tự trang (từ trang cuối lên trang đầu) chỉ với 1 lần bấm.", keywords: "dao nguoc reverse flip order" },
    { id: "rotate", cat: "organize", popular: false, icon: "↻", title: "Xoay trang PDF", badge: "ROTATE", desc: "Xoay 90°, 180° hoặc 270° cho toàn bộ trang hoặc chỉ dải trang chỉ định (không làm giảm chất lượng).", keywords: "xoay rotate lat trang" },
    { id: "interleave", cat: "organize", popular: false, icon: "📑", title: "Ghép xen kẽ Scan 2 mặt", badge: "INTERLEAVE", desc: "Ghép xen kẽ File 1 (mặt trước) và File 2 (mặt sau) thành thứ tự chuẩn 1A, 1B, 2A, 2B... (hỗ trợ đảo chiều mặt sau).", keywords: "scan 2 mat front back interleave xen ke" },

    // KÝ, CHỈNH SỬA & BẢO MẬT (6)
    { id: "sign_annotate", cat: "edit", popular: true, icon: "✍️", title: "Ký tên, Chèn chữ & Logo", badge: "PDF EDITOR", desc: "Vẽ chữ ký tay, gõ chữ (hỗ trợ tiếng Việt có dấu) hoặc tải ảnh/con dấu rồi bấm trực tiếp lên vị trí trang PDF cần đóng.", keywords: "ky ten sign signature editor chen chu anh logo con dau" },
    { id: "redact", cat: "edit", popular: true, icon: "⬛", title: "Che bôi đen bảo mật (Redact)", badge: "SECURE REDACT", desc: "Kéo vẽ khung đen che CCCD/SĐT/giá tiền. Trang bị che sẽ được phẳng hóa thành ảnh nét cao để xóa vĩnh viễn lớp chữ bên dưới.", keywords: "che boi den redact bao mat an thong tin" },
    { id: "watermark", cat: "edit", popular: true, icon: "💧", title: "Đóng dấu Watermark tùy chỉnh", badge: "WATERMARK", desc: "Chèn chữ mờ chéo toàn trang (hỗ trợ tiếng Việt có dấu), tùy chọn cỡ chữ, góc xoay, màu sắc và độ trong suốt.", keywords: "watermark dong dau chu mo ban quyen" },
    { id: "page_numbers", cat: "edit", popular: false, icon: "🔖", title: "Đánh số trang & Header/Footer", badge: "HEADER & FOOTER", desc: "Chèn tiêu đề đầu/cuối trang, số trang (Trang 1 / N), tên file hoặc ngày tháng ở 6 vị trí tùy chọn.", keywords: "danh so trang header footer ngay" },
    { id: "bates", cat: "edit", popular: false, icon: "🏛️", title: "Đánh số hồ sơ (Bates Number)", badge: "BATES NUMBER", desc: "Đánh mã hồ sơ pháp lý liên tiếp (VD: HS-000001) xuyên suốt 1 hoặc nhiều file PDF cùng lúc.", keywords: "bates numbering phap ly ho so ma so" },
    { id: "flatten", cat: "edit", popular: false, icon: "📌", title: "Làm phẳng Form (Flatten PDF)", badge: "FLATTEN FORM", desc: "Khóa toàn bộ các trường biểu mẫu (AcroForm) đã điền thành nội dung cố định để tránh bị chỉnh sửa nhầm.", keywords: "flatten form khoa bieu mau" },

    // NÉN, KHỔ GIẤY & IN ẤN (5)
    { id: "compress", cat: "print", popular: true, icon: "🗜️", title: "Nén giảm dung lượng PDF", badge: "COMPRESS PDF", desc: "Giảm dung lượng file PDF cục bộ theo 4 chế độ (Tối ưu cấu trúc / Nhẹ 180 DPI / Cân bằng 140 DPI / Mạnh 96 DPI) và đo % giảm thực tế.", keywords: "nen compress giam dung luong nho file" },
    { id: "resize", cat: "print", popular: false, icon: "📐", title: "Đổi khổ giấy (A4 / Letter / A3)", badge: "RESIZE PAGES", desc: "Chuẩn hóa toàn bộ trang về đúng khổ A4, Letter, A3, A5 hoặc Legal, tự căn giữa và giữ nguyên tỷ lệ sắc nét.", keywords: "resize doi kho giay a4 letter a3 a5 legal" },
    { id: "crop_margin", cat: "print", popular: false, icon: "🖼️", title: "Cắt lề & Thêm lề đóng gáy", badge: "CROP / MARGIN", desc: "Cắt gọn lề trắng thừa 4 cạnh (Crop) hoặc mở rộng thêm lề trắng để đóng gáy / đục lỗ / ghi chú in ấn.", keywords: "cat le crop them le margin dong gay" },
    { id: "nup", cat: "print", popular: false, icon: "🗞️", title: "Gộp 2 / 4 trang lên 1 tờ (N-Up)", badge: "N-UP PRINT", desc: "Xếp 2 trang hoặc 4 trang PDF gọn trên 1 tờ A4 để in tài liệu phát tay tiết kiệm giấy (giữ nguyên vector sắc nét).", keywords: "nup gop trang in 2 trang 4 trang tiet kiem giay" },
    { id: "grayscale", cat: "print", popular: false, icon: "🖨️", title: "Chuyển PDF Đen Trắng", badge: "GRAYSCALE", desc: "Chuyển tài liệu PDF màu sang thang màu xám rõ nét cho in ấn văn phòng tiết kiệm mực màu.", keywords: "den trang grayscale trang den in an" },

    // CHUYỂN ĐỔI (4)
    { id: "pdf_to_images", cat: "convert", popular: true, icon: "🖼️", title: "PDF → Ảnh PNG / JPG / WebP (.ZIP)", badge: "PDF TO IMAGES", desc: "Xuất toàn bộ hoặc dải trang PDF thành ảnh chất lượng cao (lên tới 3.0x in ấn) và đóng gói tải 1 lần bằng file .ZIP.", keywords: "pdf to png jpg webp anh hinh zip" },
    { id: "images_to_pdf", cat: "convert", popular: true, icon: "📷", title: "Ghép nhiều ảnh → 1 file PDF", badge: "IMAGES TO PDF", desc: "Chọn nhiều ảnh JPG/PNG/WebP, sắp xếp thứ tự và đóng gói thành 1 file PDF chuẩn khổ A4 hoặc vừa khít ảnh.", keywords: "anh sang pdf images to pdf jpg png webp" },
    { id: "pdf_to_text", cat: "convert", popular: false, icon: "📝", title: "PDF → Text / Markdown & Đếm từ", badge: "PDF TO TEXT", desc: "Trích xuất toàn bộ văn bản từng trang, đếm số từ/ký tự/thời gian đọc và xuất ra file .TXT hoặc .MD.", keywords: "pdf to text markdown dem tu word count trich xuat chu" },
    { id: "text_to_pdf", cat: "convert", popular: false, icon: "📄", title: "Văn bản / Markdown → PDF", badge: "TEXT TO PDF", desc: "Biến văn bản thuần hoặc Markdown tiếng Việt có dấu thành tài liệu PDF khổ A4 phân trang sạch đẹp.", keywords: "text markdown sang pdf tao pdf" },

    // KIỂM TRA & SO SÁNH (3)
    { id: "metadata", cat: "inspect", popular: false, icon: "🏷️", title: "Sửa & Xóa sạch Metadata PDF", badge: "METADATA", desc: "Xem, chỉnh sửa Tiêu đề/Tác giả/Từ khóa hoặc bấm 1 nút xóa sạch toàn bộ Metadata ẩn trước khi gửi file.", keywords: "metadata xoa thong tin tac gia tieu de bao mat" },
    { id: "inspector", cat: "inspect", popular: false, icon: "🔎", title: "Kiểm tra cấu trúc & Link PDF", badge: "INSPECTOR", desc: "Phân tích chi tiết dung lượng, kích thước mm/pt & khổ giấy từng trang, trích xuất toàn bộ đường link (xuất CSV).", keywords: "inspector kiem tra kich thuoc link url csv cau truc" },
    { id: "compare", cat: "inspect", popular: false, icon: "⚖️", title: "So sánh 2 file PDF trực quan", badge: "COMPARE PDF", desc: "So sánh từng trang giữa 2 phiên bản PDF theo chế độ Song song, Phủ chồng hoặc Bản đồ khác biệt màu đỏ kèm % thay đổi.", keywords: "so sanh compare diff 2 file khac biet" }
  ];

  let deps = null;
  let pdfFiles = [];
  let activeCat = "popular";
  let activeToolId = "studio";
  let searchQuery = "";
  let favorites = new Set(["studio", "merge", "compress", "sign_annotate", "pdf_to_images"]);
  let globalListenersBound = false;

  // State cho PDF Studio
  let studioPages = []; // { uid, fileIdx, pageIndex, rotation, blank, width, height, thumbUrl, jpgUrl }
  let studioDragIdx = -1;

  // State cho PDF Editor (Sign & Annotate)
  let editorState = {
    pageNum: 1,
    totalPages: 0,
    mode: "signature", // signature | text | image
    overlays: [], // { id, pageIndex, type, xNorm, yNorm, wNorm, hNorm, dataUrl, text, fontSize, color }
    sigDataUrl: "",
    uploadedImgUrl: "",
    viewportW: 1,
    viewportH: 1
  };

  // State cho Secure Redact
  let redactState = {
    pageNum: 1,
    totalPages: 0,
    boxes: [], // { pageIndex, xNorm, yNorm, wNorm, hNorm }
    drawing: false,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0
  };

  // State cho Compare
  let compareState = {
    pageNum: 1,
    maxPages: 1,
    mode: "side" // side | overlay | diff
  };

  // State cho Images to PDF
  let imagesToPdfFiles = [];

  const esc = (s) => (deps?.esc ? deps.esc(s) : String(s || "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m])));
  const notify = (msg) => deps?.notify?.(msg);

  function setStatus(msg) {
    const el = document.getElementById("pdfGlobalStatus");
    if (el) el.textContent = msg || "";
  }

  function formatSize(bytes = 0) {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / 1024).toFixed(1)} KB`;
  }

  function loadFavorites() {
    try {
      const raw = localStorage.getItem(FAV_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length) favorites = new Set(arr);
      }
    } catch {}
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(Array.from(favorites)));
    } catch {}
  }

  function parsePageRanges(rangeStr, totalPages) {
    const raw = String(rangeStr || "").trim().toLowerCase();
    if (!raw) return [];
    const set = new Set();
    const tokens = raw.split(",").map((s) => s.trim()).filter(Boolean);
    for (const tok of tokens) {
      if (tok === "all" || tok === "tatca") {
        for (let p = 1; p <= totalPages; p++) set.add(p - 1);
      } else if (tok === "odd" || tok === "le") {
        for (let p = 1; p <= totalPages; p += 2) set.add(p - 1);
      } else if (tok === "even" || tok === "chan") {
        for (let p = 2; p <= totalPages; p += 2) set.add(p - 1);
      } else if (tok.includes("-")) {
        const [aRaw, bRaw] = tok.split("-").map((x) => x.trim());
        const start = Math.max(1, parseInt(aRaw || "1", 10) || 1);
        const end = !bRaw || bRaw === "end" || bRaw === "cuoi" ? totalPages : Math.min(totalPages, parseInt(bRaw, 10) || totalPages);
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

  function isAsciiSafe(str = "") {
    return /^[\x20-\x7E]*$/.test(String(str || ""));
  }

  function encodeWinAnsiSafe(text = "") {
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

  function renderTextToPngBytes(text, { fontSize = 32, color = "#1e293b", fontWeight = "700", fontFamily = "Inter, Arial, sans-serif", pad = 12, scale = 3 } = {}) {
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d");
    const fontCss = `${fontWeight} ${fontSize * scale}px ${fontFamily}`;
    ctx.font = fontCss;
    const metrics = ctx.measureText(text);
    const w = Math.max(20, Math.ceil(metrics.width + pad * 2 * scale));
    const h = Math.max(20, Math.ceil(fontSize * 1.38 * scale + pad * 2 * scale));
    cv.width = w;
    cv.height = h;
    ctx.font = fontCss;
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.fillText(text, pad * scale, h / 2);
    const dataUrl = cv.toDataURL("image/png");
    const bin = atob(dataUrl.split(",")[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, widthPt: w / scale, heightPt: h / scale, dataUrl };
  }

  function dataUrlToUint8(dataUrl) {
    const bin = atob(dataUrl.split(",")[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function embedImageFileAsPdfImage(doc, file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const lower = (file.name || "").toLowerCase();
    try {
      if (file.type === "image/png" || lower.endsWith(".png")) return await doc.embedPng(bytes);
      if (file.type === "image/jpeg" || /\.jpe?g$/i.test(lower)) return await doc.embedJpg(bytes);
    } catch {}
    const bmp = await createImageBitmap(file);
    const cv = document.createElement("canvas");
    cv.width = bmp.width;
    cv.height = bmp.height;
    cv.getContext("2d").drawImage(bmp, 0, 0);
    bmp.close();
    const pngBlob = await new Promise((r) => cv.toBlob(r, "image/png"));
    return await doc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
  }

  function detectPaperName(wPt, hPt) {
    const minD = Math.min(wPt, hPt);
    const maxD = Math.max(wPt, hPt);
    for (const [name, [pw, ph]] of Object.entries(PAPER_SIZES)) {
      if (Math.abs(minD - pw) < 12 && Math.abs(maxD - ph) < 12) return name;
    }
    return "Tùy chỉnh";
  }

  function requirePdfCount(minCount = 1) {
    if (pdfFiles.length < minCount) {
      notify(minCount === 1 ? "Hãy thả hoặc chọn ít nhất 1 file PDF ở khung phía trên." : `Công cụ này cần ít nhất ${minCount} file PDF trong danh sách.`);
      return false;
    }
    return true;
  }

  /* =========================================================
     FILE DROPZONE & CHIPS
     ========================================================= */
  function addIncomingFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    const pdfs = incoming.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""));
    const imgs = incoming.filter((f) => /^image\/(png|jpeg|webp)$/i.test(f.type || "") || /\.(png|jpe?g|webp)$/i.test(f.name || ""));

    if (pdfs.length) {
      const prevFirst = pdfFiles[0];
      pdfFiles = pdfFiles.concat(pdfs);
      if (pdfFiles[0] !== prevFirst) resetVisualCaches();
      renderFileChips();
      setStatus(`Đã nạp ${pdfFiles.length} file PDF (${formatSize(pdfFiles.reduce((s, f) => s + f.size, 0))}).`);
      if (["studio", "sign_annotate", "redact", "metadata", "inspector", "compare"].includes(activeToolId)) {
        renderActiveTool();
      }
    }
    if (imgs.length) {
      imagesToPdfFiles = imagesToPdfFiles.concat(imgs);
      notify(`Đã thêm ${imgs.length} ảnh vào công cụ Ghép ảnh → PDF.`);
      if (!pdfs.length) {
        selectTool("images_to_pdf", "convert");
      } else if (activeToolId === "images_to_pdf") {
        renderActiveTool();
      }
    }
    if (!pdfs.length && !imgs.length) {
      notify("Chỉ hỗ trợ file PDF hoặc ảnh JPG/PNG/WebP.");
    }
  }

  function resetVisualCaches() {
    studioPages = [];
    editorState.overlays = [];
    editorState.pageNum = 1;
    editorState.totalPages = 0;
    redactState.boxes = [];
    redactState.pageNum = 1;
    redactState.totalPages = 0;
    compareState.pageNum = 1;
  }

  function renderFileChips() {
    const wrap = document.getElementById("pdfFileChips");
    if (!wrap) return;
    if (!pdfFiles.length) {
      wrap.innerHTML = `<span class="ai-hint" style="margin:0;">Chưa chọn file PDF nào. Kéo-thả hoặc chọn nhiều file PDF để thao tác ngay với cả 26 công cụ bên dưới.</span>`;
      return;
    }
    wrap.innerHTML = pdfFiles
      .map(
        (f, idx) => `
        <span class="pdf-file-chip">
          <span>${idx + 1}. ${esc(f.name)} (${formatSize(f.size)})</span>
          ${idx > 0 ? `<button type="button" data-pdf-move="${idx},-1" title="Chuyển lên">↑</button>` : ""}
          ${idx < pdfFiles.length - 1 ? `<button type="button" data-pdf-move="${idx},1" title="Chuyển xuống">↓</button>` : ""}
          <button type="button" data-pdf-remove="${idx}" title="Xóa file này">✕</button>
        </span>
      `
      )
      .join("");
  }

  /* =========================================================
     LEFT RAIL & TOOL SWITCHER (ZERO-SCROLL)
     ========================================================= */
  function getFilteredTools() {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return PDF_TOOLS.filter((t) => `${t.title} ${t.desc} ${t.keywords} ${t.badge}`.toLowerCase().includes(q));
    }
    if (activeCat === "all") return PDF_TOOLS;
    if (activeCat === "popular") {
      const favList = PDF_TOOLS.filter((t) => favorites.has(t.id));
      const popRest = PDF_TOOLS.filter((t) => t.popular && !favorites.has(t.id));
      return favList.concat(popRest);
    }
    return PDF_TOOLS.filter((t) => t.cat === activeCat);
  }

  function renderRail() {
    document.querySelectorAll("#pdfRailCats .pdf-rail-cat-btn").forEach((btn) => {
      btn.classList.toggle("active", !searchQuery.trim() && btn.dataset.pdfCat === activeCat);
    });

    const listEl = document.getElementById("pdfRailList");
    if (!listEl) return;
    const tools = getFilteredTools();
    if (!tools.length) {
      listEl.innerHTML = `<div class="ai-hint" style="padding:8px;">Không tìm thấy công cụ PDF phù hợp.</div>`;
      return;
    }

    listEl.innerHTML = tools
      .map((t) => {
        const isFav = favorites.has(t.id);
        return `
          <div class="pdf-rail-item ${t.id === activeToolId ? "active" : ""}" data-pdf-tool="${t.id}" role="button" tabindex="0">
            <span class="pdf-rail-item-main">
              <span>${t.icon}</span>
              <span class="pdf-rail-item-label">${esc(t.title)}</span>
            </span>
            <button type="button" class="pdf-rail-star ${isFav ? "is-fav" : ""}" data-pdf-fav="${t.id}" title="${isFav ? "Bỏ ghim" : "Ghim vào Phổ biến"}">${isFav ? "★" : "☆"}</button>
          </div>
        `;
      })
      .join("");
  }

  function selectTool(toolId, switchCat = null) {
    const found = PDF_TOOLS.find((t) => t.id === toolId);
    if (!found) return;
    activeToolId = found.id;
    if (switchCat) activeCat = switchCat;
    renderRail();
    renderActiveTool();
  }

  function applyExternalFilter(keyword) {
    const q = String(keyword || "").trim();
    searchQuery = q;
    const inp = document.getElementById("pdfToolSearchInput");
    if (inp) inp.value = q;
    renderRail();
    if (q) {
      const matches = getFilteredTools();
      if (matches.length && !matches.some((m) => m.id === activeToolId)) {
        activeToolId = matches[0].id;
        renderRail();
        renderActiveTool();
      }
      return matches.length > 0;
    }
    return true;
  }

  /* =========================================================
     RIGHT ACTIVE STAGE RENDERER (26 TOOLS)
     ========================================================= */
  function renderActiveTool() {
    const tool = PDF_TOOLS.find((t) => t.id === activeToolId) || PDF_TOOLS[0];
    const titleEl = document.getElementById("pdfStageTitle");
    const descEl = document.getElementById("pdfStageDesc");
    const badgeEl = document.getElementById("pdfStageBadge");
    const bodyEl = document.getElementById("pdfStageBody");
    if (!bodyEl) return;

    if (titleEl) titleEl.textContent = `${tool.icon} ${tool.title}`;
    if (descEl) descEl.textContent = tool.desc;
    if (badgeEl) badgeEl.textContent = tool.badge;

    switch (tool.id) {
      case "studio":
        renderStudioStage(bodyEl);
        break;
      case "merge":
        bodyEl.innerHTML = `
          <p class="tool-desc">Đang có <strong>${pdfFiles.length}</strong> file PDF trong hàng đợi phía trên. Bấm <code>↑ / ↓</code> trên từng thẻ file để đổi thứ tự nối.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="psMergeBtn" class="btn btn-primary btn-sm">🔗 Gộp & Tải file PDF</button>
          </div>
        `;
        document.getElementById("psMergeBtn").onclick = runMergePdf;
        break;

      case "split":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Chế độ tách</label>
              <select id="psSplitMode" class="tool-select">
                <option value="range">Giữ theo dải trang (xuất 1 PDF)</option>
                <option value="every_n">Chia mỗi N trang thành 1 file (.ZIP)</option>
                <option value="single">Tách từng trang riêng lẻ (.ZIP)</option>
              </select>
            </div>
            <div id="psSplitParamWrap">
              <label class="mini-label" id="psSplitParamLabel">Dải trang giữ lại (VD: 1-3, 5, 8-end)</label>
              <input type="text" id="psSplitParam" class="tool-field" value="1-end" placeholder="VD: 2-5, 8-end" />
            </div>
          </div>
          <button type="button" id="psSplitBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">✂️ Tách & Tải về</button>
        `;
        const splitModeSel = document.getElementById("psSplitMode");
        splitModeSel.onchange = () => {
          const mode = splitModeSel.value;
          const wrap = document.getElementById("psSplitParamWrap");
          const lbl = document.getElementById("psSplitParamLabel");
          const inp = document.getElementById("psSplitParam");
          if (mode === "single") {
            wrap.classList.add("hidden");
          } else if (mode === "every_n") {
            wrap.classList.remove("hidden");
            lbl.textContent = "Số trang mỗi file con (N)";
            inp.value = "2";
            inp.placeholder = "VD: 2 hoặc 5";
          } else {
            wrap.classList.remove("hidden");
            lbl.textContent = "Dải trang giữ lại (VD: 1-3, 5, 8-end)";
            inp.value = "2-end";
            inp.placeholder = "VD: 2-5, 8-end";
          }
        };
        document.getElementById("psSplitBtn").onclick = runSplitPdf;
        break;

      case "delete_pages":
        bodyEl.innerHTML = `
          <div>
            <label class="mini-label">Nhập các trang muốn XÓA BỎ (VD: 1, 4-6, end)</label>
            <input type="text" id="psDeleteRange" class="tool-field" value="1" placeholder="VD: 1, 3-5" />
          </div>
          <button type="button" id="psDeleteBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">🗑️ Xóa các trang này & Tải PDF</button>
        `;
        document.getElementById("psDeleteBtn").onclick = runDeletePages;
        break;

      case "odd_even":
        bodyEl.innerHTML = `
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="psOddBtn" class="btn btn-primary btn-sm">Xuất Trang Lẻ (1, 3, 5...)</button>
            <button type="button" id="psEvenBtn" class="btn btn-outline btn-sm">Xuất Trang Chẵn (2, 4, 6...)</button>
            <button type="button" id="psBothOddEvenBtn" class="btn btn-outline btn-sm">Xuất cả 2 file (.ZIP)</button>
          </div>
        `;
        document.getElementById("psOddBtn").onclick = () => runOddEven("odd");
        document.getElementById("psEvenBtn").onclick = () => runOddEven("even");
        document.getElementById("psBothOddEvenBtn").onclick = () => runOddEven("both");
        break;

      case "reverse":
        bodyEl.innerHTML = `
          <p class="tool-desc">Đảo ngược toàn bộ thứ tự trang của file PDF đầu tiên (trang cuối thành trang 1).</p>
          <button type="button" id="psReverseBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">🔁 Đảo ngược & Tải PDF</button>
        `;
        document.getElementById("psReverseBtn").onclick = runReversePdf;
        break;

      case "rotate":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Góc xoay</label>
              <select id="psRotateAngle" class="tool-select">
                <option value="90">Xoay 90° theo chiều kim đồng hồ</option>
                <option value="180">Xoay 180° (lật ngược)</option>
                <option value="270">Xoay 270° (ngược chiều kim đồng hồ)</option>
              </select>
            </div>
            <div>
              <label class="mini-label">Áp dụng cho dải trang (để trống = tất cả)</label>
              <input type="text" id="psRotateRange" class="tool-field" placeholder="VD: all hoặc 1, 3-5" />
            </div>
          </div>
          <button type="button" id="psRotateBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">↻ Xoay & Tải PDF</button>
        `;
        document.getElementById("psRotateBtn").onclick = runRotatePdf;
        break;

      case "interleave":
        bodyEl.innerHTML = `
          <p class="tool-desc">Cần nạp <strong>2 file PDF</strong> ở khung phía trên: File 1 = các trang mặt trước (1, 3, 5...), File 2 = các trang mặt sau (2, 4, 6...).</p>
          <label class="drive-copy-check-label">
            <input type="checkbox" id="psInterleaveReverseBack" checked />
            <span>Đảo ngược thứ tự File 2 (phù hợp khi lật cả xấp giấy trên khay scan ADF)</span>
          </label>
          <button type="button" id="psInterleaveBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">📑 Ghép xen kẽ & Tải PDF</button>
        `;
        document.getElementById("psInterleaveBtn").onclick = runInterleavePdf;
        break;

      case "sign_annotate":
        renderSignAnnotateStage(bodyEl);
        break;

      case "redact":
        renderRedactStage(bodyEl);
        break;

      case "watermark":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Nội dung Watermark (hỗ trợ tiếng Việt có dấu)</label>
              <input type="text" id="psWmText" class="tool-field" value="TÀI LIỆU NỘI BỘ" placeholder="VD: BẢN NHÁP / NỘI BỘ" />
            </div>
            <div>
              <label class="mini-label">Màu chữ</label>
              <input type="color" id="psWmColor" class="tool-field" value="#64748b" style="height:38px;padding:3px;" />
            </div>
          </div>
          <div class="tool-row-3">
            <div>
              <label class="mini-label">Cỡ chữ (pt)</label>
              <input type="number" id="psWmSize" class="tool-field" value="40" min="14" max="120" />
            </div>
            <div>
              <label class="mini-label">Góc xoay (độ)</label>
              <input type="number" id="psWmAngle" class="tool-field" value="35" min="-90" max="90" />
            </div>
            <div>
              <label class="mini-label">Độ mờ (0.05 – 1.0)</label>
              <input type="number" id="psWmOpacity" class="tool-field" value="0.22" step="0.05" min="0.05" max="1" />
            </div>
          </div>
          <button type="button" id="psWmBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">💧 Đóng dấu Watermark & Tải PDF</button>
        `;
        document.getElementById("psWmBtn").onclick = runWatermarkPdf;
        break;

      case "page_numbers":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Mẫu chữ (hỗ trợ {n}, {total}, {date}, {filename})</label>
              <input type="text" id="psHfTemplate" class="tool-field" value="Trang {n} / {total}" />
            </div>
            <div>
              <label class="mini-label">Vị trí đặt</label>
              <select id="psHfPos" class="tool-select">
                <option value="bottom-center" selected>Dưới - Giữa</option>
                <option value="bottom-right">Dưới - Phải</option>
                <option value="bottom-left">Dưới - Trái</option>
                <option value="top-center">Trên - Giữa</option>
                <option value="top-right">Trên - Phải</option>
                <option value="top-left">Trên - Trái</option>
              </select>
            </div>
          </div>
          <div class="tool-row-3">
            <div>
              <label class="mini-label">Số bắt đầu</label>
              <input type="number" id="psHfStart" class="tool-field" value="1" min="0" />
            </div>
            <div>
              <label class="mini-label">Cỡ chữ (pt)</label>
              <input type="number" id="psHfSize" class="tool-field" value="10" min="7" max="28" />
            </div>
            <div>
              <label class="mini-label">Header bổ sung (trên-trái, tùy chọn)</label>
              <input type="text" id="psHfHeaderExtra" class="tool-field" placeholder="VD: {filename} • {date}" />
            </div>
          </div>
          <button type="button" id="psHfBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">🔖 Áp dụng & Tải PDF</button>
        `;
        document.getElementById("psHfBtn").onclick = runHeaderFooterPdf;
        break;

      case "bates":
        bodyEl.innerHTML = `
          <div class="tool-row-3">
            <div>
              <label class="mini-label">Tiền tố (Prefix)</label>
              <input type="text" id="psBatesPrefix" class="tool-field" value="HS-" />
            </div>
            <div>
              <label class="mini-label">Số bắt đầu</label>
              <input type="number" id="psBatesStart" class="tool-field" value="1" min="0" />
            </div>
            <div>
              <label class="mini-label">Số chữ số đệm</label>
              <input type="number" id="psBatesDigits" class="tool-field" value="6" min="2" max="10" />
            </div>
          </div>
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Hậu tố (Suffix, tùy chọn)</label>
              <input type="text" id="psBatesSuffix" class="tool-field" placeholder="VD: -CONF" />
            </div>
            <div>
              <label class="mini-label">Vị trí góc</label>
              <select id="psBatesPos" class="tool-select">
                <option value="bottom-right" selected>Dưới - Phải</option>
                <option value="bottom-left">Dưới - Trái</option>
                <option value="top-right">Trên - Phải</option>
                <option value="top-left">Trên - Trái</option>
              </select>
            </div>
          </div>
          <button type="button" id="psBatesBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">🏛️ Đánh số Bates (áp dụng liên tục qua tất cả file đã nạp)</button>
        `;
        document.getElementById("psBatesBtn").onclick = runBatesPdf;
        break;

      case "flatten":
        bodyEl.innerHTML = `
          <p class="tool-desc">Chuyển toàn bộ các ô nhập liệu biểu mẫu (AcroForm) trong file PDF đầu tiên thành nội dung cố định không thể chỉnh sửa.</p>
          <button type="button" id="psFlattenBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">📌 Làm phẳng Form & Tải PDF</button>
        `;
        document.getElementById("psFlattenBtn").onclick = runFlattenPdf;
        break;

      case "compress":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Mức độ nén</label>
              <select id="psCompressLevel" class="tool-select">
                <option value="lossless">Không mất nét (Tối ưu Object Streams & xóa rác)</option>
                <option value="light">Nhẹ — 180 DPI (Chất lượng in tốt, ảnh JPEG 84%)</option>
                <option value="balanced" selected>Cân bằng — 140 DPI (Khuyên dùng, giảm mạnh)</option>
                <option value="strong">Mạnh — 96 DPI (Siêu nhẹ để gửi email/Zalo)</option>
              </select>
            </div>
            <div style="display:flex;align-items:flex-end;">
              <label class="drive-copy-check-label">
                <input type="checkbox" id="psCompressStripMeta" checked />
                <span>Xóa kèm Metadata ẩn để tiết kiệm thêm</span>
              </label>
            </div>
          </div>
          <button type="button" id="psCompressBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">🗜️ Nén PDF ngay</button>
          <div id="psCompressReport" class="ai-hint" style="margin:0;"></div>
        `;
        document.getElementById("psCompressBtn").onclick = runCompressPdf;
        break;

      case "resize":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Khổ giấy chuẩn</label>
              <select id="psResizePaper" class="tool-select">
                <option value="A4" selected>A4 (210 × 297 mm)</option>
                <option value="Letter">US Letter (215.9 × 279.4 mm)</option>
                <option value="A3">A3 (297 × 420 mm)</option>
                <option value="A5">A5 (148 × 210 mm)</option>
                <option value="Legal">Legal (215.9 × 355.6 mm)</option>
              </select>
            </div>
            <div>
              <label class="mini-label">Hướng trang</label>
              <select id="psResizeOrient" class="tool-select">
                <option value="auto" selected>Tự giữ hướng Dọc/Ngang từng trang gốc</option>
                <option value="portrait">Ép tất cả thành Dọc (Portrait)</option>
                <option value="landscape">Ép tất cả thành Ngang (Landscape)</option>
              </select>
            </div>
          </div>
          <button type="button" id="psResizeBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">📐 Đổi khổ giấy & Tải PDF</button>
        `;
        document.getElementById("psResizeBtn").onclick = runResizePdf;
        break;

      case "crop_margin":
        bodyEl.innerHTML = `
          <div>
            <label class="mini-label">Thao tác</label>
            <select id="psCmMode" class="tool-select">
              <option value="crop" selected>✂️ Cắt gọn lề trắng thừa (CropBox)</option>
              <option value="margin">➕ Mở rộng thêm lề trắng (đóng gáy / ghi chú)</option>
            </select>
          </div>
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Trên (pt)</label>
              <input type="number" id="psCmTop" class="tool-field" value="24" min="0" max="250" />
            </div>
            <div>
              <label class="mini-label">Dưới (pt)</label>
              <input type="number" id="psCmBottom" class="tool-field" value="24" min="0" max="250" />
            </div>
            <div>
              <label class="mini-label">Trái (pt — VD: 50pt cho gáy sách)</label>
              <input type="number" id="psCmLeft" class="tool-field" value="24" min="0" max="250" />
            </div>
            <div>
              <label class="mini-label">Phải (pt)</label>
              <input type="number" id="psCmRight" class="tool-field" value="24" min="0" max="250" />
            </div>
          </div>
          <button type="button" id="psCmBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">Áp dụng & Tải PDF</button>
        `;
        document.getElementById("psCmBtn").onclick = runCropOrMarginPdf;
        break;

      case "nup":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Số trang trên 1 tờ A4</label>
              <select id="psNupCount" class="tool-select">
                <option value="2" selected>2 trang / tờ (A4 Ngang — đọc tài liệu cực tiện)</option>
                <option value="4">4 trang / tờ (Lưới 2×2 trên A4 Dọc)</option>
              </select>
            </div>
            <div>
              <label class="mini-label">Khoảng cách lề (pt)</label>
              <input type="number" id="psNupGap" class="tool-field" value="14" min="0" max="60" />
            </div>
          </div>
          <button type="button" id="psNupBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">🗞️ Tạo PDF N-Up & Tải về</button>
        `;
        document.getElementById("psNupBtn").onclick = runNupPdf;
        break;

      case "grayscale":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Độ phân giải xuất</label>
              <select id="psGrayScale" class="tool-select">
                <option value="1.5">Tiêu chuẩn văn phòng (1.5x)</option>
                <option value="2.0" selected>Sắc nét in ấn (2.0x)</option>
              </select>
            </div>
          </div>
          <button type="button" id="psGrayBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">🖨️ Chuyển Đen Trắng & Tải PDF</button>
        `;
        document.getElementById("psGrayBtn").onclick = runGrayscalePdf;
        break;

      case "pdf_to_images":
        bodyEl.innerHTML = `
          <div class="tool-row-3">
            <div>
              <label class="mini-label">Định dạng ảnh</label>
              <select id="psImgOutFmt" class="tool-select">
                <option value="png" selected>PNG (Sắc nét không nén)</option>
                <option value="jpeg">JPG (Nhẹ, phổ biến)</option>
                <option value="webp">WebP (Siêu nhẹ)</option>
              </select>
            </div>
            <div>
              <label class="mini-label">Độ nét</label>
              <select id="psImgOutScale" class="tool-select">
                <option value="1.2">1.2x (Màn hình nhanh)</option>
                <option value="2.0" selected>2.0x (Chuẩn sắc nét)</option>
                <option value="3.0">3.0x (In ấn ~300 DPI)</option>
              </select>
            </div>
            <div>
              <label class="mini-label">Dải trang (trống = tất cả)</label>
              <input type="text" id="psImgOutRange" class="tool-field" placeholder="VD: 1-5 hoặc trống" />
            </div>
          </div>
          <button type="button" id="psPdfToImgZipBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">📦 Xuất tất cả ảnh thành file .ZIP</button>
        `;
        document.getElementById("psPdfToImgZipBtn").onclick = runPdfToImagesZip;
        break;

      case "images_to_pdf":
        renderImagesToPdfStage(bodyEl);
        break;

      case "pdf_to_text":
        bodyEl.innerHTML = `
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="psExtractTextBtn" class="btn btn-primary btn-sm">📝 Trích xuất văn bản & Đếm từ</button>
            <button type="button" id="psCopyTextBtn" class="btn btn-outline btn-sm hidden">Sao chép</button>
            <button type="button" id="psDownloadTxtBtn" class="btn btn-outline btn-sm hidden">Tải .TXT</button>
            <button type="button" id="psDownloadMdBtn" class="btn btn-outline btn-sm hidden">Tải .MD</button>
          </div>
          <div id="psTextStats" class="pdf-inspect-grid hidden"></div>
          <textarea id="psTextOutput" class="tool-textarea" style="min-height:220px;" placeholder="Nội dung chữ trích xuất từ PDF sẽ hiển thị tại đây..."></textarea>
        `;
        document.getElementById("psExtractTextBtn").onclick = runPdfToText;
        break;

      case "text_to_pdf":
        bodyEl.innerHTML = `
          <div class="tool-row-2">
            <div>
              <label class="mini-label">Tiêu đề tài liệu (tùy chọn)</label>
              <input type="text" id="psT2pTitle" class="tool-field" placeholder="VD: Báo cáo tuần — Đinh Hữu Phúc" />
            </div>
            <div>
              <label class="mini-label">Cỡ chữ (pt)</label>
              <input type="number" id="psT2pFontSize" class="tool-field" value="13" min="9" max="24" />
            </div>
          </div>
          <textarea id="psT2pInput" class="tool-textarea" style="min-height:200px;" placeholder="# Tiêu đề lớn&#10;## Mục 1&#10;Gõ nội dung tiếng Việt có dấu hoặc Markdown vào đây...&#10;- Gạch đầu dòng 1&#10;- Gạch đầu dòng 2"></textarea>
          <button type="button" id="psT2pBtn" class="btn btn-primary btn-sm" style="align-self:flex-start;">📄 Tạo & Tải PDF khổ A4</button>
        `;
        document.getElementById("psT2pBtn").onclick = runTextToPdf;
        break;

      case "metadata":
        renderMetadataStage(bodyEl);
        break;

      case "inspector":
        renderInspectorStage(bodyEl);
        break;

      case "compare":
        renderCompareStage(bodyEl);
        break;
    }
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

  /* =========================================================
     INIT & EVENT WIRING
     ========================================================= */
  function bindDropzoneAndRail() {
    const dropzone = document.getElementById("pdfDropzonePro");
    const fileInp = document.getElementById("pdfFilesInput");
    const clearBtn = document.getElementById("pdfClearFilesBtn");
    const chipsWrap = document.getElementById("pdfFileChips");
    const searchInp = document.getElementById("pdfToolSearchInput");
    const catsWrap = document.getElementById("pdfRailCats");
    const listWrap = document.getElementById("pdfRailList");

    if (fileInp) {
      fileInp.onchange = (e) => {
        addIncomingFiles(e.target.files);
        e.target.value = "";
      };
    }

    if (dropzone) {
      dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("is-dragover");
      });
      dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
      dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("is-dragover");
        addIncomingFiles(e.dataTransfer?.files);
      });
    }

    if (clearBtn) {
      clearBtn.onclick = () => {
        pdfFiles = [];
        if (fileInp) fileInp.value = "";
        resetVisualCaches();
        renderFileChips();
        setStatus("");
        renderActiveTool();
      };
    }

    if (chipsWrap) {
      chipsWrap.onclick = (e) => {
        const mv = e.target.closest("[data-pdf-move]");
        if (mv) {
          const prevFirst = pdfFiles[0];
          const [i, d] = mv.dataset.pdfMove.split(",").map(Number);
          const t = i + d;
          if (t >= 0 && t < pdfFiles.length) {
            [pdfFiles[i], pdfFiles[t]] = [pdfFiles[t], pdfFiles[i]];
            if (pdfFiles[0] !== prevFirst) resetVisualCaches();
            renderFileChips();
            renderActiveTool();
          }
          return;
        }
        const rem = e.target.closest("[data-pdf-remove]");
        if (rem) {
          const prevFirst = pdfFiles[0];
          pdfFiles.splice(Number(rem.dataset.pdfRemove), 1);
          if (pdfFiles[0] !== prevFirst) resetVisualCaches();
          renderFileChips();
          renderActiveTool();
        }
      };
    }

    if (searchInp) {
      searchInp.oninput = (e) => {
        searchQuery = e.target.value || "";
        renderRail();
      };
    }

    if (catsWrap) {
      catsWrap.onclick = (e) => {
        const btn = e.target.closest("[data-pdf-cat]");
        if (!btn) return;
        activeCat = btn.dataset.pdfCat;
        searchQuery = "";
        if (searchInp) searchInp.value = "";
        renderRail();
      };
    }

    if (listWrap) {
      listWrap.onclick = (e) => {
        const favBtn = e.target.closest("[data-pdf-fav]");
        if (favBtn) {
          e.stopPropagation();
          const id = favBtn.dataset.pdfFav;
          if (favorites.has(id)) favorites.delete(id);
          else favorites.add(id);
          saveFavorites();
          renderRail();
          return;
        }
        const item = e.target.closest("[data-pdf-tool]");
        if (item) selectTool(item.dataset.pdfTool);
      };
    }

    if (!globalListenersBound) {
      globalListenersBound = true;
      window.addEventListener("paste", (e) => {
        const pdfPanel = document.getElementById("toolGroupPdf");
        if (!pdfPanel || pdfPanel.classList.contains("hidden")) return;
        const files = e.clipboardData?.files;
        if (files && files.length) {
          addIncomingFiles(files);
        }
      });
    }
  }

  function init(sharedDeps) {
    deps = sharedDeps;
    loadFavorites();
    bindDropzoneAndRail();
    renderFileChips();
    renderRail();
    renderActiveTool();
  }

  return {
    init,
    applyExternalFilter,
    selectTool,
    PDF_TOOLS,
    parsePageRanges,
    detectPaperName
  };
})();
