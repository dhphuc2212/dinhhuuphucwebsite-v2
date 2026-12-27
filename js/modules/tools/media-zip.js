window.DhpToolsMediaZip = (function () {
  const S = window.DhpToolsShared;
  const { esc, notify, downloadBlob, ensureJsZipLib } = S;

  let videoObjectUrl = "";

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


  function bindEvents() {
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

  }

  return {
    bindEvents
  };
})();
