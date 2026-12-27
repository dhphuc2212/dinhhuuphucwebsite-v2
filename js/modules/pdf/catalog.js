window.DhpPdfCatalog = (function () {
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

  function formatSize(bytes = 0) {
    const b = Number(bytes) || 0;
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / 1024).toFixed(1)} KB`;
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


  return {
    PAPER_SIZES,
    PDF_TOOLS,
    formatSize,
    parsePageRanges,
    isAsciiSafe,
    encodeWinAnsiSafe,
    renderTextToPngBytes,
    dataUrlToUint8,
    embedImageFileAsPdfImage,
    detectPaperName
  };
})();
