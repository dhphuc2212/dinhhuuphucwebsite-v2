import { corsPreflight, jsonRes } from "../shared/http.js";
import { resolveUserEmail } from "../shared/session.js";
import {
  readUserJsonFromHostDrive,
  scheduleBackground,
  writeUserJsonToHostDrive
} from "../shared/host-drive.js";
import {
  getDispatchCustomers,
  getDispatchDefaults,
  getDispatchSlips,
  normalizeCustomerEntry,
  normalizeDispatchSlip,
  saveDispatchCustomers,
  saveDispatchDefaults,
  saveDispatchSlips
} from "./storage.js";

function scheduleSlipsDriveSync(ctx, email, slips, env) {
  scheduleBackground(
    ctx,
    writeUserJsonToHostDrive(
      email,
      "dispatch-slips",
      "slips.json",
      {
        version: 1,
        email,
        updatedAt: new Date().toISOString(),
        slips
      },
      env
    )
  );
}

function scheduleCustomersDriveSync(ctx, email, customers, env) {
  scheduleBackground(
    ctx,
    writeUserJsonToHostDrive(
      email,
      "dispatch-slips",
      "customers.json",
      {
        version: 1,
        email,
        updatedAt: new Date().toISOString(),
        customers
      },
      env
    )
  );
}

function scheduleDefaultsDriveSync(ctx, email, defaults, env) {
  scheduleBackground(
    ctx,
    writeUserJsonToHostDrive(
      email,
      "dispatch-slips",
      "defaults.json",
      {
        version: 1,
        email,
        updatedAt: new Date().toISOString(),
        defaults
      },
      env
    )
  );
}

export async function handleDispatchRoutes(pathname, request, env, ctx) {
  if (!pathname.startsWith("/api/dispatch")) return null;
  if (request.method === "OPTIONS") return corsPreflight();

  const email = await resolveUserEmail(request, env);
  if (!email) {
    return jsonRes(
      {
        authenticated: false,
        slips: [],
        customers: [],
        defaults: null,
        error: "Vui lòng đăng nhập Google để lưu và xem lại lịch sử Phiếu xuất kho."
      },
      200
    );
  }

  // GET /api/dispatch — list saved slips, saved customers, and user default slip settings
  if (pathname === "/api/dispatch" && request.method === "GET") {
    let slips = await getDispatchSlips(email, env);
    if (slips.length === 0) {
      const backup = await readUserJsonFromHostDrive(email, "dispatch-slips", "slips.json", env);
      if (Array.isArray(backup?.slips) && backup.slips.length > 0) {
        slips = backup.slips.map((s) => normalizeDispatchSlip(s));
        await saveDispatchSlips(email, slips, env);
      }
    }

    let customers = await getDispatchCustomers(email, env);
    if (customers.length === 0) {
      const custBackup = await readUserJsonFromHostDrive(email, "dispatch-slips", "customers.json", env);
      if (Array.isArray(custBackup?.customers) && custBackup.customers.length > 0) {
        customers = await saveDispatchCustomers(email, custBackup.customers, env);
      }
    }

    let defaults = await getDispatchDefaults(email, env);
    if (!defaults) {
      const defBackup = await readUserJsonFromHostDrive(email, "dispatch-slips", "defaults.json", env);
      if (defBackup?.defaults && typeof defBackup.defaults === "object") {
        defaults = await saveDispatchDefaults(email, defBackup.defaults, env);
      }
    }

    return jsonRes({
      authenticated: true,
      email,
      count: slips.length,
      slips,
      customers,
      defaults
    });
  }

  // POST /api/dispatch/defaults — save default columns, warehouse & discount for this Google account
  if (pathname === "/api/dispatch/defaults" && request.method === "POST") {
    try {
      const body = await request.json();
      const defaults = await saveDispatchDefaults(email, body || {}, env);
      scheduleDefaultsDriveSync(ctx, email, defaults, env);
      return jsonRes({ ok: true, defaults });
    } catch {
      return jsonRes({ ok: false, error: "Không thể lưu cấu hình mặc định lúc này." }, 500);
    }
  }

  // POST /api/dispatch — save new slip or update existing slip by id
  if (pathname === "/api/dispatch" && request.method === "POST") {
    try {
      const body = await request.json();
      const existingList = await getDispatchSlips(email, env);
      const existing = body.id ? existingList.find((s) => s.id === String(body.id)) : null;
      const slip = normalizeDispatchSlip(body, existing);

      if (!slip.items.length) {
        return jsonRes({ ok: false, error: "Phiếu xuất kho cần có ít nhất 1 sản phẩm có số lượng > 0." }, 400);
      }

      const nextList = existing
        ? [slip, ...existingList.filter((s) => s.id !== slip.id)]
        : [slip, ...existingList];

      await saveDispatchSlips(email, nextList, env);
      scheduleSlipsDriveSync(ctx, email, nextList, env);

      return jsonRes({ ok: true, slip, total: nextList.length });
    } catch {
      return jsonRes({ ok: false, error: "Không thể lưu Phiếu xuất kho lúc này." }, 500);
    }
  }

  // POST /api/dispatch/customers — save/merge customer discount list
  if (pathname === "/api/dispatch/customers" && request.method === "POST") {
    try {
      const body = await request.json();
      const existing = await getDispatchCustomers(email, env);

      let nextCustomers;
      if (Array.isArray(body.customers)) {
        nextCustomers = await saveDispatchCustomers(email, body.customers, env);
      } else if (body.customer && typeof body.customer === "object") {
        const entry = normalizeCustomerEntry(body.customer);
        if (!entry.name) {
          return jsonRes({ ok: false, error: "Tên khách hàng không được để trống." }, 400);
        }
        const keyLower = entry.name.toLowerCase();
        const filtered = existing.filter((c) => String(c.name || "").toLowerCase() !== keyLower);
        nextCustomers = await saveDispatchCustomers(email, [entry, ...filtered], env);
      } else {
        return jsonRes({ ok: false, error: "Dữ liệu khách hàng không hợp lệ." }, 400);
      }

      scheduleCustomersDriveSync(ctx, email, nextCustomers, env);
      return jsonRes({ ok: true, customers: nextCustomers, count: nextCustomers.length });
    } catch {
      return jsonRes({ ok: false, error: "Không thể lưu danh sách khách hàng." }, 500);
    }
  }

  // DELETE /api/dispatch/:id — remove a saved slip
  const idMatch = pathname.match(/^\/api\/dispatch\/([^/]+)$/);
  if (idMatch && request.method === "DELETE") {
    const id = decodeURIComponent(idMatch[1]);
    const existingList = await getDispatchSlips(email, env);
    if (!existingList.some((s) => s.id === id)) {
      return jsonRes({ ok: false, error: "Không tìm thấy phiếu cần xóa." }, 404);
    }
    const nextList = existingList.filter((s) => s.id !== id);
    await saveDispatchSlips(email, nextList, env);
    scheduleSlipsDriveSync(ctx, email, nextList, env);
    return jsonRes({ ok: true, id, count: nextList.length });
  }

  return jsonRes({ error: "Method Not Allowed" }, 405);
}
