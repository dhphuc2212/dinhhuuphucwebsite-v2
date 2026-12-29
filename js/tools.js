window.DhpToolsManager = (function () {
  const Shared = window.DhpToolsShared;
  const Converters = window.DhpToolsConverters;
  const AuthQr = window.DhpToolsAuthQr;
  const MediaZip = window.DhpToolsMediaZip;
  const DriveCopier = window.DhpToolsDriveCopier;
  const DispatchSlip = window.DhpToolsDispatchSlip;

  let currentCat = "pdf";
  let authListenerBound = false;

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
      drive: "toolGroupDrive",
      dispatch: "toolGroupDispatch"
    };
    Object.entries(mapIds).forEach(([k, id]) => {
      document.getElementById(id)?.classList.toggle("hidden", k !== currentCat);
    });
    if (currentCat === "auth") {
      AuthQr?.startTotpTicker?.();
      AuthQr?.updateTotpDriveBadge?.();
    } else if (currentCat === "drive") {
      DriveCopier?.updateDriveCopyAuthBadge?.();
    } else if (currentCat === "dispatch") {
      DispatchSlip?.onActivate?.();
    }
  }

  function applyQuickToolFilter(keyword) {
    const q = String(keyword || "").trim().toLowerCase();
    const cards = document.querySelectorAll(".tool-card");
    if (!q) {
      cards.forEach((c) => c.classList.remove("hidden"));
      window.DhpPdfSuite?.applyExternalFilter?.("");
      switchCategory(currentCat);
      return;
    }
    const pdfMatched = Boolean(window.DhpPdfSuite?.applyExternalFilter?.(q));
    document.querySelectorAll(".tool-cat-panel").forEach((p) => {
      if (p.id === "toolGroupPdf") {
        p.classList.toggle("hidden", !pdfMatched);
      } else {
        p.classList.remove("hidden");
      }
    });
    cards.forEach((card) => {
      const hay = `${card.textContent || ""} ${card.dataset.toolKeywords || ""}`.toLowerCase();
      card.classList.toggle("hidden", !hay.includes(q));
    });
  }

  function bindEvents() {
    document.querySelectorAll(".tool-cat-btn").forEach((btn) => {
      btn.onclick = () => switchCategory(btn.dataset.toolCat);
    });

    const filterInput = document.getElementById("toolsQuickFilterInput");
    if (filterInput) {
      filterInput.oninput = (e) => applyQuickToolFilter(e.target.value);
    }

    Converters?.bindEvents?.();
    AuthQr?.bindEvents?.();
    MediaZip?.bindEvents?.();
    DriveCopier?.bindEvents?.();
    DispatchSlip?.bindEvents?.();

    if (!authListenerBound) {
      authListenerBound = true;
      window.addEventListener("dhp:auth-updated", () => {
        DriveCopier?.updateDriveCopyAuthBadge?.();
        AuthQr?.updateTotpDriveBadge?.();
        DispatchSlip?.fetchHistory?.({ silent: true });
      });
    }
  }

  async function initTab() {
    AuthQr?.loadLocalTotp?.();
    bindEvents();

    const queryCat = new URLSearchParams(window.location.search).get("tool_cat") || "";
    let pendingCat = "";
    try {
      pendingCat = sessionStorage.getItem("dhp_pending_tool_cat") || "";
      if (pendingCat) sessionStorage.removeItem("dhp_pending_tool_cat");
    } catch {}
    const validCats = ["pdf", "unit", "docs", "auth", "media", "drive", "dispatch"];
    const targetCat = [queryCat, pendingCat, currentCat].find((c) => validCats.includes(c)) || "pdf";

    switchCategory(targetCat);
    window.DhpPdfSuite?.init?.({
      ensurePdfLib: Shared.ensurePdfLib,
      ensurePdfJs: Shared.ensurePdfJs,
      ensureJsZipLib: Shared.ensureJsZipLib,
      downloadBlob: Shared.downloadBlob,
      downloadBytes: Shared.downloadBytes,
      notify: Shared.notify,
      esc: Shared.esc
    });
    Converters?.init?.();
    AuthQr?.updateTotpDriveBadge?.();
    DriveCopier?.updateDriveCopyAuthBadge?.();
    DriveCopier?.syncDriveCopyUi?.();
    if (targetCat === "auth") {
      await AuthQr?.renderTotpVault?.();
    } else if (targetCat === "dispatch") {
      await DispatchSlip?.onActivate?.();
    }
  }

  return { initTab };
})();
