window.DhpToolsShared = (function () {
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


  async function ensureExcelJsLib() {
    await loadScriptWithFallbacks(() => Boolean(window.ExcelJS), [
      "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"
    ]);
    return window.ExcelJS;
  }

  async function ensureHtml2CanvasLib() {
    await loadScriptWithFallbacks(() => typeof window.html2canvas === "function", [
      "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"
    ]);
    return window.html2canvas;
  }

  return {
    esc,
    notify,
    downloadBlob,
    downloadBytes,
    loadScriptOnce,
    loadScriptWithFallbacks,
    ensurePdfLib,
    ensurePdfJs,
    ensurePdfJsLib: ensurePdfJs,
    ensureXlsxLib,
    ensureExcelJsLib,
    ensureHtml2CanvasLib,
    ensureJsZipLib,
    ensureQrLib
  };
})();
