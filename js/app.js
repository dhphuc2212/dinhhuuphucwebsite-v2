(function () {
  const Theme = window.DhpTheme;
  const Nav = window.DhpNav;

  const mountEl = document.getElementById("sectionMount");
  const validTabs = ["about", "work", "quickdrop", "brain", "tools", "minigame"];
  const tabAliases = { games: "minigame" };
  const tabCache = {};
  let currentTab = "about";
  const initializedSubGames = new Set();

  const normalizeTab = (raw = "") => {
    const clean = String(raw || "").trim().toLowerCase();
    const mapped = tabAliases[clean] || clean;
    return validTabs.includes(mapped) ? mapped : "";
  };

  const showToast = (msg) => window.showToast?.(msg);

  function startTypewriter() {
    const el = document.getElementById("typewriterText");
    if (!el) return;
    const isEn = window.DhpI18n?.getLang?.() === "en";
    const phrases = isEn
      ? ["Commerce & Distribution", "Operations Optimization", "AI Assistant & Schedule"]
      : ["Thương mại & Phân phối", "Tối ưu vận hành", "Trợ lý AI & Lịch trình"];
    let pIdx = 0;
    let cIdx = 0;
    let deleting = false;
    clearTimeout(startTypewriter._timer);

    function tick() {
      const current = phrases[pIdx];
      if (!deleting) {
        cIdx++;
        el.textContent = current.slice(0, cIdx);
        if (cIdx === current.length) {
          deleting = true;
          startTypewriter._timer = setTimeout(tick, 1700);
          return;
        }
        startTypewriter._timer = setTimeout(tick, 75);
      } else {
        cIdx--;
        el.textContent = current.slice(0, cIdx);
        if (cIdx === 0) {
          deleting = false;
          pIdx = (pIdx + 1) % phrases.length;
          startTypewriter._timer = setTimeout(tick, 350);
          return;
        }
        startTypewriter._timer = setTimeout(tick, 40);
      }
    }
    tick();
  }

  window.addEventListener("dhp:langchange", () => {
    if (document.getElementById("typewriterText")) {
      startTypewriter();
    }
  });

  function initSubGame(gameKey, force = false) {
    if (!gameKey) return;
    if (!force && initializedSubGames.has(gameKey)) return;

    const initMap = {
      caro: () => window.initCaroGame?.(),
      chess: () => window.initChessGame?.(),
      snake: () => window.initSnakeGame?.(),
      sudoku: () => window.initSudokuGame?.()
    };

    if (typeof initMap[gameKey] === "function") {
      initMap[gameKey]();
      initializedSubGames.add(gameKey);
    }
  }

  function switchMiniGameTab(gameKey, forceInit = false) {
    const panels = document.querySelectorAll(".game-panel");
    if (!panels.length) return;

    document.querySelectorAll(".game-tab-btn").forEach((btn) => {
      const active = btn.dataset.game === gameKey;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    const targetId = `gamePanel${gameKey.charAt(0).toUpperCase()}${gameKey.slice(1)}`;
    panels.forEach((panel) => {
      const isTarget = panel.id === targetId;
      panel.classList.toggle("hidden", !isTarget);
      panel.classList.toggle("active", isTarget);
    });

    initSubGame(gameKey, forceInit);
  }

  function setActiveNav(tabName) {
    if (Nav?.syncActiveNavState) {
      Nav.syncActiveNavState(tabName);
      return;
    }
    document.querySelectorAll(".nav-btn[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
  }

  async function loadTab(tabName, pushHash = true) {
    const targetTab = normalizeTab(tabName) || "about";
    if (currentTab === "quickdrop" && targetTab !== "quickdrop") {
      window.DhpQuickDropManager?.unmountTab?.();
    }
    currentTab = targetTab;
    setActiveNav(targetTab);
    Nav?.closeUtilitiesDropdown?.(true);
    Nav?.setMobileMenuState?.(false);

    if (pushHash && location.hash !== `#${targetTab}`) {
      history.replaceState(null, "", `#${targetTab}`);
    }

    if (!mountEl) return;

    if (!tabCache[targetTab]) {
      mountEl.innerHTML = `<div class="skeleton-loader">Đang tải nội dung...</div>`;
      try {
        const res = await fetch(`/sections/${targetTab}.html`, { cache: "no-store" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        tabCache[targetTab] = await res.text();
      } catch {
        mountEl.innerHTML = `<div class="card section-error-card"><p>Không tải được nội dung mục này.</p></div>`;
        return;
      }
    }

    mountEl.innerHTML = tabCache[targetTab];
    window.scrollTo({ top: 0, behavior: "instant" });

    if (targetTab === "about") {
      startTypewriter();
      window.GoogleCalendarManager?.bindSectionEvents?.();
      window.DhpTrackerManager?.bindSectionEvents?.();
    } else if (targetTab === "work") {
      window.initWorkSection?.();
    } else if (targetTab === "minigame") {
      initializedSubGames.clear();
      const activeBtn = document.querySelector(".game-tab-btn.active");
      switchMiniGameTab(activeBtn?.dataset.game || "caro", true);
    } else if (targetTab === "brain") {
      window.SecondBrainManager?.initTab?.();
    } else if (targetTab === "tools") {
      window.DhpToolsManager?.initTab?.();
    } else if (targetTab === "quickdrop") {
      window.DhpQuickDropManager?.initTab?.();
    }

    window.DhpI18n?.applyToDom?.(mountEl);
  }

  document.addEventListener("click", (e) => {
    const langTrigger = e.target.closest("#dhpLangTrigger");
    if (langTrigger) {
      e.preventDefault();
      e.stopPropagation();
      Theme?.closeThemeMenu?.();
      Nav?.closeUtilitiesDropdown?.();
      const menu = document.getElementById("dhpLangMenu");
      if (menu) {
        const willOpen = menu.classList.contains("hidden");
        menu.classList.toggle("hidden", !willOpen);
        langTrigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
      }
      return;
    }

    const langOpt = e.target.closest("[data-lang-value]");
    if (langOpt) {
      e.preventDefault();
      const chosenLang = langOpt.dataset.langValue === "en" ? "en" : "vi";
      window.DhpI18n?.setLanguage?.(chosenLang, true);
      Nav?.syncLangControls?.(chosenLang);
      Nav?.closeLangMenu?.();
      Nav?.setMobileMenuState?.(false);
      return;
    }

    if (!e.target.closest("#dhpLangMenuWrap")) {
      Nav?.closeLangMenu?.();
    }

    if (!e.target.closest("#navUtilitiesDropdown")) {
      Nav?.closeUtilitiesDropdown?.();
    }

    const gameTabBtn = e.target.closest(".game-tab-btn[data-game]");
    if (gameTabBtn) {
      e.preventDefault();
      switchMiniGameTab(gameTabBtn.dataset.game, false);
      return;
    }

    const themeTrigger = e.target.closest("#dhpThemeTrigger");
    if (themeTrigger) {
      e.preventDefault();
      e.stopPropagation();
      Nav?.closeLangMenu?.();
      Nav?.closeUtilitiesDropdown?.();
      const menu = document.getElementById("dhpThemeMenu");
      if (menu) {
        const willOpen = menu.classList.contains("hidden");
        menu.classList.toggle("hidden", !willOpen);
        themeTrigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
      }
      return;
    }

    const themeOpt = e.target.closest("[data-theme-value]");
    if (themeOpt) {
      e.preventDefault();
      Theme?.applyTheme?.(themeOpt.dataset.themeValue, true, "manual");
      return;
    }

    if (!e.target.closest("#dhpThemeMenuWrap")) {
      Theme?.closeThemeMenu?.();
    }

    const tabTrigger = e.target.closest("[data-tab]");
    if (tabTrigger) {
      e.preventDefault();
      loadTab(tabTrigger.dataset.tab, true);
      return;
    }

    if (e.target.closest("#copyEmailBtn")) {
      navigator.clipboard?.writeText("dhphuc2212@dinhhuuphuc.com").catch(() => {});
      showToast("Đã sao chép email: dhphuc2212@dinhhuuphuc.com");
      return;
    }

    const trollModal = document.getElementById("trollModal");
    if (e.target.closest("#trollBtn, #footerTrollBtn")) {
      e.preventDefault();
      Nav?.setMobileMenuState?.(false);
      trollModal?.classList.remove("hidden");
      return;
    }
    if (e.target.closest("#closeTrollBtn") || e.target === trollModal) {
      trollModal?.classList.add("hidden");
    }
  });

  window.addEventListener("hashchange", () => {
    const hashTab = normalizeTab(location.hash.replace("#", ""));
    if (hashTab && hashTab !== currentTab) {
      loadTab(hashTab, false);
    }
  });

  Theme?.init?.();
  Nav?.init?.();

  const capturedFromHash = window.SecondBrainBookmarklet?.stashCaptureFromHash?.();
  const initialHash = normalizeTab(location.hash.replace("#", ""));
  const initialQueryTab = normalizeTab(new URLSearchParams(location.search).get("tab") || "");
  let pendingTab = "";
  try {
    pendingTab = normalizeTab(sessionStorage.getItem("dhp_pending_tab") || "");
    if (pendingTab) sessionStorage.removeItem("dhp_pending_tab");
  } catch {}
  const initialTargetTab = capturedFromHash
    ? "brain"
    : [initialQueryTab, pendingTab, initialHash].find(Boolean) || "about";
  loadTab(initialTargetTab, false);
})();
