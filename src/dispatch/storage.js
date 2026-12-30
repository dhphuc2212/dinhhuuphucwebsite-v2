const MAX_SLIPS_PER_USER = 500;
const MAX_CUSTOMERS_PER_USER = 2000;

export const OPTIONAL_COLUMN_KEYS = [
  "packKg",
  "qtyBags",
  "totalKg",
  "unitPrice",
  "discountPct",
  "discountedPrice",
  "lineTotal",
  "note"
];

export const PRICING_COLUMN_KEYS = ["unitPrice", "discountPct", "discountedPrice", "lineTotal"];

export function normalizeVisibleCols(raw, fallbackShowPricing = true) {
  const showPrice = Boolean(fallbackShowPricing);
  const base = {
    packKg: true,
    qtyBags: true,
    totalKg: true,
    unitPrice: showPrice,
    discountPct: showPrice,
    discountedPrice: showPrice,
    lineTotal: showPrice,
    note: true
  };
  if (!raw || typeof raw !== "object") return base;
  const out = {};
  for (const k of OPTIONAL_COLUMN_KEYS) {
    out[k] = raw[k] !== undefined ? Boolean(raw[k]) : base[k];
  }
  return out;
}

export function hasAnyPricingCol(visibleCols = {}) {
  return PRICING_COLUMN_KEYS.some((k) => Boolean(visibleCols[k]));
}

export function normalizeDispatchItem(raw = {}) {
  const packKg = Math.max(0, Number(raw.packKg) || 0);
  const qtyBags = Math.max(0, Number(raw.qtyBags) || 0);
  const unitPrice = Math.max(0, Number(raw.unitPrice) || 0);
  const discountPct = Math.min(100, Math.max(0, Number(raw.discountPct) || 0));
  const totalKg = Math.round(packKg * qtyBags * 1000) / 1000;
  const discountedPrice = Math.round(unitPrice * (1 - discountPct / 100));
  const lineTotal = Math.round(discountedPrice * qtyBags);

  return {
    code: String(raw.code || "").trim().slice(0, 60),
    name: String(raw.name || "").trim().slice(0, 180),
    packKg,
    qtyBags,
    totalKg,
    unitPrice,
    discountPct,
    discountedPrice,
    lineTotal,
    note: String(raw.note || "").trim().slice(0, 300)
  };
}

export function normalizeDispatchSlip(raw = {}, existing = null) {
  const nowIso = new Date().toISOString();
  const id =
    String(raw.id || existing?.id || "").trim() ||
    `pxk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const items = Array.isArray(raw.items)
    ? raw.items
        .map((it) => normalizeDispatchItem(it))
        .filter((it) => it.name && it.qtyBags > 0)
        .slice(0, 120)
    : Array.isArray(existing?.items)
    ? existing.items
    : [];

  const totalBags = items.reduce((s, it) => s + (Number(it.qtyBags) || 0), 0);
  const totalKg = Math.round(items.reduce((s, it) => s + (Number(it.totalKg) || 0), 0) * 1000) / 1000;
  const totalAmount = items.reduce((s, it) => s + (Number(it.lineTotal) || 0), 0);

  const fallbackPricing =
    raw.showPricing !== undefined ? Boolean(raw.showPricing) : Boolean(existing?.showPricing ?? true);
  const visibleCols = normalizeVisibleCols(raw.visibleCols || existing?.visibleCols, fallbackPricing);
  const showPricing = hasAnyPricingCol(visibleCols);

  return {
    id,
    warehouse:
      String(raw.warehouse || existing?.warehouse || "Tại kho hàng TP. Hồ Chí Minh")
        .trim()
        .slice(0, 120) || "Tại kho hàng TP. Hồ Chí Minh",
    customerName: String(raw.customerName ?? existing?.customerName ?? "").trim().slice(0, 180),
    receiverName: String(raw.receiverName ?? existing?.receiverName ?? "").trim().slice(0, 180),
    address: String(raw.address ?? existing?.address ?? "").trim().slice(0, 320),
    deliveryDate: String(raw.deliveryDate ?? existing?.deliveryDate ?? "").trim().slice(0, 20),
    receiveDate: String(raw.receiveDate ?? existing?.receiveDate ?? "").trim().slice(0, 20),
    phone: String(raw.phone ?? existing?.phone ?? "").trim().slice(0, 40),
    generalNote: String(raw.generalNote ?? existing?.generalNote ?? "").trim().slice(0, 500),
    showPricing,
    visibleCols,
    customerDiscount: Math.min(100, Math.max(0, Number(raw.customerDiscount ?? existing?.customerDiscount ?? 0) || 0)),
    items,
    totals: {
      itemCount: items.length,
      totalBags,
      totalKg,
      totalAmount
    },
    createdAt: existing?.createdAt || raw.createdAt || nowIso,
    updatedAt: nowIso
  };
}

export function normalizeDispatchDefaults(raw = {}) {
  const visibleCols = normalizeVisibleCols(raw.visibleCols, raw.showPricing !== undefined ? raw.showPricing : true);
  return {
    warehouse:
      String(raw.warehouse || "Tại kho hàng TP. Hồ Chí Minh")
        .trim()
        .slice(0, 120) || "Tại kho hàng TP. Hồ Chí Minh",
    visibleCols,
    customerDiscount: Math.min(100, Math.max(0, Number(raw.customerDiscount) || 0)),
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

export function normalizeCustomerEntry(raw = {}) {
  return {
    id:
      String(raw.id || "").trim() ||
      `cust_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    name: String(raw.name || "").trim().slice(0, 180),
    discountPct: Math.min(100, Math.max(0, Number(raw.discountPct) || 0)),
    receiverName: String(raw.receiverName || "").trim().slice(0, 180),
    address: String(raw.address || "").trim().slice(0, 320),
    phone: String(raw.phone || "").trim().slice(0, 40)
  };
}

export async function getDispatchSlips(email, env) {
  if (!email || !env?.AUTH_SESSIONS) return [];
  try {
    const raw = await env.AUTH_SESSIONS.get(`dispatch_slips:${email}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveDispatchSlips(email, list, env) {
  if (!email || !env?.AUTH_SESSIONS) return;
  const trimmed = (Array.isArray(list) ? list : []).slice(0, MAX_SLIPS_PER_USER);
  await env.AUTH_SESSIONS.put(`dispatch_slips:${email}`, JSON.stringify(trimmed));
}

export async function getDispatchCustomers(email, env) {
  if (!email || !env?.AUTH_SESSIONS) return [];
  try {
    const raw = await env.AUTH_SESSIONS.get(`dispatch_customers:${email}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveDispatchCustomers(email, list, env) {
  if (!email || !env?.AUTH_SESSIONS) return [];
  const trimmed = (Array.isArray(list) ? list : [])
    .map((c) => normalizeCustomerEntry(c))
    .filter((c) => c.name)
    .slice(0, MAX_CUSTOMERS_PER_USER);
  await env.AUTH_SESSIONS.put(`dispatch_customers:${email}`, JSON.stringify(trimmed));
  return trimmed;
}

export async function getDispatchDefaults(email, env) {
  if (!email || !env?.AUTH_SESSIONS) return null;
  try {
    const raw = await env.AUTH_SESSIONS.get(`dispatch_defaults:${email}`);
    return raw ? normalizeDispatchDefaults(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export async function saveDispatchDefaults(email, rawDefaults, env) {
  if (!email || !env?.AUTH_SESSIONS) return null;
  const normalized = normalizeDispatchDefaults({
    ...rawDefaults,
    updatedAt: new Date().toISOString()
  });
  await env.AUTH_SESSIONS.put(`dispatch_defaults:${email}`, JSON.stringify(normalized));
  return normalized;
}
