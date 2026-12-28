window.DhpTrackerCalendar = (function () {
  const CAL_BASE = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

  function getTodayIsoLocal() {
    if (window.CalendarHelpers?.getTodayStr) return window.CalendarHelpers.getTodayStr();
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseIsoDate(iso) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }

  function toIsoDate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDaysIso(iso, days) {
    const dt = parseIsoDate(iso);
    if (!dt) return iso;
    dt.setDate(dt.getDate() + days);
    return toIsoDate(dt);
  }

  function addMonthsClamped(baseDate, monthsToAdd) {
    const y = baseDate.getFullYear();
    const m = baseDate.getMonth() + monthsToAdd;
    const targetDay = baseDate.getDate();
    const lastDay = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(targetDay, lastDay));
  }

  function diffDays(fromIso, toIso) {
    const a = parseIsoDate(fromIso);
    const b = parseIsoDate(toIso);
    if (!a || !b) return 0;
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function formatDateDmy(iso = "") {
    const parts = String(iso || "").split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  // Computes next active occurrence for recurring items; preserves exact deadline for one-off PO/documents
  function computeNextDueDate(item, todayIso = getTodayIsoLocal()) {
    const anchor = parseIsoDate(item?.dueDate);
    const today = parseIsoDate(todayIso);
    if (!anchor || !today) return item?.dueDate || todayIso;

    const cycle = item.billingCycle || (item.kind === "document" ? "once" : "monthly");
    const interval = Math.max(1, Number(item.cycleInterval) || 1);

    if (cycle === "once" || item.status === "archived") {
      return toIsoDate(anchor);
    }

    let cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
    let step = 0;
    while (cursor < today && step < 400) {
      step++;
      if (cycle === "weekly") {
        cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + step * 7 * interval);
      } else if (cycle === "monthly") {
        cursor = addMonthsClamped(anchor, step * interval);
      } else if (cycle === "quarterly") {
        cursor = addMonthsClamped(anchor, step * 3 * interval);
      } else if (cycle === "yearly") {
        cursor = addMonthsClamped(anchor, step * 12 * interval);
      } else if (cycle === "custom_days") {
        cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + step * interval);
      } else {
        break;
      }
    }
    return toIsoDate(cursor);
  }

  function getCycleLengthDays(item) {
    const cycle = item?.billingCycle || "monthly";
    const interval = Math.max(1, Number(item?.cycleInterval) || 1);
    if (cycle === "weekly") return 7 * interval;
    if (cycle === "monthly") return 30 * interval;
    if (cycle === "quarterly") return 90 * interval;
    if (cycle === "yearly") return 365 * interval;
    if (cycle === "custom_days") return interval;
    return 14;
  }

  function formatAmountShort(amount, currency = "VND") {
    if (amount === null || amount === undefined || amount === "") return "";
    const n = Number(amount);
    if (!Number.isFinite(n)) return "";
    const cur = String(currency || "VND").toUpperCase();
    if (cur === "VND") {
      return `${Math.round(n).toLocaleString("vi-VN")} ₫`;
    }
    const formatted = n.toLocaleString("en-US", {
      minimumFractionDigits: n % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2
    });
    if (cur === "USD") return `$${formatted} USD`;
    if (cur === "EUR") return `€${formatted} EUR`;
    return `${formatted} ${cur}`;
  }

  function buildEventSummary(item) {
    const prefix = item.kind === "document" ? "📄 [Hạn PO]" : "🔁 [Sub]";
    const amtText = formatAmountShort(item.amount, item.currency);
    const codePart = item.docCode && !String(item.name || "").includes(item.docCode) ? ` (${item.docCode})` : "";
    const amtPart = amtText ? ` — ${amtText}` : "";
    return `${prefix} ${item.name}${codePart}${amtPart}`.slice(0, 220);
  }

  function stripSummaryPrefix(summary = "") {
    return String(summary || "")
      .replace(/^(?:📄\s*\[Hạn PO\]|🔁\s*\[Sub\]|\[PO\]|\[Sub\])\s*/i, "")
      .trim();
  }

  function buildRecurrence(item) {
    const cycle = item?.billingCycle || "once";
    const interval = Math.max(1, Number(item?.cycleInterval) || 1);
    if (cycle === "once") return undefined;
    if (cycle === "weekly") return [`RRULE:FREQ=WEEKLY${interval > 1 ? `;INTERVAL=${interval}` : ""}`];
    if (cycle === "monthly") return [`RRULE:FREQ=MONTHLY${interval > 1 ? `;INTERVAL=${interval}` : ""}`];
    if (cycle === "quarterly") return [`RRULE:FREQ=MONTHLY;INTERVAL=${3 * interval}`];
    if (cycle === "yearly") return [`RRULE:FREQ=YEARLY${interval > 1 ? `;INTERVAL=${interval}` : ""}`];
    if (cycle === "custom_days") return [`RRULE:FREQ=DAILY;INTERVAL=${interval}`];
    return undefined;
  }

  function parseRecurrence(recurrenceArr) {
    if (!Array.isArray(recurrenceArr) || recurrenceArr.length === 0) {
      return { billingCycle: "once", cycleInterval: 1 };
    }
    const rule = String(recurrenceArr.find((r) => /^RRULE:/i.test(r)) || "");
    const freqMatch = rule.match(/FREQ=([A-Z]+)/i);
    const intMatch = rule.match(/INTERVAL=(\d+)/i);
    const freq = (freqMatch?.[1] || "").toUpperCase();
    const interval = Math.max(1, Number.parseInt(intMatch?.[1] || "1", 10) || 1);

    if (freq === "WEEKLY") return { billingCycle: "weekly", cycleInterval: interval };
    if (freq === "MONTHLY") {
      if (interval % 3 === 0) return { billingCycle: "quarterly", cycleInterval: interval / 3 };
      return { billingCycle: "monthly", cycleInterval: interval };
    }
    if (freq === "YEARLY") return { billingCycle: "yearly", cycleInterval: interval };
    if (freq === "DAILY") return { billingCycle: "custom_days", cycleInterval: interval };
    return null;
  }

  function buildReminders(remindDaysBefore = 3) {
    const days = Math.max(0, Number(remindDaysBefore) || 0);
    // All-day event starts at 00:00 of dueDate -> D * 1440 - 540 fires at 09:00 AM, D days before!
    const overrides = [];
    if (days >= 1) {
      overrides.push({ method: "popup", minutes: days * 1440 - 540 });
    } else {
      overrides.push({ method: "popup", minutes: 0 });
    }
    return { useDefault: false, overrides };
  }

  function buildEventPayload(item) {
    const summary = buildEventSummary(item);
    const itemsBlock =
      Array.isArray(item.lineItems) && item.lineItems.length > 0
        ? [
            `\nChi tiết đơn hàng (${item.lineItems.length} mã hàng${item.totalQuantity ? ` • Tổng SL: ${item.totalQuantity}` : ""}${item.totalCartons ? ` • ${item.totalCartons} thùng` : ""}):`,
            ...item.lineItems.slice(0, 25).map((r) => {
              const code = r.sku ? `[${r.sku}] ` : "";
              const qty = r.quantity ? ` — SL: ${r.quantity}${r.unit ? ` ${r.unit}` : ""}` : "";
              return `• ${code}${r.productName}${qty}`;
            })
          ].join("\n")
        : "";

    const descLines = [
      item.kind === "document" ? "Loại: Hạn chứng từ / PO" : "Loại: Subscription định kỳ",
      item.docCode ? `Mã chứng từ / PO: ${item.docCode}` : "",
      item.vendor ? `Đối tác / Khách hàng: ${item.vendor}` : "",
      item.deliveryLocation ? `Địa điểm giao hàng: ${item.deliveryLocation}` : "",
      item.amount !== null && item.amount !== undefined ? `Giá trị: ${formatAmountShort(item.amount, item.currency)}` : "",
      `Nhắc trước: ${item.remindDaysBefore ?? 3} ngày`,
      itemsBlock,
      item.notes && !itemsBlock ? `\nGhi chú:\n${item.notes}` : "",
      "\n— Quản lý đồng bộ 2 chiều từ dinhhuuphuc.com"
    ].filter(Boolean);

    const payload = {
      summary,
      description: descLines.join("\n"),
      start: { date: item.dueDate },
      end: { date: addDaysIso(item.dueDate, 1) },
      reminders: buildReminders(item.remindDaysBefore),
      extendedProperties: {
        private: {
          dhpTrackerManaged: "1",
          dhpTrackerId: item.id,
          dhpTrackerKind: item.kind,
          dhpTrackerSummary: summary
        }
      }
    };

    const rec = buildRecurrence(item);
    if (rec) {
      payload.recurrence = rec;
    } else {
      payload.recurrence = [];
    }
    return payload;
  }

  async function upsertCalendarEvent(item) {
    const Api = window.CalendarApi;
    if (!Api?.getAuthState?.().isLoggedIn) {
      return { ok: false, reason: "unauthenticated" };
    }

    const payload = buildEventPayload(item);

    if (item.calendarEventId) {
      const endpoint = `${CAL_BASE}/${encodeURIComponent(item.calendarEventId)}`;
      const res = await Api.googleApiFetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        return {
          ok: true,
          calendarEventId: data.id,
          calendarEtag: data.etag || "",
          calendarUpdatedAt: data.updated || new Date().toISOString(),
          calendarSyncStatus: "synced"
        };
      }
      // If event was deleted on Google Calendar (404/410), recreate cleanly when user explicitly updates/relinks
      if (res.status !== 404 && res.status !== 410) {
        return { ok: false, status: res.status };
      }
    }

    const createPayload = { ...payload };
    if (!createPayload.recurrence || createPayload.recurrence.length === 0) {
      delete createPayload.recurrence;
    }
    const ins = await Api.insertEvent(createPayload);
    if (!ins.ok || !ins.data?.id) {
      return { ok: false, error: ins.error || "Không tạo được sự kiện Calendar" };
    }
    return {
      ok: true,
      calendarEventId: ins.data.id,
      calendarEtag: ins.data.etag || "",
      calendarUpdatedAt: ins.data.updated || new Date().toISOString(),
      calendarSyncStatus: "synced"
    };
  }

  async function deleteCalendarEvent(eventId) {
    if (!eventId) return { ok: true };
    const Api = window.CalendarApi;
    if (!Api?.getAuthState?.().isLoggedIn) return { ok: false };
    const res = await Api.removeEvent(eventId);
    // Treat 404 / 410 (already deleted on Calendar) as success
    if (res.ok || res.status === 404 || res.status === 410) return { ok: true };
    return res;
  }

  // Pulls changes & deletions from Google Calendar back to Web
  async function reconcileFromCalendar(items = []) {
    const Api = window.CalendarApi;
    if (!Api?.getAuthState?.().isLoggedIn) {
      return { ok: false, updates: [], unlinkedCount: 0, modifiedCount: 0 };
    }

    const trackedActive = items.filter((it) => it.status === "active" && it.syncCalendar && it.calendarEventId);
    if (trackedActive.length === 0) {
      return { ok: true, updates: [], unlinkedCount: 0, modifiedCount: 0 };
    }

    const url = new URL(CAL_BASE);
    url.searchParams.set("privateExtendedProperty", "dhpTrackerManaged=1");
    url.searchParams.set("showDeleted", "true");
    url.searchParams.set("singleEvents", "false");
    url.searchParams.set("maxResults", "250");

    const res = await Api.googleApiFetch(url.toString());
    if (!res.ok) {
      return { ok: false, status: res.status, updates: [], unlinkedCount: 0, modifiedCount: 0 };
    }

    const data = await res.json();
    const events = Array.isArray(data?.items) ? data.items : [];
    const byId = new Map();
    const byTrackerId = new Map();
    for (const ev of events) {
      if (ev.id) byId.set(ev.id, ev);
      const tid = ev.extendedProperties?.private?.dhpTrackerId;
      if (tid) byTrackerId.set(tid, ev);
    }

    const updates = [];
    let unlinkedCount = 0;
    let modifiedCount = 0;

    for (const item of trackedActive) {
      let ev = byId.get(item.calendarEventId) || byTrackerId.get(item.id) || null;

      // Double-check directly by event ID if not in listing
      if (!ev) {
        const directRes = await Api.googleApiFetch(`${CAL_BASE}/${encodeURIComponent(item.calendarEventId)}`);
        if (directRes.ok) {
          ev = await directRes.json();
        } else if (directRes.status === 404 || directRes.status === 410) {
          ev = { status: "cancelled" };
        }
      }

      if (!ev || ev.status === "cancelled") {
        if (item.calendarSyncStatus !== "unlinked") {
          unlinkedCount++;
          updates.push({
            id: item.id,
            calendarEventId: "",
            calendarEtag: "",
            calendarSyncStatus: "unlinked"
          });
        }
        continue;
      }

      const evUpdated = ev.updated || "";
      const evEtag = ev.etag || "";
      const changedOnCal =
        (evEtag && item.calendarEtag && evEtag !== item.calendarEtag) ||
        (evUpdated && item.calendarUpdatedAt && evUpdated > item.calendarUpdatedAt);

      if (changedOnCal) {
        const patch = {
          id: item.id,
          calendarEventId: ev.id || item.calendarEventId,
          calendarEtag: evEtag,
          calendarUpdatedAt: evUpdated,
          calendarSyncStatus: "synced"
        };

        const calDue = ev.start?.date || (ev.start?.dateTime ? ev.start.dateTime.slice(0, 10) : "");
        if (calDue && /^\d{4}-\d{2}-\d{2}$/.test(calDue) && calDue !== item.dueDate) {
          patch.dueDate = calDue;
        }

        const expectedSummary = ev.extendedProperties?.private?.dhpTrackerSummary || buildEventSummary(item);
        if (ev.summary && ev.summary.trim() !== expectedSummary.trim()) {
          const cleaned = stripSummaryPrefix(ev.summary);
          if (cleaned) patch.name = cleaned;
        }

        const parsedRec = parseRecurrence(ev.recurrence);
        if (parsedRec) {
          if (parsedRec.billingCycle !== item.billingCycle || parsedRec.cycleInterval !== item.cycleInterval) {
            patch.billingCycle = parsedRec.billingCycle;
            patch.cycleInterval = parsedRec.cycleInterval;
          }
        }

        modifiedCount++;
        updates.push(patch);
      }
    }

    return { ok: true, updates, unlinkedCount, modifiedCount };
  }

  return {
    getTodayIsoLocal,
    addDaysIso,
    diffDays,
    formatDateDmy,
    computeNextDueDate,
    getCycleLengthDays,
    formatAmountShort,
    buildEventSummary,
    upsertCalendarEvent,
    deleteCalendarEvent,
    reconcileFromCalendar
  };
})();
