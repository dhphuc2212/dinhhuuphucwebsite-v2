(function () {
  const THEME_STORAGE_KEY = "dhp_theme_mode";
  const VALID_THEMES = ["night", "day"];
  const THEME_ICONS = { night: "🌙", day: "☀️" };

  const FLAG_VI_SRC =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20'%3E%3Crect width='30' height='20' fill='%23da251d'/%3E%3Cpolygon points='15,4 16.8,9.6 22.7,9.6 17.9,13 19.7,18.6 15,15.2 10.3,18.6 12.1,13 7.3,9.6 13.2,9.6' fill='%23ff0'/%3E%3C/svg%3E";
  const FLAG_EN_SRC =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 30'%3E%3Crect width='60' height='30' fill='%23012169'/%3E%3Cpath d='M0,0 L60,30 M60,0 L0,30' stroke='%23fff' stroke-width='6'/%3E%3Cpath d='M0,0 L60,30 M60,0 L0,30' stroke='%23c8102e' stroke-width='3'/%3E%3Cpath d='M30,0 V30 M0,15 H60' stroke='%23fff' stroke-width='10'/%3E%3Cpath d='M30,0 V30 M0,15 H60' stroke='%23c8102e' stroke-width='6'/%3E%3C/svg%3E";

  const LANG_META = {
    vi: { flagSrc: FLAG_VI_SRC, code: "VI" },
    en: { flagSrc: FLAG_EN_SRC, code: "EN" }
  };

  function getSavedTheme() {
    try {
      const val = localStorage.getItem(THEME_STORAGE_KEY) || "night";
      return VALID_THEMES.includes(val) ? val : "night";
    } catch {
      return "night";
    }
  }

  function closeThemeMenu() {
    document.getElementById("dhpThemeMenu")?.classList.add("hidden");
    document.getElementById("dhpThemeTrigger")?.setAttribute("aria-expanded", "false");
  }

  function closeLangMenu() {
    document.getElementById("dhpLangMenu")?.classList.add("hidden");
    document.getElementById("dhpLangTrigger")?.setAttribute("aria-expanded", "false");
  }

  function ensureGlobalSkyBackdrop(theme) {
    if (!document.body) return null;
    let sky = document.getElementById("dhpGlobalSkyBackdrop");
    if (!sky) {
      sky = document.createElement("div");
      sky.id = "dhpGlobalSkyBackdrop";
      sky.className = "dhp-global-sky-backdrop";
      sky.setAttribute("aria-hidden", "true");
      sky.innerHTML = `
        <div class="dhp-sky-stars"></div>
        <div class="dhp-sky-moon"></div>
        <div class="dhp-sky-sun"></div>
        <div class="dhp-sky-cloud dhp-cloud-1"></div>
        <div class="dhp-sky-cloud dhp-cloud-2"></div>
      `;
      document.body.insertBefore(sky, document.body.firstChild);
    }
    const isNight = theme !== "day";
    sky.classList.toggle("is-night", isNight);
    sky.classList.toggle("is-day", !isNight);
    return sky;
  }

  function syncThemeControls(theme) {
    const iconEl = document.getElementById("dhpThemeCurrentIcon");
    if (iconEl) iconEl.textContent = THEME_ICONS[theme] || "🌙";

    document.querySelectorAll("[data-theme-value]").forEach((opt) => {
      const active = opt.dataset.themeValue === theme;
      opt.classList.toggle("is-active", active);
      opt.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function syncLangControls(lang) {
    const active = lang === "en" ? "en" : "vi";
    const meta = LANG_META[active] || LANG_META.vi;

    const flagEl = document.getElementById("dhpLangCurrentFlag");
    const codeEl = document.getElementById("dhpLangCurrentCode");
    if (flagEl) {
      flagEl.src = meta.flagSrc;
      flagEl.alt = meta.code;
    }
    if (codeEl) codeEl.textContent = meta.code;

    document.querySelectorAll("[data-lang-value]").forEach((opt) => {
      const isSelected = opt.dataset.langValue === active;
      opt.classList.toggle("is-active", isSelected);
      opt.classList.toggle("active", isSelected);
      opt.setAttribute("aria-selected", isSelected ? "true" : "false");
    });
  }

  function ensureMobileLangRow(nav) {
    if (!nav || nav.querySelector("#mobileDrawerLangRow")) return;
    const row = document.createElement("div");
    row.id = "mobileDrawerLangRow";
    row.className = "mobile-drawer-lang-row";
    row.innerHTML = `
      <span class="mobile-drawer-lang-label">Ngôn ngữ</span>
      <div class="mobile-drawer-lang-btns">
        <button type="button" class="mobile-lang-choice" data-lang-value="vi" aria-label="Tiếng Việt">
          <img class="dhp-lang-flag-img" src="${FLAG_VI_SRC}" alt="VI" />
          <span>VI</span>
        </button>
        <button type="button" class="mobile-lang-choice" data-lang-value="en" aria-label="English">
          <img class="dhp-lang-flag-img" src="${FLAG_EN_SRC}" alt="EN" />
          <span>EN</span>
        </button>
      </div>`;
    nav.appendChild(row);
    syncLangControls(window.DhpI18n?.getLang?.() || "vi");
  }

  function ensureMobileThemeRow(nav) {
    if (!nav || nav.querySelector("#mobileDrawerThemeRow")) return;
    const row = document.createElement("div");
    row.id = "mobileDrawerThemeRow";
    row.className = "mobile-drawer-theme-row";
    row.innerHTML = `
      <span class="mobile-drawer-theme-label">Giao diện</span>
      <div class="mobile-drawer-theme-icons">
        <button type="button" class="dhp-theme-option" data-theme-value="day" aria-label="Day">☀️</button>
        <button type="button" class="dhp-theme-option" data-theme-value="night" aria-label="Night">🌙</button>
      </div>`;
    nav.appendChild(row);
    syncThemeControls(getSavedTheme());
  }

  function applyTheme(mode, showNotice = true) {
    const theme = VALID_THEMES.includes(mode) ? mode : "night";
    const isNight = theme !== "day";
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dhp-theme-is-night", isNight);
    document.documentElement.classList.toggle("dhp-theme-is-day", !isNight);

    const sky = ensureGlobalSkyBackdrop(theme);
    if (sky && showNotice) {
      sky.classList.remove("is-switching");
      void sky.offsetWidth;
      sky.classList.add("is-switching");
      clearTimeout(applyTheme._skyTimer);
      applyTheme._skyTimer = setTimeout(() => {
        sky.classList.remove("is-switching");
      }, 700);
    }

    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
    syncThemeControls(theme);
    closeThemeMenu();
    if (showNotice && typeof window.showToast === "function") {
      window.showToast(`Giao diện: ${THEME_ICONS[theme]} ${theme === "day" ? "Day" : "Night"}`);
    }
  }

  const mountEl = document.getElementById("sectionMount");
  const validTabs = ["about", "work", "minigame", "brain"];
  const tabCache = {};
  let currentTab = "about";
  const initializedSubGames = new Set();

  const scrollProgressEl = document.getElementById("scrollProgress");
  window.addEventListener(
    "scroll",
    () => {
      if (!scrollProgressEl) return;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      scrollProgressEl.style.width = `${h > 0 ? Math.min(100, (window.scrollY / h) * 100) : 0}%`;
    },
    { passive: true }
  );

  function showToast(msg) {
    const el = document.getElementById("toastNotice");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
  }
  window.showToast = showToast;

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  function setMobileMenuState(open) {
    const nav = document.querySelector(".site-header .main-nav");
    const backdrop = document.getElementById("mobileNavBackdrop");
    const toggleBtn = document.getElementById("mobileMenuToggleBtn");
    if (!nav) return;

    if (open && isMobileViewport()) {
      ensureMobileThemeRow(nav);
      ensureMobileLangRow(nav);
      if (window.GoogleCalendarManager?.syncUI) window.GoogleCalendarManager.syncUI();
      syncThemeControls(getSavedTheme());
      syncLangControls(window.DhpI18n?.getLang?.() || "vi");
      window.DhpI18n?.applyToDom?.(nav);
      nav.classList.add("is-mobile-open");
      backdrop?.classList.add("show");
      toggleBtn?.classList.add("is-active");
      toggleBtn?.setAttribute("aria-expanded", "true");
      document.body.classList.add("mobile-menu-locked");
    } else {
      nav.classList.remove("is-mobile-open");
      backdrop?.classList.remove("show");
      toggleBtn?.classList.remove("is-active");
      toggleBtn?.setAttribute("aria-expanded", "false");
      document.body.classList.remove("mobile-menu-locked");
    }
  }

  function initMobileMenu() {
    const headerInner = document.querySelector(".site-header .header-inner");
    const nav = document.querySelector(".site-header .main-nav");
    if (!headerInner || !nav) return;

    let toggleBtn = document.getElementById("mobileMenuToggleBtn");
    if (!toggleBtn) {
      toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.id = "mobileMenuToggleBtn";
      toggleBtn.className = "mobile-menu-toggle-btn";
      toggleBtn.setAttribute("aria-label", "Mở menu điều hướng");
      toggleBtn.setAttribute("aria-expanded", "false");
      toggleBtn.innerHTML = "<span></span><span></span><span></span>";
      headerInner.appendChild(toggleBtn);
    }

    let backdrop = document.getElementById("mobileNavBackdrop");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "mobileNavBackdrop";
      backdrop.className = "mobile-nav-backdrop";
      document.body.appendChild(backdrop);
    }

    ensureMobileThemeRow(nav);
    ensureMobileLangRow(nav);

    toggleBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const willOpen = !nav.classList.contains("is-mobile-open");
      setMobileMenuState(willOpen);
    });

    backdrop.addEventListener("click", () => setMobileMenuState(false));

    window.addEventListener("resize", () => {
      if (!isMobileViewport()) {
        setMobileMenuState(false);
      }
      if (window.GoogleCalendarManager?.syncUI) {
        window.GoogleCalendarManager.syncUI();
      }
      syncThemeControls(getSavedTheme());
      syncLangControls(window.DhpI18n?.getLang?.() || "vi");
    });
  }

  function startTypewriter() {
    const el = document.getElementById("typewriterText");
    if (!el) return;
    const phrases = ["Thương mại & Phân phối", "Tối ưu vận hành", "Trợ lý AI & Lịch trình"];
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

  function initSubGame(gameKey, force = false) {
    if (!gameKey) return;
    if (!force && initializedSubGames.has(gameKey)) return;

    if (gameKey === "caro") {
      if (typeof window.initCaroGame === "function") {
        window.initCaroGame();
        initializedSubGames.add("caro");
      } else if (window.CaroGameManager?.init) {
        window.CaroGameManager.init();
        initializedSubGames.add("caro");
      }
    } else if (gameKey === "chess") {
      if (typeof window.initChessGame === "function") {
        window.initChessGame();
        initializedSubGames.add("chess");
      }
    } else if (gameKey === "snake") {
      if (typeof window.initSnakeGame === "function") {
        window.initSnakeGame();
        initializedSubGames.add("snake");
      }
    } else if (gameKey === "sudoku") {
      if (typeof window.initSudokuGame === "function") {
        window.initSudokuGame();
        initializedSubGames.add("sudoku");
      }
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
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
  }

  async function loadTab(tabName, pushHash = true) {
    const targetTab = validTabs.includes(tabName) ? tabName : "about";
    currentTab = targetTab;
    setActiveNav(targetTab);
    setMobileMenuState(false);

    if (pushHash && location.hash !== `#${targetTab}`) {
      history.replaceState(null, "", `#${targetTab}`);
    }

    if (!mountEl) return;

    if (!tabCache[targetTab]) {
      mountEl.innerHTML = `<div class="skeleton-loader">Đang tải nội dung ${targetTab}...</div>`;
      try {
        const res = await fetch(`/sections/${targetTab}.html`, { cache: "no-store" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        tabCache[targetTab] = await res.text();
      } catch {
        mountEl.innerHTML = `<div class="card"><p>Không tải được nội dung tab <strong>${targetTab}</strong>.</p></div>`;
        return;
      }
    }

    mountEl.innerHTML = tabCache[targetTab];
    window.scrollTo({ top: 0, behavior: "instant" });

    if (targetTab === "about") {
      startTypewriter();
      window.AiChatManager?.bindSectionEvents?.();
      window.GoogleCalendarManager?.bindSectionEvents?.();
    } else if (targetTab === "work") {
      window.initWorkSection?.();
    } else if (targetTab === "minigame") {
      initializedSubGames.clear();
      const activeBtn = document.querySelector(".game-tab-btn.active");
      const defaultGame = activeBtn?.dataset.game || "caro";
      switchMiniGameTab(defaultGame, true);
    } else if (targetTab === "brain") {
      window.SecondBrainManager?.initTab?.();
    }

    window.DhpI18n?.applyToDom?.(mountEl);
  }

  document.addEventListener("click", (e) => {
    const langTrigger = e.target.closest("#dhpLangTrigger");
    if (langTrigger) {
      e.preventDefault();
      e.stopPropagation();
      closeThemeMenu();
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
      window.DhpI18n?.applyToDom?.(document.body);
      syncLangControls(chosenLang);
      closeLangMenu();
      setMobileMenuState(false);
      return;
    }

    if (!e.target.closest("#dhpLangMenuWrap")) {
      closeLangMenu();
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
      closeLangMenu();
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
      applyTheme(themeOpt.dataset.themeValue, true);
      return;
    }

    if (!e.target.closest("#dhpThemeMenuWrap")) {
      closeThemeMenu();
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
      setMobileMenuState(false);
      trollModal?.classList.remove("hidden");
      return;
    }
    if (e.target.closest("#closeTrollBtn") || e.target === trollModal) {
      trollModal?.classList.add("hidden");
    }
  });

  window.addEventListener("hashchange", () => {
    const hashTab = location.hash.replace("#", "").trim();
    if (validTabs.includes(hashTab) && hashTab !== currentTab) {
      loadTab(hashTab, false);
    }
  });

  const initialTheme = getSavedTheme();
  ensureGlobalSkyBackdrop(initialTheme);
  applyTheme(initialTheme, false);
  syncLangControls(window.DhpI18n?.getLang?.() || "vi");
  initMobileMenu();
  const initialHash = location.hash.replace("#", "").trim();
  loadTab(validTabs.includes(initialHash) ? initialHash : "about", false);
})();
```[cite: 10]

---

### 2. `index.html` (Dán đè — bỏ thẻ `theme-scene.js` không tồn tại & làm sạch URL)

```html
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Đinh Hữu Phúc — Profile</title>
  <meta name="description" content="Trang thông tin cá nhân của Đinh Hữu Phúc — Kết nối trực tiếp, trợ lý AI Gemini và tiện ích giải trí." />

  <link rel="icon" type="image/jpeg" sizes="32x32" href="/assets/avatar.jpg" />
  <link rel="icon" type="image/jpeg" sizes="192x192" href="/assets/avatar.jpg" />
  <link rel="apple-touch-icon" href="/assets/avatar.jpg" />

  <script>
    (function () {
      try {
        var saved = localStorage.getItem("dhp_theme_mode") || "night";
        if (saved !== "day" && saved !== "night") saved = "night";
        document.documentElement.setAttribute("data-theme", saved);
      } catch (e) {
        document.documentElement.setAttribute("data-theme", "night");
      }
    })();
  </script>

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet" />

  <script src="https://accounts.google.com/gsi/client" async defer></script>

  <link rel="stylesheet" href="/css/style.css" />
  <link rel="stylesheet" href="/css/chat.css" />
  <link rel="stylesheet" href="/css/second-brain.css" />
  <link rel="stylesheet" href="/css/calendar-timeline.css" />
  <link rel="stylesheet" href="/css/caro.css" />
  <link rel="stylesheet" href="/css/snake.css" />
  <link rel="stylesheet" href="/css/sudoku.css" />
  <link rel="stylesheet" href="/css/notepad.css" />
  <link rel="stylesheet" href="/css/dark-theme.css?v=9" />
</head>
<body>
  <div id="scrollProgress" class="scroll-progress"></div>
  <div class="ambient-bg" aria-hidden="true"></div>

  <header class="site-header">
    <div class="container header-inner">
      <a href="#about" class="brand-logo" data-tab="about">
        <span class="brand-mark">DHP</span>
        <span class="brand-name">Đinh Hữu Phúc<span class="brand-dot">.</span></span>
      </a>

      <nav class="main-nav" aria-label="Menu chính">
        <button type="button" class="nav-btn active" data-tab="about">
          <span class="nav-num">01</span> Cá nhân
        </button>
        <button type="button" class="nav-btn" data-tab="work">
          <span class="nav-num">02</span> Công việc
        </button>
        <button type="button" class="nav-btn" data-tab="minigame">
          <span class="nav-num">03</span> Mini Game
        </button>
        <button type="button" class="nav-btn" data-tab="brain">
          <span class="nav-num">04</span> Second Brain
        </button>
      </nav>

      <div class="header-actions">
        <div id="headerAuthArea" class="header-auth">
          <button type="button" id="googleLoginHeaderBtn" class="btn btn-outline btn-sm hover-arrow">
            <span>Đăng nhập Google</span>
            <span class="arrow">→</span>
          </button>
        </div>

        <a href="https://zalo.me/0983533945" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm hover-arrow">
          <span>Liên hệ Zalo</span>
          <span class="arrow">→</span>
        </a>

        <div class="dhp-theme-menu-wrap" id="dhpThemeMenuWrap">
          <button type="button" id="dhpThemeTrigger" class="dhp-theme-trigger" aria-expanded="false" aria-haspopup="listbox" title="Giao diện">
            <span class="dhp-theme-prefix">Giao diện</span>
            <span id="dhpThemeCurrentIcon" class="dhp-theme-icon" aria-hidden="true">🌙</span>
            <span class="dhp-theme-caret">▾</span>
          </button>
          <div id="dhpThemeMenu" class="dhp-theme-menu hidden" role="listbox" aria-label="Giao diện">
            <button type="button" class="dhp-theme-option" data-theme-value="day" role="option" aria-label="Day">☀️</button>
            <button type="button" class="dhp-theme-option" data-theme-value="night" role="option" aria-label="Night">🌙</button>
          </div>
        </div>

        <div class="dhp-lang-menu-wrap" id="dhpLangMenuWrap">
          <button type="button" id="dhpLangTrigger" class="dhp-lang-trigger" aria-expanded="false" aria-haspopup="listbox" title="Ngôn ngữ / Language">
            <img id="dhpLangCurrentFlag" class="dhp-lang-flag-img" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20'%3E%3Crect width='30' height='20' fill='%23da251d'/%3E%3Cpolygon points='15,4 16.8,9.6 22.7,9.6 17.9,13 19.7,18.6 15,15.2 10.3,18.6 12.1,13 7.3,9.6 13.2,9.6' fill='%23ff0'/%3E%3C/svg%3E" alt="VI" />
            <span id="dhpLangCurrentCode" class="dhp-lang-code">VI</span>
            <span class="dhp-lang-caret">▾</span>
          </button>
          <div id="dhpLangMenu" class="dhp-lang-menu hidden" role="listbox" aria-label="Chọn ngôn ngữ">
            <button type="button" class="dhp-lang-option is-active active" data-lang-value="vi" role="option" aria-selected="true">
              <img class="dhp-lang-flag-img" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20'%3E%3Crect width='30' height='20' fill='%23da251d'/%3E%3Cpolygon points='15,4 16.8,9.6 22.7,9.6 17.9,13 19.7,18.6 15,15.2 10.3,18.6 12.1,13 7.3,9.6 13.2,9.6' fill='%23ff0'/%3E%3C/svg%3E" alt="VI" />
              <span>VI</span>
            </button>
            <button type="button" class="dhp-lang-option" data-lang-value="en" role="option" aria-selected="false">
              <img class="dhp-lang-flag-img" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 30'%3E%3Crect width='60' height='30' fill='%23012169'/%3E%3Cpath d='M0,0 L60,30 M60,0 L0,30' stroke='%23fff' stroke-width='6'/%3E%3Cpath d='M0,0 L60,30 M60,0 L0,30' stroke='%23c8102e' stroke-width='3'/%3E%3Cpath d='M30,0 V30 M0,15 H60' stroke='%23fff' stroke-width='10'/%3E%3Cpath d='M30,0 V30 M0,15 H60' stroke='%23c8102e' stroke-width='6'/%3E%3C/svg%3E" alt="EN" />
              <span>EN</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </header>

  <main class="site-main">
    <div id="sectionMount" class="container section-mount">
      <div class="skeleton-loader">Đang tải không gian cá nhân...</div>
    </div>
  </main>

  <footer class="site-footer">
    <div class="container footer-top">
      <div class="footer-brand-col">
        <div class="footer-logo">
          <span class="brand-mark">DHP</span>
          <span class="brand-name">Đinh Hữu Phúc<span class="brand-dot">.</span></span>
        </div>
        <p class="footer-bio">
          Tích hợp trợ lý AI sắp xếp lịch làm việc theo tài khoản Google.
        </p>
      </div>

      <div class="footer-links-col">
        <h4 class="footer-heading">Điều hướng</h4>
        <ul class="footer-list">
          <li><button type="button" class="footer-nav-link" data-tab="about">01 / Thông tin cá nhân</button></li>
          <li><button type="button" class="footer-nav-link" data-tab="work">02 / Công việc hiện tại</button></li>
          <li><button type="button" class="footer-nav-link" data-tab="minigame">03 / Mini Game giải trí</button></li>
          <li><button type="button" class="footer-nav-link" data-tab="brain">04 / Second Brain (Kho tri thức AI)</button></li>
        </ul>
      </div>

      <div class="footer-links-col">
        <h4 class="footer-heading">Kết nối nhanh</h4>
        <ul class="footer-list">
          <li><a href="https://zalo.me/0983533945" target="_blank" rel="noopener noreferrer">Nhắn tin qua Zalo</a></li>
          <li><a href="mailto:dhphuc2212@dinhhuuphuc.com">dhphuc2212@dinhhuuphuc.com</a></li>
          <li><button type="button" id="footerTrollBtn" class="footer-nav-link text-danger-soft">Góc thư giãn bất ngờ</button></li>
        </ul>
      </div>
    </div>

    <div class="container footer-bottom">
      <p>© 2026 Đinh Hữu Phúc.</p>
      <p class="footer-loc">TP. Hồ Chí Minh</p>
    </div>
  </footer>

  <div id="trollModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="trollTitle">
    <div class="modal-card hover-card">
      <div class="modal-badge">CẢNH BÁO TÒ MÒ</div>
      <h3 id="trollTitle">Bị bắt quả tang rồi nhé!</h3>
      <p id="trollMessage">
        Làm gì có ảnh nóng nào ở đây đâu! Quay lại trò chuyện với AI hoặc chơi thử ván Cờ Caro, Rắn săn mồi nhé.
      </p>
      <div class="modal-actions">
        <button type="button" id="closeTrollBtn" class="btn btn-primary hover-arrow">
          <span>Đã hiểu, quay lại</span>
          <span class="arrow">→</span>
        </button>
      </div>
    </div>
  </div>

  <div id="toastNotice" class="toast-notice" role="status" aria-live="polite"></div>

  <script src="/js/core/utils.js"></script>
  <script src="/js/core/api.js"></script>

  <script src="/js/modules/work/work-data.js"></script>
  <script src="/js/modules/brain/brain-api.js"></script>

  <script src="/js/calendar-helpers.js"></script>
  <script src="/js/calendar-api.js"></script>
  <script src="/js/tasks-api.js"></script>
  <script src="/js/calendar-render.js"></script>
  <script src="/js/calendar-ai-bridge.js"></script>
  <script src="/js/calendar.js"></script>

  <script src="/js/chat-history.js"></script>
  <script src="/js/second-brain.js"></script>
  <script src="/js/chat.js"></script>
  <script src="/js/work.js"></script>
  <script src="/js/caro.js"></script>
  <script src="/js/chess.js"></script>
  <script src="/js/snake.js"></script>
  <script src="/js/sudoku.js"></script>

  <script src="/js/i18n-dict.js"></script>
  <script src="/js/app.js"></script>
  <script src="/js/notepad.js"></script>
</body>
</html>
```[cite: 10]

---

### 3. `js/calendar-helpers.js` (Dán đè — sửa URL thời tiết thuần)

```javascript
window.CalendarHelpers = (function () {
  let weatherCache = null;

  const AVAILABLE_CATEGORIES = [
    { key: "Ưu tiên", cls: "dhp-tag-urgent", badgeCls: "dhp-badge-cat-urgent", order: 1 },
    { key: "Công Việc", cls: "dhp-tag-work", badgeCls: "dhp-badge-cat-work", order: 2 },
    { key: "Gạo Ông Du", cls: "dhp-tag-business", badgeCls: "dhp-badge-cat-business", order: 3 },
    { key: "CFR", cls: "dhp-tag-cfr", badgeCls: "dhp-badge-cat-cfr", order: 4 },
    { key: "Cá nhân", cls: "dhp-tag-personal", badgeCls: "dhp-badge-cat-personal", order: 5 }
  ];

  function escapeHtml(str = "") {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeEventTitle(raw = "") {
    return String(raw || "")
      .replace(/^✅\s*/g, "")
      .replace(/\[Dồn từ[^\]]*\]/gi, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function getTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function shiftDateStr(baseStr, deltaDays) {
    const [y, m, d] = baseStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  function formatDisplayDate(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const today = getTodayStr();
    const yesterday = shiftDateStr(today, -1);
    const tomorrow = shiftDateStr(today, 1);

    const weekdays = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
    const wName = weekdays[dt.getDay()];
    const shortDate = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;

    let prefix = "";
    if (dateStr === today) prefix = "Hôm nay, ";
    else if (dateStr === yesterday) prefix = "Hôm qua, ";
    else if (dateStr === tomorrow) prefix = "Ngày mai, ";

    return `${prefix}${wName} - ${shortDate}`;
  }

  function formatDuration(mins) {
    if (mins <= 0) return "";
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}g ${m}p`;
    if (h > 0) return `${h} giờ`;
    return `${m} phút`;
  }

  function normalizeTime(t, fallback) {
    if (!t || typeof t !== "string") return fallback;
    const m = t.trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return fallback;
    return `${m[1].padStart(2, "0")}:${m[2]}`;
  }

  function getCategoryMeta(label = "Cá nhân") {
    const clean = String(label || "Cá nhân").trim();
    const found = AVAILABLE_CATEGORIES.find((c) => c.key.toLowerCase() === clean.toLowerCase());
    if (found) {
      return {
        key: found.key,
        cls: found.cls,
        badgeCls: found.badgeCls,
        label: found.key,
        order: found.order
      };
    }
    return {
      key: clean,
      cls: "dhp-tag-work",
      badgeCls: "dhp-badge-cat-work",
      label: clean,
      order: 6
    };
  }

  function autoDetectCategory(summary = "", description = "") {
    const text = `${summary} ${description}`.toLowerCase();
    if (/gấp|khẩn|hợp đồng|chốt|deadline|hạn chót|quan trọng|thanh toán|ưu tiên/.test(text)) {
      return "Ưu tiên";
    }
    if (/\bcfr\b|c&f|sắc màu|áo|sơ mi|đại lý/.test(text)) {
      return "CFR";
    }
    if (/gạo|ông du|st25|lứt|nếp|lài|kho|giao hàng|logistics|đơn|nhập|xuất|khách|lotte|aeon|mega|finelife|bách hóa xanh|bhx|pxk|hóa đơn|viettel|ttc|fao/.test(text)) {
      return "Gạo Ông Du";
    }
    if (/họp|call|trao đổi|gặp|báo cáo|làm việc|meeting|công việc|hồ sơ/.test(text)) {
      return "Công Việc";
    }
    return "Cá nhân";
  }

  function classifyEvent(summary = "", description = "", customCategory = "") {
    const chosen = customCategory && customCategory.trim()
      ? customCategory.trim()
      : autoDetectCategory(summary, description);
    return getCategoryMeta(chosen);
  }

  async function fetchWeatherForDate(dateStr) {
    try {
      if (!weatherCache || Date.now() - weatherCache.fetchedAt > 30 * 60 * 1000) {
        const res = await fetch(
          "https://api.open-meteo.com/v1/forecast?latitude=10.8231&longitude=106.6297&hourly=temperature_2m,precipitation_probability,weathercode&timezone=Asia%2FHo_Chi_Minh&forecast_days=7"
        );
        if (res.ok) {
          weatherCache = { fetchedAt: Date.now(), data: await res.json() };
        }
      }
      const hourly = weatherCache?.data?.hourly;
      if (!hourly?.time) return null;

      const dayIndices = [];
      hourly.time.forEach((t, idx) => {
        if (t.startsWith(dateStr)) dayIndices.push(idx);
      });
      if (!dayIndices.length) return null;

      let maxTemp = -99;
      const rainyHours = [];
      dayIndices.forEach((idx) => {
        const temp = hourly.temperature_2m[idx];
        const prob = hourly.precipitation_probability[idx] || 0;
        const code = hourly.weathercode[idx] || 0;
        const hourNum = Number(hourly.time[idx].slice(11, 13));
        if (temp > maxTemp) maxTemp = temp;
        if ((prob >= 50 || code >= 51) && hourNum >= 6 && hourNum <= 21) {
          rainyHours.push(hourNum);
        }
      });

      const summary =
        rainyHours.length > 0
          ? `🌧️ Có khả năng mưa lúc ${String(rainyHours[0]).padStart(2, "0")}:00–${String(
              rainyHours[rainyHours.length - 1] + 1
            ).padStart(2, "0")}:00 • ${Math.round(maxTemp)}°C`
          : `☀️ Thời tiết thuận lợi, ít mưa • ${Math.round(maxTemp)}°C`;

      return { summary, rainyHours, maxTemp };
    } catch {
      return null;
    }
  }

  return {
    AVAILABLE_CATEGORIES,
    escapeHtml,
    normalizeEventTitle,
    getTodayStr,
    shiftDateStr,
    formatDisplayDate,
    formatDuration,
    normalizeTime,
    getCategoryMeta,
    autoDetectCategory,
    classifyEvent,
    fetchWeatherForDate
  };
})();
```[cite: 10]

---

### 4. Đoạn CSS dán nối thêm vào cuối `css/dark-theme.css`

```css
/* =========================================================
   GLOBAL FULL-PAGE NIGHT / DAY SKY & CELESTIAL TRANSITION
   ========================================================= */
.dhp-global-sky-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
  transition: background 0.65s cubic-bezier(0.22, 1, 0.36, 1);
}

.dhp-global-sky-backdrop.is-night {
  background:
    radial-gradient(ellipse at 82% 14%, rgba(56, 189, 248, 0.14), transparent 45%),
    radial-gradient(ellipse at 20% 85%, rgba(16, 185, 129, 0.08), transparent 50%),
    linear-gradient(180deg, #070b14 0%, #0b0f14 55%, #0f172a 100%);
}

.dhp-global-sky-backdrop.is-day {
  background:
    radial-gradient(ellipse at 16% 14%, rgba(250, 204, 21, 0.24), transparent 42%),
    radial-gradient(ellipse at 80% 20%, rgba(56, 189, 248, 0.18), transparent 48%),
    linear-gradient(180deg, #e0f2fe 0%, #f5f7fa 45%, #faf8f5 100%);
}

.dhp-sky-stars {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 0.6s ease;
  background-image:
    radial-gradient(2px 2px at 12% 18%, rgba(255, 255, 255, 0.85), transparent),
    radial-gradient(1.5px 1.5px at 28% 12%, rgba(226, 232, 240, 0.75), transparent),
    radial-gradient(2px 2px at 46% 22%, rgba(255, 255, 255, 0.8), transparent),
    radial-gradient(1.5px 1.5px at 64% 14%, rgba(203, 213, 225, 0.7), transparent),
    radial-gradient(2.2px 2.2px at 76% 28%, rgba(255, 255, 255, 0.9), transparent),
    radial-gradient(1.5px 1.5px at 90% 19%, rgba(226, 232, 240, 0.75), transparent),
    radial-gradient(1.5px 1.5px at 35% 36%, rgba(255, 255, 255, 0.55), transparent),
    radial-gradient(1.5px 1.5px at 84% 40%, rgba(255, 255, 255, 0.5), transparent);
}

.dhp-global-sky-backdrop.is-night .dhp-sky-stars {
  opacity: 1;
}

.dhp-sky-moon {
  position: absolute;
  top: 86px;
  right: 8%;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #fef9c3, #fde047);
  box-shadow: 0 0 36px rgba(253, 224, 71, 0.42), 0 0 80px rgba(56, 189, 248, 0.18);
  opacity: 0;
  transform: translateY(36px) scale(0.85);
  transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.55s ease;
}

.dhp-global-sky-backdrop.is-night .dhp-sky-moon {
  opacity: 0.9;
  transform: translateY(0) scale(1);
}

.dhp-sky-sun {
  position: absolute;
  top: 86px;
  left: 8%;
  width: 62px;
  height: 62px;
  border-radius: 50%;
  background: radial-gradient(circle, #fde047 25%, #facc15 70%, rgba(250, 204, 21, 0) 100%);
  box-shadow: 0 0 48px rgba(250, 204, 21, 0.55), 0 0 110px rgba(251, 191, 36, 0.28);
  opacity: 0;
  transform: translateY(36px) scale(0.85);
  transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.55s ease;
}

.dhp-global-sky-backdrop.is-day .dhp-sky-sun {
  opacity: 0.95;
  transform: translateY(0) scale(1);
}

.dhp-sky-cloud {
  position: absolute;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
  filter: blur(8px);
  opacity: 0;
  transition: opacity 0.6s ease, transform 0.8s ease;
}

.dhp-cloud-1 {
  top: 112px;
  left: 14%;
  width: 150px;
  height: 34px;
}

.dhp-cloud-2 {
  top: 148px;
  right: 16%;
  width: 190px;
  height: 40px;
}

.dhp-global-sky-backdrop.is-day .dhp-sky-cloud {
  opacity: 0.85;
}

html[data-theme="night"] body,
html[data-theme="day"] body {
  background-color: transparent !important;
}

.ambient-bg {
  background-color: transparent !important;
  opacity: 0.65 !important;
}
```[cite: 10]

*(Lưu ý: **Phương án 2** — dịch tự động toàn trang qua batch + cache `localStorage` + giữ nguyên tên riêng/thương hiệu — vẫn nằm trong danh sách hạng mục ưu tiên tiếp theo để thực hiện và nhắc lại ở mọi phiên chat, cùng với hoàn thiện **Second Brain** và bộ công cụ kiểu `jellykit.site` để làm sau).*

Sau khi dán các file trên và deploy, bạn bấm đổi `Night` / `Day` trên thanh Header — hiệu ứng bầu trời toàn trang đã đổi mượt theo đúng ý bạn chưa?
