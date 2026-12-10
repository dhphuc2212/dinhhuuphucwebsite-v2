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
          "[https://api.open-meteo.com/v1/forecast?latitude=10.8231&longitude=106.6297&hourly=temperature_2m,precipitation_probability,weathercode&timezone=Asia%2FHo_Chi_Minh&forecast_days=7](https://api.open-meteo.com/v1/forecast?latitude=10.8231&longitude=106.6297&hourly=temperature_2m,precipitation_probability,weathercode&timezone=Asia%2FHo_Chi_Minh&forecast_days=7)"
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
