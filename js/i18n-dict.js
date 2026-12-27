(function () {
  const STORAGE_KEY = "dhp_lang_mode";
  const CACHE_STORAGE_KEY = "dhp_gtrans_en_cache_v1";
  const MAX_CACHE_ENTRIES = 1500;
  const BATCH_SIZE = 45;
  const FLUSH_DEBOUNCE_MS = 65;
  const RETRY_COOLDOWN_MS = 30000;

  // Bản dịch nhanh cho nhãn ngắn, Mini Game & tên riêng để đổi tức thì 0ms (phần còn lại tự động qua Google Dịch)
  const SEED_VI_TO_EN = {
    "Cá nhân": "Profile",
    "Công việc": "Work",
    "Tiện ích": "Utilities",
    "Giải trí": "Entertainment",
    "Công cụ": "Tools",
    "Giao diện": "Theme",
    "Ngôn ngữ": "Language",
    "Cờ Caro": "Caro",
    "⭕❌ Cờ Caro": "⭕❌ Caro",
    "Cờ Vua": "Chess",
    "♟️ Cờ Vua": "♟️ Chess",
    "Rắn săn mồi": "Snake",
    "🐍 Rắn săn mồi": "🐍 Snake",
    "Đấu với Máy (AI)": "Play vs AI",
    "2 Người chơi cùng máy": "2 Players (Local)",
    "Dễ": "Easy",
    "Trung bình": "Medium",
    "Khó": "Hard",
    "Siêu khó": "Extreme",
    "Đi lại": "Undo",
    "Ván mới": "New Game",
    "Tạm dừng": "Pause",
    "Tiếp tục": "Resume",
    "STT": "#",
    "Đinh Hữu Phúc": "Dinh Huu Phuc",
    "Đinh Hữu Phúc.": "Dinh Huu Phuc.",
    "Đinh Hữu Phúc — Profile": "Dinh Huu Phuc — Profile",
    "© 2026 Đinh Hữu Phúc.": "© 2026 Dinh Huu Phuc.",
    "Gạo Ông Du": "Gao Ong Du"
  };

  // Các token kỹ thuật / thương hiệu không cần gửi dịch
  const SKIP_EXACT = new Set([
    "DHP", "VI", "EN", "OK", "X", "O", "AI", "API", "QR", "2FA", "TOTP", "PDF",
    "PNG", "JPG", "JPEG", "WebP", "CSV", "XLSX", "DOC", "DOCX", "TXT", "ZIP", "JSON",
    "ST25", "CFR", "URL", "EXIF", "OTP", "UTF-8", "VNI", "TCVN3", "Unicode",
    "Facebook", "Instagram", "YouTube", "Google", "Zalo", "Gemini Pro",
    "Mini Game", "Second Brain", "QuickDrop", "Sudoku 9x9", "Notepad Online", "Copy",
    "mm", "cm", "dm", "m", "km", "in", "ft", "g", "kg", "t", "lb", "oz", "inch", "foot"
  ]);

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE", "SVG", "PATH"
  ]);

  const SKIP_SELECTOR = [
    ".notranslate",
    "[translate='no']",
    "#typewriterText",
    "#dhpLangMenuWrap",
    ".mobile-drawer-lang-btns",
    ".brand-mark",
    ".totp-code-big",
    ".caro-cell",
    ".chess-cell",
    ".sudoku-cell",
    ".diff-output-box",
    "#dhpNpSlugInput",
    "#dhpNpTitle",
    "#dhpNpContent",
    "#loggedUserEmail",
    ".dhp-dd-email",
    ".mobile-acc-email",
    ".qd-msg-text",
    ".qd-file-name",
    "#toastNotice"
  ].join(",");

  const originalTextMap = new WeakMap();
  const lastAppliedTextMap = new WeakMap();
  const originalAttrMap = new WeakMap();
  const lastAppliedAttrMap = new WeakMap();
  const failedAtMap = new Map();
  const inFlightMap = new Map();

  let originalDocTitle = document.title || "";
  let isApplying = false;
  let flushTimer = null;
  let mutationTimer = null;
  const pendingRoots = new Set();
  const pendingTargets = new Map(); // trimmedVi -> Set<targetDescriptor>

  function loadCache() {
    const map = new Map(Object.entries(SEED_VI_TO_EN));
    try {
      const raw = localStorage.getItem(CACHE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof k === "string" && typeof v === "string" && k && v && !Object.prototype.hasOwnProperty.call(SEED_VI_TO_EN, k)) {
              map.set(k, v);
            }
          }
        }
      }
    } catch {}
    return map;
  }

  const enCache = loadCache();
  let cacheSaveTimer = null;

  function scheduleSaveCache() {
    if (cacheSaveTimer) clearTimeout(cacheSaveTimer);
    cacheSaveTimer = setTimeout(() => {
      try {
        const entries = Array.from(enCache.entries()).filter(
          ([k]) => !Object.prototype.hasOwnProperty.call(SEED_VI_TO_EN, k)
        );
        const trimmed = entries.slice(-MAX_CACHE_ENTRIES);
        localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(trimmed)));
      } catch {}
    }, 500);
  }

  function getLang() {
    try {
      return localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "vi";
    } catch {
      return "vi";
    }
  }

  function shouldTranslate(trimmed) {
    if (!trimmed) return false;
    if (SKIP_EXACT.has(trimmed)) return false;
    // Bỏ qua chuỗi không chứa chữ cái (chỉ số, ký hiệu, emoji, giờ, ngày)
    if (!/\p{L}/u.test(trimmed)) return false;
    // Bỏ qua email, URL, đường dẫn, tên miền đơn lẻ
    if (/^https?:\/\/\S+$/i.test(trimmed)) return false;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
    if (/^[a-z0-9.-]+\.(com|vn|net|org|io)(\/\S*)?$/i.test(trimmed)) return false;
    // Bỏ qua chuỗi có quá 1200 ký tự
    if (trimmed.length > 1200) return false;
    // Chuỗi đơn 1 ký tự ASCII không dấu (như "X", "O", "i")
    if (trimmed.length === 1 && /^[A-Za-z]$/.test(trimmed)) return false;
    return true;
  }

  function splitWhitespace(raw) {
    const m = String(raw || "").match(/^(\s*)([\s\S]*?)(\s*)$/);
    return m ? { lead: m[1], core: m[2], trail: m[3] } : { lead: "", core: String(raw || ""), trail: "" };
  }

  function isElementSkipped(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (typeof el.closest === "function" && el.closest(SKIP_SELECTOR)) return true;
    return false;
  }

  function applyTarget(target, translatedCore) {
    isApplying = true;
    try {
      if (target.kind === "text") {
        if (!target.node?.isConnected) return;
        const nextVal = `${target.lead}${translatedCore}${target.trail}`;
        if (target.node.nodeValue !== nextVal) {
          target.node.nodeValue = nextVal;
        }
        lastAppliedTextMap.set(target.node, nextVal);
      } else if (target.kind === "attr") {
        if (!target.el?.isConnected) return;
        const nextVal = `${target.lead}${translatedCore}${target.trail}`;
        if (target.el.getAttribute(target.attr) !== nextVal) {
          target.el.setAttribute(target.attr, nextVal);
        }
        let appliedMap = lastAppliedAttrMap.get(target.el);
        if (!appliedMap) {
          appliedMap = {};
          lastAppliedAttrMap.set(target.el, appliedMap);
        }
        appliedMap[target.attr] = nextVal;
      } else if (target.kind === "title") {
        document.title = translatedCore;
      }
    } finally {
      isApplying = false;
    }
  }

  function queueTranslation(coreText, target) {
    if (enCache.has(coreText)) {
      applyTarget(target, enCache.get(coreText));
      return;
    }
    const lastFail = failedAtMap.get(coreText);
    if (lastFail && Date.now() - lastFail < RETRY_COOLDOWN_MS) {
      return;
    }

    let set = pendingTargets.get(coreText);
    if (!set) {
      set = new Set();
      pendingTargets.set(coreText, set);
    }
    set.add(target);

    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(flushPendingQueue, FLUSH_DEBOUNCE_MS);
  }

  async function requestBatchFromGoogle(texts) {
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ texts, from: "vi", to: "en" })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !data.translations || typeof data.translations !== "object") {
      throw new Error("Invalid translate response");
    }
    return data.translations;
  }

  async function flushPendingQueue() {
    flushTimer = null;
    if (getLang() !== "en" || pendingTargets.size === 0) {
      pendingTargets.clear();
      return;
    }

    // Lấy snapshot các chuỗi chưa đang bay
    const batchSnapshot = new Map();
    for (const [text, targets] of pendingTargets.entries()) {
      if (enCache.has(text)) {
        const cached = enCache.get(text);
        targets.forEach((t) => applyTarget(t, cached));
        pendingTargets.delete(text);
      } else if (!inFlightMap.has(text)) {
        batchSnapshot.set(text, new Set(targets));
        pendingTargets.delete(text);
      }
    }

    const keys = Array.from(batchSnapshot.keys());
    if (keys.length === 0) return;

    for (let i = 0; i < keys.length; i += BATCH_SIZE) {
      const slice = keys.slice(i, i + BATCH_SIZE);
      const reqPromise = requestBatchFromGoogle(slice);
      slice.forEach((k) => inFlightMap.set(k, reqPromise));

      try {
        const translations = await reqPromise;
        let cacheUpdated = false;

        for (const orig of slice) {
          inFlightMap.delete(orig);
          const translated = typeof translations[orig] === "string" && translations[orig].trim()
            ? translations[orig].trim()
            : orig;

          enCache.set(orig, translated);
          cacheUpdated = true;

          if (getLang() === "en") {
            batchSnapshot.get(orig)?.forEach((target) => applyTarget(target, translated));
            // Nếu có thêm target mới gắn vào cùng key trong lúc request đang chạy
            if (pendingTargets.has(orig)) {
              pendingTargets.get(orig).forEach((target) => applyTarget(target, translated));
              pendingTargets.delete(orig);
            }
          }
        }

        if (cacheUpdated) scheduleSaveCache();
      } catch {
        const now = Date.now();
        for (const orig of slice) {
          inFlightMap.delete(orig);
          failedAtMap.set(orig, now);
        }
      }
    }
  }

  function applyToDom(root = document.body) {
    if (!root || isApplying) return;

    const lang = getLang();
    isApplying = true;

    try {
      document.documentElement.setAttribute("lang", lang);

      // Cập nhật document.title
      if (lang === "en") {
        if (originalDocTitle && shouldTranslate(originalDocTitle)) {
          queueTranslation(originalDocTitle, { kind: "title" });
        }
      } else if (originalDocTitle && document.title !== originalDocTitle) {
        document.title = originalDocTitle;
      }

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || isElementSkipped(parent)) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_SKIP;
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const textNodes = [];
      let cur;
      while ((cur = walker.nextNode())) {
        textNodes.push(cur);
      }

      for (const node of textNodes) {
        if (!originalTextMap.has(node)) {
          originalTextMap.set(node, node.nodeValue);
        } else if (lang === "en") {
          const prevApplied = lastAppliedTextMap.get(node);
          const orig = originalTextMap.get(node);
          if (node.nodeValue !== prevApplied && node.nodeValue !== orig) {
            originalTextMap.set(node, node.nodeValue);
            lastAppliedTextMap.delete(node);
          }
        }

        const baseText = originalTextMap.get(node);
        if (lang === "vi") {
          if (node.nodeValue !== baseText) {
            node.nodeValue = baseText;
          }
          lastAppliedTextMap.delete(node);
        } else {
          const { lead, core, trail } = splitWhitespace(baseText);
          if (shouldTranslate(core)) {
            if (enCache.has(core)) {
              const nextText = `${lead}${enCache.get(core)}${trail}`;
              if (node.nodeValue !== nextText) node.nodeValue = nextText;
              lastAppliedTextMap.set(node, nextText);
            } else {
              queueTranslation(core, { kind: "text", node, lead, trail });
            }
          }
        }
      }

      const attrTargets = [];
      if (root.nodeType === Node.ELEMENT_NODE && !isElementSkipped(root)) {
        if (root.hasAttribute("placeholder") || root.hasAttribute("title") || root.hasAttribute("aria-label")) {
          attrTargets.push(root);
        }
      }
      if (typeof root.querySelectorAll === "function") {
        root.querySelectorAll("[placeholder], [title], [aria-label]").forEach((el) => {
          if (!isElementSkipped(el)) attrTargets.push(el);
        });
      }

      for (const el of attrTargets) {
        for (const attr of ["placeholder", "title", "aria-label"]) {
          if (!el.hasAttribute(attr)) continue;
          let origMap = originalAttrMap.get(el);
          if (!origMap) {
            origMap = {};
            originalAttrMap.set(el, origMap);
          }
          let appliedMap = lastAppliedAttrMap.get(el);
          if (!appliedMap) {
            appliedMap = {};
            lastAppliedAttrMap.set(el, appliedMap);
          }

          const currentAttrVal = el.getAttribute(attr);
          if (!(attr in origMap)) {
            origMap[attr] = currentAttrVal;
          } else if (lang === "en" && currentAttrVal !== appliedMap[attr] && currentAttrVal !== origMap[attr]) {
            origMap[attr] = currentAttrVal;
            delete appliedMap[attr];
          }

          const baseVal = origMap[attr];
          if (lang === "vi") {
            if (currentAttrVal !== baseVal) el.setAttribute(attr, baseVal);
            delete appliedMap[attr];
          } else {
            const { lead, core, trail } = splitWhitespace(baseVal);
            if (shouldTranslate(core)) {
              if (enCache.has(core)) {
                const nextVal = `${lead}${enCache.get(core)}${trail}`;
                if (currentAttrVal !== nextVal) el.setAttribute(attr, nextVal);
                appliedMap[attr] = nextVal;
              } else {
                queueTranslation(core, { kind: "attr", el, attr, lead, trail });
              }
            }
          }
        }
      }

      document.querySelectorAll("[data-lang-value]").forEach((btn) => {
        const active = btn.dataset.langValue === lang;
        btn.classList.toggle("active", active);
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      });
    } finally {
      isApplying = false;
    }
  }

  async function translateText(rawText) {
    const str = String(rawText ?? "");
    if (getLang() !== "en") return str;
    const { lead, core, trail } = splitWhitespace(str);
    if (!shouldTranslate(core)) return str;
    if (enCache.has(core)) return `${lead}${enCache.get(core)}${trail}`;
    try {
      const map = await requestBatchFromGoogle([core]);
      const out = map[core] || core;
      enCache.set(core, out);
      scheduleSaveCache();
      return `${lead}${out}${trail}`;
    } catch {
      return str;
    }
  }

  function setLanguage(lang, showNotice = false) {
    const normalized = lang === "en" ? "en" : "vi";
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {}
    if (normalized === "vi") {
      pendingTargets.clear();
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
    }
    applyToDom(document.body);
    window.dispatchEvent(new CustomEvent("dhp:langchange", { detail: { lang: normalized } }));
    if (showNotice && typeof window.showToast === "function") {
      window.showToast(
        normalized === "en" ? "Language: English (Google Translate)" : "Ngôn ngữ: Tiếng Việt",
        { skipTranslate: true }
      );
    }
  }

  function clearCache() {
    enCache.clear();
    Object.entries(SEED_VI_TO_EN).forEach(([k, v]) => enCache.set(k, v));
    failedAtMap.clear();
    try {
      localStorage.removeItem(CACHE_STORAGE_KEY);
    } catch {}
  }

  function scheduleMutationScan(node) {
    if (!node) return;
    pendingRoots.add(node);
    if (mutationTimer) clearTimeout(mutationTimer);
    mutationTimer = setTimeout(() => {
      mutationTimer = null;
      if (getLang() !== "en") {
        pendingRoots.clear();
        return;
      }
      const roots = Array.from(pendingRoots);
      pendingRoots.clear();
      for (const r of roots) {
        if (r.isConnected) applyToDom(r);
      }
    }, 35);
  }

  const observer = new MutationObserver((mutations) => {
    if (isApplying || getLang() !== "en") return;
    for (const m of mutations) {
      if (m.type === "childList" && m.addedNodes.length > 0) {
        for (const added of m.addedNodes) {
          if (added.nodeType === Node.ELEMENT_NODE && !isElementSkipped(added)) {
            scheduleMutationScan(added);
          } else if (added.nodeType === Node.TEXT_NODE && added.parentElement && !isElementSkipped(added.parentElement)) {
            scheduleMutationScan(added.parentElement);
          }
        }
      } else if (m.type === "characterData" && m.target?.parentElement && !isElementSkipped(m.target.parentElement)) {
        scheduleMutationScan(m.target.parentElement);
      }
    }
  });

  function startObserver() {
    originalDocTitle = document.title || originalDocTitle;
    if (!document.body) return;
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
    applyToDom(document.body);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }

  window.DhpI18n = {
    getLang,
    setLanguage,
    applyToDom,
    translateText,
    clearCache
  };
})();
