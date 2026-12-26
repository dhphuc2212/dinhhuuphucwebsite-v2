window.DhpUtils = (function () {
  function escapeHtml(str = "") {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatIsoToDmy(isoStr = "") {
    const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : isoStr;
  }

  function getTodayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function getTimezone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh";
  }

  function showToast(message, { skipTranslate = false } = {}) {
    const toastEl = document.getElementById("toastNotice");
    if (!toastEl) return;
    const raw = String(message ?? "");
    const seq = (window._toastSeq || 0) + 1;
    window._toastSeq = seq;

    const renderToast = (text) => {
      if (window._toastSeq !== seq) return;
      toastEl.textContent = text;
      toastEl.classList.add("show");
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => {
        toastEl.classList.remove("show");
      }, 3000);
    };

    renderToast(raw);
    if (!skipTranslate && window.DhpI18n?.getLang?.() === "en" && typeof window.DhpI18n.translateText === "function") {
      window.DhpI18n.translateText(raw)
        .then((translated) => {
          if (translated && translated !== raw) renderToast(translated);
        })
        .catch(() => {});
    }
  }

  return { escapeHtml, formatIsoToDmy, getTodayIso, getTimezone, showToast };
})();

window.showToast = window.DhpUtils.showToast;
