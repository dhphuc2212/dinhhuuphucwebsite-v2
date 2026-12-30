window.DhpDispatchData = (function () {
  const COMPANY_INFO = {
    name: "CÔNG TY CỔ PHẦN NÔNG NGHIỆP GẠO HỮU CƠ TD SÓC TRĂNG",
    address: "Số 68, Ấp Kinh Mới, Xã An Ninh, Thành phố Cần Thơ",
    phone: "0782833839 - 0799608686",
    web: "gaoongdu.vn",
    logoUrl: "/assets/logo-gaoongdu.png?v=2"
  };

  const DEFAULT_WAREHOUSE = "Tại kho hàng TP. Hồ Chí Minh";

  const WAREHOUSE_OPTIONS = [
    "Tại kho hàng TP. Hồ Chí Minh",
    "Tại kho hàng Hà Nội",
    "Tại kho hàng Phú Quốc",
    "Tại kho hàng Kinh Mới"
  ];

  // 12 sản phẩm mặc định trích xuất chuẩn từ Phiếu xuất kho mẫu
  const DEFAULT_PRODUCTS = [
    { code: "ST25-HC-1KG", name: "Gạo ST25 Hữu Cơ 1kg", packKg: 1, unitPrice: 72000 },
    { code: "ST25-HC-5KG", name: "Gạo ST25 Hữu Cơ 5kg", packKg: 5, unitPrice: 360000 },
    { code: "ST25-TDX-1KG", name: "Gạo ST25 TD Xanh 1kg", packKg: 1, unitPrice: 52000 },
    { code: "ST25-TDX-5KG", name: "Gạo ST25 TD Xanh 5kg", packKg: 5, unitPrice: 260000 },
    { code: "TAM-ST25-2KG", name: "Gạo Tấm Thơm ST25 Hữu Cơ 2kg", packKg: 2, unitPrice: 82000 },
    { code: "LAI-THOM-1KG", name: "Gạo Lài Thơm 1kg", packKg: 1, unitPrice: 35500 },
    { code: "LAI-THOM-5KG", name: "Gạo Lài Thơm 5kg", packKg: 5, unitPrice: 177500 },
    { code: "LUT-DO-1KG", name: "Gạo Lứt Dâu Tây Đỏ 1kg", packKg: 1, unitPrice: 112000 },
    { code: "LUT-TIM-1KG", name: "Gạo Lứt Dâu Tây Tím 1kg", packKg: 1, unitPrice: 112000 },
    { code: "NEP-SEU-1KG", name: "Gạo Nếp Sếu Đầu Đỏ", packKg: 1, unitPrice: 112000 },
    { code: "NEP-SC-1KG", name: "Gạo Nếp Chim Sâm Cầm", packKg: 1, unitPrice: 112000 },
    { code: "SUMO-1KG", name: "Gạo Sumo", packKg: 1, unitPrice: 112000 }
  ];

  function getDefaultUnitPrice(codeOrName = "") {
    const key = String(codeOrName || "").trim();
    if (!key) return null;
    const found = DEFAULT_PRODUCTS.find((p) => p.code === key || p.name === key);
    return found ? found.unitPrice : null;
  }

  // Sẵn sàng nạp danh sách khách hàng & % chiết khấu chuẩn từ file của bạn
  const DEFAULT_CUSTOMERS = [];

  function normalizeSearch(str = "") {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatNumber(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return "";
    return num.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
  }

  function formatCurrency(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return "";
    return Math.round(num).toLocaleString("vi-VN");
  }

  function formatPercent(pct) {
    const num = Number(pct);
    if (!Number.isFinite(num) || num <= 0) return "0%";
    const clean = Math.round(num * 100) / 100;
    return `${clean}%`;
  }

  function formatDateDisplay(isoOrText = "") {
    const s = String(isoOrText || "").trim();
    if (!s) return "";
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return s;
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function calcItemMetrics(item = {}) {
    const packKg = Math.max(0, Number(item.packKg) || 0);
    const qtyBags = Math.max(0, Number(item.qtyBags) || 0);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const discountPct = Math.min(100, Math.max(0, Number(item.discountPct) || 0));
    const totalKg = Math.round(packKg * qtyBags * 1000) / 1000;
    const discountedPrice = Math.round(unitPrice * (1 - discountPct / 100));
    const lineTotal = Math.round(discountedPrice * qtyBags);

    return {
      ...item,
      packKg,
      qtyBags,
      unitPrice,
      discountPct,
      totalKg,
      discountedPrice,
      lineTotal
    };
  }

  function computeSlipTotals(items = []) {
    const filled = (items || []).map(calcItemMetrics).filter((it) => it.name && it.qtyBags > 0);
    const totalBags = filled.reduce((s, it) => s + it.qtyBags, 0);
    const totalKg = Math.round(filled.reduce((s, it) => s + it.totalKg, 0) * 1000) / 1000;
    const totalAmount = filled.reduce((s, it) => s + it.lineTotal, 0);
    return {
      filledItems: filled,
      itemCount: filled.length,
      totalBags,
      totalKg,
      totalAmount
    };
  }

  function sanitizeFilenamePart(str = "") {
    return normalizeSearch(str)
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 36);
  }

  const OPTIONAL_COLUMNS = [
    { key: "packKg", label: "Đóng gói (kg/túi)", headerHtml: "ĐÓNG GÓI<br/>(KG/1 TÚI)", headerExcel: "ĐÓNG GÓI\n(KG/1 TÚI)", weight: 12, minW: 10 },
    { key: "qtyBags", label: "Số lượng (gói)", headerHtml: "SỐ LƯỢNG<br/>(GÓI)", headerExcel: "SỐ LƯỢNG\n(GÓI)", weight: 12, minW: 10 },
    { key: "totalKg", label: "Số lượng (kg)", headerHtml: "SỐ LƯỢNG<br/>(KG)", headerExcel: "SỐ LƯỢNG\n(KG)", weight: 13, minW: 10 },
    { key: "unitPrice", label: "Đơn giá gốc", headerHtml: "ĐƠN GIÁ", headerExcel: "ĐƠN GIÁ", weight: 14, minW: 11, isPricing: true },
    { key: "discountPct", label: "Chiết khấu (%)", headerHtml: "CHIẾT<br/>KHẤU", headerExcel: "CHIẾT KHẤU", weight: 11, minW: 10, isPricing: true },
    { key: "discountedPrice", label: "Giá sau CK", headerHtml: "GIÁ SAU<br/>CHIẾT KHẤU", headerExcel: "GIÁ SAU\nCHIẾT KHẤU", weight: 15, minW: 12, isPricing: true },
    { key: "lineTotal", label: "Thành tiền", headerHtml: "THÀNH TIỀN", headerExcel: "THÀNH TIỀN", weight: 17, minW: 13, isPricing: true },
    { key: "note", label: "Ghi chú", headerHtml: "GHI CHÚ", headerExcel: "GHI CHÚ", weight: 20, minW: 14 }
  ];

  const DEFAULT_VISIBLE_COLS = {
    packKg: true,
    qtyBags: true,
    totalKg: true,
    unitPrice: true,
    discountPct: true,
    discountedPrice: true,
    lineTotal: true,
    note: true
  };

  function normalizeVisibleCols(raw, fallbackShowPricing = true) {
    const showPrice = Boolean(fallbackShowPricing);
    const out = {};
    for (const col of OPTIONAL_COLUMNS) {
      const defVal = col.isPricing ? showPrice : true;
      out[col.key] = raw && typeof raw === "object" && raw[col.key] !== undefined ? Boolean(raw[col.key]) : defVal;
    }
    return out;
  }

  function hasAnyPricingCol(visibleCols = {}) {
    return OPTIONAL_COLUMNS.some((c) => c.isPricing && Boolean(visibleCols[c.key]));
  }

  function buildExportFilename(slip, ext) {
    const cust = sanitizeFilenamePart(slip?.customerName || "khach_le") || "khach_le";
    const dt = String(slip?.deliveryDate || todayIso()).replace(/[^0-9-]/g, "");
    return `Phieu_xuat_kho_${cust}_${dt}.${ext}`;
  }

  return {
    COMPANY_INFO,
    DEFAULT_WAREHOUSE,
    WAREHOUSE_OPTIONS,
    DEFAULT_PRODUCTS,
    DEFAULT_CUSTOMERS,
    getDefaultUnitPrice,
    OPTIONAL_COLUMNS,
    DEFAULT_VISIBLE_COLS,
    normalizeVisibleCols,
    hasAnyPricingCol,
    normalizeSearch,
    formatNumber,
    formatCurrency,
    formatPercent,
    formatDateDisplay,
    todayIso,
    calcItemMetrics,
    computeSlipTotals,
    buildExportFilename
  };
})();
