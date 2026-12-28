const VALID_KINDS = new Set(["subscription", "document"]);
const VALID_STATUSES = new Set(["active", "archived"]);
const VALID_CYCLES = new Set(["once", "weekly", "monthly", "quarterly", "yearly", "custom_days"]);
const VALID_SYNC_STATUSES = new Set(["synced", "unlinked", "disabled", "pending"]);

function kvKey(email) {
  return `tracker_items:${String(email || "").toLowerCase().trim()}`;
}

function cleanDateStr(raw = "") {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export function normalizeTrackerItem(raw = {}, existing = null) {
  const nowIso = new Date().toISOString();
  const kind = VALID_KINDS.has(raw.kind) ? raw.kind : existing?.kind || "subscription";
  const status = VALID_STATUSES.has(raw.status) ? raw.status : existing?.status || "active";
  const defaultCycle = kind === "document" ? "once" : "monthly";
  const billingCycle = VALID_CYCLES.has(raw.billingCycle)
    ? raw.billingCycle
    : existing?.billingCycle || defaultCycle;
  const cycleInterval = Math.max(1, Math.min(365, Number.parseInt(raw.cycleInterval ?? existing?.cycleInterval ?? 1, 10) || 1));

  const rawAmount = raw.amount !== undefined ? raw.amount : existing?.amount;
  const parsedAmount = rawAmount === "" || rawAmount === null || rawAmount === undefined ? null : Number(rawAmount);
  const amount = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? Math.round(parsedAmount * 100) / 100 : null;

  const currency = String(raw.currency ?? existing?.currency ?? "VND")
    .toUpperCase()
    .replace(/[^A-Z0-9$₫€£¥]/g, "")
    .slice(0, 8) || "VND";

  const defaultRemind = kind === "document" ? 3 : 3;
  const remindDaysBefore = Math.max(
    0,
    Math.min(60, Number.parseInt(raw.remindDaysBefore ?? existing?.remindDaysBefore ?? defaultRemind, 10) ?? defaultRemind)
  );

  const syncCalendar =
    raw.syncCalendar !== undefined
      ? Boolean(raw.syncCalendar)
      : existing?.syncCalendar !== undefined
      ? Boolean(existing.syncCalendar)
      : true;

  const calendarEventId =
    raw.calendarEventId !== undefined
      ? String(raw.calendarEventId || "").trim().slice(0, 200)
      : existing?.calendarEventId || "";
  const calendarEtag =
    raw.calendarEtag !== undefined
      ? String(raw.calendarEtag || "").trim().slice(0, 200)
      : existing?.calendarEtag || "";
  const calendarUpdatedAt =
    raw.calendarUpdatedAt !== undefined
      ? String(raw.calendarUpdatedAt || "").trim().slice(0, 64)
      : existing?.calendarUpdatedAt || "";

  let calendarSyncStatus = VALID_SYNC_STATUSES.has(raw.calendarSyncStatus)
    ? raw.calendarSyncStatus
    : existing?.calendarSyncStatus || (syncCalendar ? (calendarEventId ? "synced" : "pending") : "disabled");

  if (!syncCalendar) calendarSyncStatus = "disabled";

  const id =
    existing?.id ||
    (raw.id && /^trk_[a-z0-9_]+$/i.test(String(raw.id))
      ? String(raw.id)
      : `trk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);

  const rawLineItems = raw.lineItems !== undefined ? raw.lineItems : existing?.lineItems;
  const lineItems = Array.isArray(rawLineItems)
    ? rawLineItems
        .filter((r) => r && typeof r === "object")
        .slice(0, 100)
        .map((r) => {
          const qty = Number(r.quantity);
          const up = r.unitPrice === null || r.unitPrice === undefined || r.unitPrice === "" ? null : Number(r.unitPrice);
          const lt = r.lineTotal === null || r.lineTotal === undefined || r.lineTotal === "" ? null : Number(r.lineTotal);
          return {
            sku: String(r.sku || "").trim().slice(0, 64),
            ean: String(r.ean || "").trim().slice(0, 40),
            productName: String(r.productName || "").trim().slice(0, 220),
            quantity: Number.isFinite(qty) && qty >= 0 ? Math.round(qty * 1000) / 1000 : 0,
            unit: String(r.unit || "").trim().slice(0, 24),
            unitPrice: Number.isFinite(up) && up >= 0 ? Math.round(up * 100) / 100 : null,
            lineTotal: Number.isFinite(lt) && lt >= 0 ? Math.round(lt * 100) / 100 : null
          };
        })
        .filter((r) => r.productName || r.sku)
    : [];

  const deliveryLocation = String(raw.deliveryLocation ?? existing?.deliveryLocation ?? "").trim().slice(0, 260);
  const rawCartons = raw.totalCartons !== undefined ? raw.totalCartons : existing?.totalCartons;
  const parsedCartons = rawCartons === null || rawCartons === undefined || rawCartons === "" ? null : Number(rawCartons);
  const totalCartons = Number.isFinite(parsedCartons) && parsedCartons >= 0 ? parsedCartons : null;

  const rawTotalQty = raw.totalQuantity !== undefined ? raw.totalQuantity : existing?.totalQuantity;
  const parsedTotalQty = rawTotalQty === null || rawTotalQty === undefined || rawTotalQty === "" ? null : Number(rawTotalQty);
  const totalQuantity = Number.isFinite(parsedTotalQty) && parsedTotalQty >= 0 ? parsedTotalQty : null;

  return {
    id,
    kind,
    name: String(raw.name ?? existing?.name ?? "Mục theo dõi").trim().slice(0, 160) || "Mục theo dõi",
    status,
    amount,
    currency,
    billingCycle,
    cycleInterval,
    dueDate: cleanDateStr(raw.dueDate ?? existing?.dueDate),
    remindDaysBefore,
    vendor: String(raw.vendor ?? existing?.vendor ?? "").trim().slice(0, 140),
    docCode: String(raw.docCode ?? existing?.docCode ?? "").trim().slice(0, 80),
    deliveryLocation,
    totalCartons,
    totalQuantity,
    lineItems,
    notes: String(raw.notes ?? existing?.notes ?? "").trim().slice(0, 2400),
    color: String(raw.color ?? existing?.color ?? "").trim().slice(0, 24),
    syncCalendar,
    calendarEventId,
    calendarEtag,
    calendarUpdatedAt,
    calendarSyncStatus,
    createdAt: existing?.createdAt || raw.createdAt || nowIso,
    updatedAt: nowIso
  };
}

export async function getTrackerItems(email, env) {
  if (!email || !env?.AUTH_SESSIONS) return [];
  try {
    const raw = await env.AUTH_SESSIONS.get(kvKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
    return list.filter((x) => x && typeof x === "object" && x.id);
  } catch {
    return [];
  }
}

export async function saveTrackerItems(email, items, env) {
  if (!email || !env?.AUTH_SESSIONS) return false;
  await env.AUTH_SESSIONS.put(
    kvKey(email),
    JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      items
    })
  );
  return true;
}
