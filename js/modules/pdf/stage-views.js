window.createDhpPdfStageViews = function (ctx, actions) {
  const { PDF_TOOLS, esc } = ctx;
  const {
    renderStudioStage,
    runMergePdf,
    runSplitPdf,
    runDeletePages,
    runOddEven,
    runReversePdf,
    runRotatePdf,
    runInterleavePdf,
    renderSignAnnotateStage,
    renderRedactStage,
    runWatermarkPdf,
    runHeaderFooterPdf,
    runBatesPdf,
    runFlattenPdf,
    runCompressPdf,
    runResizePdf,
    runCropOrMarginPdf,
    runNupPdf,
    runGrayscalePdf,
    runPdfToImagesZip,
    renderImagesToPdfStage,
    runPdfToText,
    runTextToPdf,
    renderMetadataStage,
    renderInspectorStage,
    renderCompareStage
  } = actions;

  function renderActiveTool(activeToolId) {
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


  return { renderActiveTool };
};
