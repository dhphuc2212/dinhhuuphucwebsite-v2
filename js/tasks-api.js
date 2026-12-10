window.GoogleTasksApi = (function () {
  const Api = window.CalendarApi;
  const BASE = "https://tasks.googleapis.com/tasks/v1/lists/@default/tasks";

  function toDueRfc3339(dateStr) {
    const clean = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ""))
      ? String(dateStr)
      : window.CalendarHelpers.getTodayStr();
    return `${clean}T00:00:00.000Z`;
  }

  function extractDueDateStr(dueIso = "") {
    const m = String(dueIso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
  }

  async function fetchTasksForDate(selectedDateStr) {
    const url = new URL(BASE);
    url.searchParams.set("showCompleted", "true");
    url.searchParams.set("showHidden", "true");
    url.searchParams.set("maxResults", "100");

    const res = await Api.googleApiFetch(url.toString());
    if (!res.ok) {
      return { ok: false, status: res.status, items: [] };
    }

    const data = await res.json();
    const rawItems = Array.isArray(data.items) ? data.items : [];

    const filtered = rawItems.filter((t) => {
      if (!t || t.deleted) return false;
      const dueStr = extractDueDateStr(t.due);
      const isDone = t.status === "completed";

      if (dueStr === selectedDateStr) return true;
      if (!isDone && dueStr && dueStr < selectedDateStr) return true;
      if (!isDone && !dueStr && selectedDateStr >= window.CalendarHelpers.getTodayStr()) return true;

      return false;
    });

    return { ok: true, items: filtered };
  }

  async function createTask({ title, date, notes = "" }) {
    const dueDate = date || window.CalendarHelpers.getTodayStr();
    const body = {
      title: String(title || "Công việc cần xử lý").trim(),
      notes: String(notes || "").trim(),
      due: toDueRfc3339(dueDate),
      status: "needsAction"
    };

    const res = await Api.googleApiFetch(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { ok: false, error: err?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true, data: await res.json() };
  }

  async function updateTask(taskId, { title, date, notes, completed }) {
    const endpoint = `${BASE}/${encodeURIComponent(taskId)}`;
    const patch = {};
    if (title !== undefined) patch.title = String(title || "").trim();
    if (notes !== undefined) patch.notes = String(notes || "").trim();
    if (date) patch.due = toDueRfc3339(date);
    if (typeof completed === "boolean") {
      patch.status = completed ? "completed" : "needsAction";
      patch.completed = completed ? new Date().toISOString() : null;
    }

    const res = await Api.googleApiFetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });

    if (!res.ok) return null;
    return await res.json();
  }

  async function toggleTaskCompleted(taskId, completed) {
    return updateTask(taskId, { completed: Boolean(completed) });
  }

  async function deleteTask(taskId) {
    const endpoint = `${BASE}/${encodeURIComponent(taskId)}`;
    const res = await Api.googleApiFetch(endpoint, { method: "DELETE" });
    return res.status === 204 || res.ok;
  }

  async function clearCompletedTasks(taskIds = []) {
    let count = 0;
    for (const id of taskIds) {
      const ok = await deleteTask(id);
      if (ok) count++;
    }
    return count;
  }

  return {
    extractDueDateStr,
    fetchTasksForDate,
    createTask,
    updateTask,
    toggleTaskCompleted,
    deleteTask,
    clearCompletedTasks
  };
})();
```[cite: 7]

#### 2. `js/calendar-helpers.js`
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
```[cite: 7]

#### 3. `index.html`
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
  <script src="/js/theme-scene.js"></script>
  <script src="/js/app.js"></script>
  <script src="/js/notepad.js"></script>
</body>
</html>
```[cite: 7]

*(Nhắc lại: **Phương án 2** — dịch tự động toàn trang qua batch + cache `localStorage` + giữ nguyên tên riêng/thương hiệu — vẫn nằm trong danh sách hạng mục ưu tiên tiếp theo để làm và nhắc lại ở mọi phiên chat, cùng phần **Second Brain** và bộ công cụ kiểu `jellykit.site` để làm sau).*

Sau khi dán 3 file trên và deploy lên Cloudflare Worker, bạn nhớ **Đăng xuất** rồi **Đăng nhập lại Google** 1 lần để phiên mới nhận quyền Google Tasks. Bạn đã kiểm tra chạy thực tế phần lịch/Task và hiệu ứng Night/Day trên web chưa?
