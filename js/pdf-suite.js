window.DhpPdfSuite = (function () {
  const FAV_STORAGE_KEY = "dhp_pdf_fav_tools_v1";
  const Catalog = window.DhpPdfCatalog;
  const {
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
  } = Catalog;

  let deps = {};
  const pdfFiles = [];
  let activeCat = "popular";
  let activeToolId = "studio";
  let searchQuery = "";
  let favorites = new Set(["studio", "merge", "compress", "sign_annotate", "pdf_to_images"]);
  let globalListenersBound = false;

  let organizeMod = null;
  let editMod = null;
  let printConvertMod = null;
  let inspectMod = null;
  let stageViews = null;

  const esc = (s) =>
    deps?.esc
      ? deps.esc(s)
      : String(s || "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const notify = (msg) => deps?.notify?.(msg);

  function setStatus(msg) {
    const el = document.getElementById("pdfGlobalStatus");
    if (el) el.textContent = msg || "";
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

  function requirePdfCount(minCount = 1) {
    if (pdfFiles.length < minCount) {
      notify(minCount === 1 ? "Hãy chọn ít nhất 1 file PDF ở khung phía trên trước." : `Công cụ này cần ít nhất ${minCount} file PDF trong danh sách.`);
      return false;
    }
    return true;
  }

  function resetVisualCaches() {
    organizeMod?.reset?.();
    editMod?.reset?.();
    inspectMod?.reset?.();
  }

  function renderActiveTool() {
    stageViews?.renderActiveTool?.(activeToolId);
  }

  function addIncomingFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    const pdfs = incoming.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""));
    const imgs = incoming.filter((f) => /^image\/(png|jpeg|webp)$/i.test(f.type || "") || /\.(png|jpe?g|webp)$/i.test(f.name || ""));

    if (pdfs.length) {
      const prevFirst = pdfFiles[0];
      pdfFiles.push(...pdfs);
      if (pdfFiles[0] !== prevFirst) resetVisualCaches();
      renderFileChips();
      setStatus(`Đã nạp ${pdfFiles.length} file PDF (${formatSize(pdfFiles.reduce((s, f) => s + f.size, 0))}).`);
      if (["studio", "sign_annotate", "redact", "metadata", "inspector", "compare"].includes(activeToolId)) {
        renderActiveTool();
      }
    }
    if (imgs.length) {
      printConvertMod?.addImages?.(imgs);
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
        pdfFiles.length = 0;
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
    deps = sharedDeps || {};
    const ctx = {
      deps,
      pdfFiles,
      PDF_TOOLS,
      PAPER_SIZES,
      esc,
      notify,
      setStatus,
      formatSize,
      requirePdfCount,
      parsePageRanges,
      isAsciiSafe,
      encodeWinAnsiSafe,
      renderTextToPngBytes,
      dataUrlToUint8,
      embedImageFileAsPdfImage,
      detectPaperName
    };

    organizeMod = window.createDhpPdfOrganize(ctx);
    editMod = window.createDhpPdfEdit(ctx);
    printConvertMod = window.createDhpPdfPrintConvert(ctx);
    inspectMod = window.createDhpPdfInspect(ctx);
    stageViews = window.createDhpPdfStageViews(ctx, {
      ...organizeMod,
      ...editMod,
      ...printConvertMod,
      ...inspectMod
    });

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
