window.DhpTheme = (function () {
  const THEME_STORAGE_KEY = "dhp_theme_mode";
  const THEME_SOURCE_KEY = "dhp_theme_source";
  const VALID_THEMES = ["night", "day"];
  const THEME_ICONS = { night: "🌙", day: "☀️" };

  function getThemeByLocalClock() {
    const hour = new Date().getHours();
    return hour >= 6 && hour < 18 ? "day" : "night";
  }

  function getSavedTheme() {
    try {
      const source = localStorage.getItem(THEME_SOURCE_KEY) || "auto";
      const val = localStorage.getItem(THEME_STORAGE_KEY);
      if (source === "manual" && val && VALID_THEMES.includes(val)) {
        return val;
      }
      return getThemeByLocalClock();
    } catch {
      return getThemeByLocalClock();
    }
  }

  function closeThemeMenu() {
    document.getElementById("dhpThemeMenu")?.classList.add("hidden");
    document.getElementById("dhpThemeTrigger")?.setAttribute("aria-expanded", "false");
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

  function applyTheme(mode, showNotice = true, source = "manual") {
    const theme = VALID_THEMES.includes(mode) ? mode : getThemeByLocalClock();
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
      localStorage.setItem(THEME_SOURCE_KEY, source === "manual" ? "manual" : "auto");
    } catch {}

    syncThemeControls(theme);
    closeThemeMenu();

    if (showNotice && typeof window.showToast === "function") {
      const modeSuffix = source === "auto" ? " (Tự động theo giờ)" : "";
      window.showToast(`Giao diện: ${THEME_ICONS[theme]} ${theme === "day" ? "Day" : "Night"}${modeSuffix}`);
    }
  }

  function startAutoClockThemeSync() {
    setInterval(() => {
      try {
        const source = localStorage.getItem(THEME_SOURCE_KEY) || "auto";
        if (source !== "auto") return;
      } catch {}
      const desired = getThemeByLocalClock();
      const current = document.documentElement.getAttribute("data-theme");
      if (current !== desired) {
        applyTheme(desired, true, "auto");
      }
    }, 60000);
  }

  function init() {
    let initialSource = "auto";
    try {
      if (localStorage.getItem(THEME_SOURCE_KEY) === "manual") initialSource = "manual";
    } catch {}
    const initialTheme = getSavedTheme();
    ensureGlobalSkyBackdrop(initialTheme);
    applyTheme(initialTheme, false, initialSource);
    startAutoClockThemeSync();
  }

  return {
    getSavedTheme,
    applyTheme,
    syncThemeControls,
    ensureGlobalSkyBackdrop,
    closeThemeMenu,
    init
  };
})();
