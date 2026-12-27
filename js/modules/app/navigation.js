window.DhpNav = (function () {
  const DRAWER_BREAKPOINT = 1150;

  const FLAG_VI_SRC =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20'%3E%3Crect width='30' height='20' fill='%23da251d'/%3E%3Cpolygon points='15,4 16.8,9.6 22.7,9.6 17.9,13 19.7,18.6 15,15.2 10.3,18.6 12.1,13 7.3,9.6 13.2,9.6' fill='%23ff0'/%3E%3C/svg%3E";
  const FLAG_EN_SRC =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 30'%3E%3Crect width='60' height='30' fill='%23012169'/%3E%3Cpath d='M0,0 L60,30 M60,0 L0,30' stroke='%23fff' stroke-width='6'/%3E%3Cpath d='M0,0 L60,30 M60,0 L0,30' stroke='%23c8102e' stroke-width='3'/%3E%3Cpath d='M30,0 V30 M0,15 H60' stroke='%23fff' stroke-width='10'/%3E%3Cpath d='M30,0 V30 M0,15 H60' stroke='%23c8102e' stroke-width='6'/%3E%3C/svg%3E";

  const LANG_META = {
    vi: { flagSrc: FLAG_VI_SRC, code: "VI" },
    en: { flagSrc: FLAG_EN_SRC, code: "EN" }
  };

  const UTILITY_TABS = new Set(["quickdrop", "brain", "tools"]);

  function isDrawerViewport() {
    return window.innerWidth <= DRAWER_BREAKPOINT;
  }

  function closeLangMenu() {
    document.getElementById("dhpLangMenu")?.classList.add("hidden");
    document.getElementById("dhpLangTrigger")?.setAttribute("aria-expanded", "false");
  }

  function setUtilitiesDropdownState(open) {
    const wrap = document.getElementById("navUtilitiesDropdown");
    const trigger = document.getElementById("navUtilitiesTrigger");
    if (!wrap || !trigger) return;
    if (open) wrap.classList.remove("is-force-closed");
    wrap.classList.toggle("is-open", Boolean(open));
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function closeUtilitiesDropdown(forceBlur = false) {
    const wrap = document.getElementById("navUtilitiesDropdown");
    if (forceBlur && wrap && !isDrawerViewport()) {
      wrap.classList.add("is-force-closed");
      if (document.activeElement && wrap.contains(document.activeElement)) {
        document.activeElement.blur?.();
      }
    }
    setUtilitiesDropdownState(false);
  }

  function syncActiveNavState(tabName) {
    const isUtility = UTILITY_TABS.has(tabName);
    document.querySelectorAll(".nav-btn[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".nav-dropdown-item[data-tab]").forEach((item) => {
      item.classList.toggle("active", item.dataset.tab === tabName);
    });
    const utilTrigger = document.getElementById("navUtilitiesTrigger");
    if (utilTrigger) {
      utilTrigger.classList.toggle("active", isUtility);
    }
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

  function ensureMobileZaloRow(nav) {
    if (!nav || nav.querySelector("#mobileDrawerZaloRow")) return;
    const row = document.createElement("div");
    row.id = "mobileDrawerZaloRow";
    row.className = "mobile-drawer-zalo-row";
    row.innerHTML = `
      <a href="https://zalo.me/0983533945" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm hover-arrow">
        <span>Liên hệ Zalo</span>
        <span class="arrow">→</span>
      </a>`;
    nav.appendChild(row);
  }

  function ensureMobileThemeRow(nav) {
    if (!nav || nav.querySelector("#mobileDrawerThemeRow")) return;
    const row = document.createElement("div");
    row.id = "mobileDrawerThemeRow";
    row.className = "mobile-drawer-theme-row";
    row.innerHTML = `
      <span class="mobile-drawer-theme-label">Giao diện</span>
      <div class="mobile-drawer-theme-icons">
        <button type="button" class="dhp-theme-option" data-theme-value="day" aria-label="Day">☀️ <span>Day</span></button>
        <button type="button" class="dhp-theme-option" data-theme-value="night" aria-label="Night">🌙 <span>Night</span></button>
      </div>`;
    nav.appendChild(row);
    window.DhpTheme?.syncThemeControls?.(window.DhpTheme?.getSavedTheme?.() || "night");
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

  function setMobileMenuState(open) {
    const nav = document.querySelector(".site-header .main-nav");
    const backdrop = document.getElementById("mobileNavBackdrop");
    const toggleBtn = document.getElementById("mobileMenuToggleBtn");
    if (!nav) return;

    if (open && isDrawerViewport()) {
      ensureMobileZaloRow(nav);
      ensureMobileThemeRow(nav);
      ensureMobileLangRow(nav);
      if (window.GoogleCalendarManager?.syncUI) window.GoogleCalendarManager.syncUI();
      window.DhpTheme?.syncThemeControls?.(window.DhpTheme?.getSavedTheme?.() || "night");
      syncLangControls(window.DhpI18n?.getLang?.() || "vi");
      window.DhpI18n?.applyToDom?.(nav);
      const hasActiveUtility = Boolean(document.querySelector(".nav-dropdown-item.active"));
      setUtilitiesDropdownState(hasActiveUtility);
      nav.classList.add("is-mobile-open");
      nav.scrollTop = 0;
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
      closeUtilitiesDropdown();
    }
  }

  function initScrollProgress() {
    const scrollProgressEl = document.getElementById("scrollProgress");
    if (!scrollProgressEl) return;
    window.addEventListener(
      "scroll",
      () => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        scrollProgressEl.style.width = `${h > 0 ? Math.min(100, (window.scrollY / h) * 100) : 0}%`;
      },
      { passive: true }
    );
  }

  function init() {
    initScrollProgress();
    syncLangControls(window.DhpI18n?.getLang?.() || "vi");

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

    ensureMobileZaloRow(nav);
    ensureMobileThemeRow(nav);
    ensureMobileLangRow(nav);

    const utilWrap = document.getElementById("navUtilitiesDropdown");
    const utilTrigger = document.getElementById("navUtilitiesTrigger");
    if (utilWrap && utilTrigger) {
      utilTrigger.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeLangMenu();
        window.DhpTheme?.closeThemeMenu?.();
        const willOpen = !utilWrap.classList.contains("is-open");
        setUtilitiesDropdownState(willOpen);
      });

      utilWrap.addEventListener("mouseenter", () => {
        if (!isDrawerViewport()) {
          utilTrigger.setAttribute("aria-expanded", "true");
        }
      });

      utilWrap.addEventListener("mouseleave", () => {
        utilWrap.classList.remove("is-force-closed");
        if (!isDrawerViewport() && !utilWrap.classList.contains("is-open")) {
          utilTrigger.setAttribute("aria-expanded", "false");
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeUtilitiesDropdown();
        closeLangMenu();
        window.DhpTheme?.closeThemeMenu?.();
        setMobileMenuState(false);
      }
    });

    toggleBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      setMobileMenuState(!nav.classList.contains("is-mobile-open"));
    });

    backdrop.addEventListener("click", () => setMobileMenuState(false));

    window.addEventListener("resize", () => {
      if (!isDrawerViewport()) {
        setMobileMenuState(false);
      }
      if (window.GoogleCalendarManager?.syncUI) {
        window.GoogleCalendarManager.syncUI();
      }
      window.DhpTheme?.syncThemeControls?.(window.DhpTheme?.getSavedTheme?.() || "night");
      syncLangControls(window.DhpI18n?.getLang?.() || "vi");
    });
  }

  return {
    DRAWER_BREAKPOINT,
    UTILITY_TABS,
    isDrawerViewport,
    setMobileMenuState,
    syncActiveNavState,
    setUtilitiesDropdownState,
    closeUtilitiesDropdown,
    syncLangControls,
    closeLangMenu,
    init
  };
})();
