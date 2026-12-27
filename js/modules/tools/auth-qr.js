window.DhpToolsAuthQr = (function () {
  const S = window.DhpToolsShared;
  const { esc, notify, ensureQrLib } = S;

  const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const TOTP_PERIOD_DEFAULT = 30;
  const LOCAL_TOTP_KEY = "dhp_totp_accounts_local_v1";
  const DRIVE_VAULT_FILENAME = "dhp_2fa_vault.json";

  let totpAccounts = [];
  let totpTickTimer = null;

  /* =========================================================
     4. 2FA TOTP (30S + GOOGLE DRIVE APPDATA AES-GCM) & QR CODE
     ========================================================= */
  function base32Decode(secretStr) {
    const clean = String(secretStr || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
    let bits = "";
    for (const ch of clean) {
      const idx = BASE32_ALPHABET.indexOf(ch);
      if (idx >= 0) bits += idx.toString(2).padStart(5, "0");
    }
    const bytes = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) {
      bytes.push(parseInt(bits.slice(i, i + 8), 2));
    }
    return new Uint8Array(bytes);
  }

  function parseOtpAuthOrSecret(rawInput, issuerInput) {
    const trim = String(rawInput || "").trim();
    let secret = trim;
    let label = (issuerInput || "").trim();
    let period = TOTP_PERIOD_DEFAULT;

    if (trim.toLowerCase().startsWith("otpauth://")) {
      try {
        const u = new URL(trim);
        const secParam = u.searchParams.get("secret");
        if (secParam) secret = secParam;
        const perParam = Number(u.searchParams.get("period"));
        if (perParam === 30 || perParam === 60) period = perParam;
        if (!label) {
          const rawPath = decodeURIComponent(u.pathname || "").replace(/^\/+/, "");
          label = u.searchParams.get("issuer") || rawPath || "Tài khoản 2FA";
        }
      } catch {}
    }

    return {
      id: "totp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      label: label || "Tài khoản 2FA",
      secret: secret.toUpperCase().replace(/[^A-Z2-7]/g, ""),
      period
    };
  }

  async function generateTotpToken(secret, period = TOTP_PERIOD_DEFAULT, digits = 6) {
    const keyBytes = base32Decode(secret);
    if (!keyBytes.length) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const step = period === 60 ? 60 : TOTP_PERIOD_DEFAULT;
    const counter = Math.floor(nowSec / step);
    const remaining = step - (nowSec % step);

    const buf = new ArrayBuffer(8);
    const view = new DataView(buf);
    view.setUint32(0, Math.floor(counter / 0x100000000), false);
    view.setUint32(4, counter >>> 0, false);

    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "HMAC", hash: { name: "SHA-1" } },
      false,
      ["sign"]
    );
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, buf));
    const offset = sig[sig.length - 1] & 0x0f;
    const bin =
      ((sig[offset] & 0x7f) << 24) |
      ((sig[offset + 1] & 0xff) << 16) |
      ((sig[offset + 2] & 0xff) << 8) |
      (sig[offset + 3] & 0xff);

    const code = String(bin % 10 ** digits).padStart(digits, "0");
    return { code, remaining, step };
  }

  function saveLocalTotp() {
    try {
      localStorage.setItem(LOCAL_TOTP_KEY, JSON.stringify(totpAccounts));
    } catch {}
  }

  function loadLocalTotp() {
    try {
      const raw = localStorage.getItem(LOCAL_TOTP_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      totpAccounts = Array.isArray(arr) ? arr : [];
    } catch {
      totpAccounts = [];
    }
  }

  async function renderTotpVault({ forceRebuild = true } = {}) {
    const wrap = document.getElementById("totpVaultContainer");
    if (!wrap) return;
    if (!totpAccounts.length) {
      wrap.innerHTML = `<div class="calendar-empty-state" style="grid-column:1/-1;">Chưa có tài khoản 2FA nào trong danh sách. Hãy nhập Secret Key ở trên và bấm <strong>+ Thêm vào danh sách</strong>.</div>`;
      return;
    }

    const tokens = await Promise.all(
      totpAccounts.map(async (acc) => {
        const res = await generateTotpToken(acc.secret, acc.period || TOTP_PERIOD_DEFAULT, 6);
        const code = res ? res.code : "------";
        const rem = res ? res.remaining : 30;
        const step = res ? res.step : 30;
        const pct = Math.max(0, Math.min(100, (rem / step) * 100));
        return { acc, code, rem, step, pct };
      })
    );

    const existingCards = wrap.querySelectorAll(".totp-item-card");
    const canPatchInPlace =
      !forceRebuild &&
      existingCards.length === tokens.length &&
      tokens.every((t, i) => existingCards[i]?.dataset.totpId === t.acc.id);

    if (canPatchInPlace) {
      tokens.forEach((t, i) => {
        const card = existingCards[i];
        const codeEl = card.querySelector(".totp-code-big");
        const copyBtn = card.querySelector(".totp-copy-code-btn");
        const fillEl = card.querySelector(".totp-bar-fill");
        const remEl = card.querySelector(".totp-rem-sec");
        if (codeEl && codeEl.textContent !== t.code) codeEl.textContent = t.code;
        if (copyBtn) copyBtn.dataset.totpCode = t.code;
        if (fillEl) fillEl.style.width = `${t.pct}%`;
        if (remEl) remEl.textContent = `${t.rem}s`;
      });
      return;
    }

    wrap.innerHTML = tokens
      .map(
        ({ acc, code, rem, step, pct }) => `
          <div class="totp-item-card" data-totp-id="${esc(acc.id)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <strong style="font-size:0.92rem;">${esc(acc.label)}</strong>
              <button type="button" class="btn btn-outline btn-sm totp-del-btn" data-totp-id="${esc(acc.id)}" style="padding:2px 8px;font-size:0.72rem;">Xóa</button>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span class="totp-code-big">${code}</span>
              <button type="button" class="btn btn-primary btn-sm totp-copy-code-btn" data-totp-code="${code}">Copy</button>
            </div>
            <div class="totp-bar-track"><div class="totp-bar-fill" style="width:${pct}%;"></div></div>
            <div style="font-size:0.75rem;color:var(--text-secondary);">Làm mới sau <strong class="totp-rem-sec">${rem}s</strong> (Chu kỳ ${step}s)</div>
          </div>
        `
      )
      .join("");
  }

  function startTotpTicker() {
    if (totpTickTimer) clearInterval(totpTickTimer);
    renderTotpVault({ forceRebuild: true });
    totpTickTimer = setInterval(() => {
      if (!document.getElementById("totpVaultContainer")) {
        clearInterval(totpTickTimer);
        totpTickTimer = null;
        return;
      }
      if (currentCat === "auth") {
        renderTotpVault({ forceRebuild: false });
      }
    }, 1000);
  }

  async function deriveAesKeyFromPin(pin, saltBytes) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 120000, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptVaultPayload(accounts, pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKeyFromPin(pin, salt);
    const encoded = new TextEncoder().encode(JSON.stringify({ version: 1, accounts }));
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
    return JSON.stringify({
      v: 1,
      salt: Array.from(salt),
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(cipherBuf))
    });
  }

  async function decryptVaultPayload(rawText, pin) {
    const parsed = JSON.parse(rawText);
    const salt = new Uint8Array(parsed.salt || []);
    const iv = new Uint8Array(parsed.iv || []);
    const data = new Uint8Array(parsed.data || []);
    const key = await deriveAesKeyFromPin(pin, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    const obj = JSON.parse(new TextDecoder().decode(plainBuf));
    return Array.isArray(obj.accounts) ? obj.accounts : [];
  }

  function updateTotpDriveBadge() {
    const badge = document.getElementById("totpDriveStatusBadge");
    if (!badge) return;
    const auth = window.CalendarApi?.getAuthState?.();
    if (auth?.isLoggedIn) {
      badge.textContent = `☁️ Drive sẵn sàng (${auth.userEmail || "Google"})`;
      badge.classList.add("cloud");
    } else {
      badge.textContent = "💾 Chỉ lưu cục bộ (Chưa đăng nhập Google)";
      badge.classList.remove("cloud");
    }
  }

  async function findDriveVaultFile() {
    const q = encodeURIComponent(`name = '${DRIVE_VAULT_FILENAME}' and trashed = false`);
    const res = await window.CalendarApi.googleApiFetch(
      `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`
    );
    if (!res.ok) {
      throw new Error(res.status === 403 ? "Thiếu quyền lưu trên Google Drive — hãy đăng xuất rồi đăng nhập lại Google." : `HTTP ${res.status}`);
    }
    const json = await res.json();
    return json.files?.[0] || null;
  }

  async function saveTotpToGoogleDrive() {
    const auth = window.CalendarApi?.getAuthState?.();
    if (!auth?.isLoggedIn) {
      return notify("Hãy đăng nhập Google ở góc trên trước khi lưu lên Google Drive.");
    }
    const pin = (document.getElementById("totpMasterPinInput")?.value || "").trim();
    if (pin.length < 4) {
      return notify("Hãy nhập Master PIN (tối thiểu 4 ký tự) để mã hóa kho 2FA trước khi lưu lên Drive.");
    }

    try {
      const cipherJson = await encryptVaultPayload(totpAccounts, pin);
      const existing = await findDriveVaultFile();

      if (existing?.id) {
        const upRes = await window.CalendarApi.googleApiFetch(
          `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=media`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: cipherJson
          }
        );
        if (!upRes.ok) throw new Error("Cập nhật file trên Drive thất bại");
      } else {
        const boundary = "dhp_vault_boundary_" + Date.now();
        const metadata = JSON.stringify({ name: DRIVE_VAULT_FILENAME, parents: ["appDataFolder"] });
        const body =
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
          `--${boundary}\r\nContent-Type: application/json\r\n\r\n${cipherJson}\r\n--${boundary}--`;

        const createRes = await window.CalendarApi.googleApiFetch(
          "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
          {
            method: "POST",
            headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
            body
          }
        );
        if (!createRes.ok) throw new Error("Tạo file kho 2FA trên Drive thất bại");
      }

      notify("☁️ Đã mã hóa & lưu kho 2FA lên thư mục riêng tư Google Drive!");
    } catch (err) {
      notify("Lỗi lưu Drive: " + (err?.message || ""));
    }
  }

  async function loadTotpFromGoogleDrive() {
    const auth = window.CalendarApi?.getAuthState?.();
    if (!auth?.isLoggedIn) {
      return notify("Hãy đăng nhập Google ở góc trên trước khi tải từ Google Drive.");
    }
    const pin = (document.getElementById("totpMasterPinInput")?.value || "").trim();
    if (!pin) {
      return notify("Hãy nhập Master PIN đã dùng để mã hóa kho 2FA.");
    }

    try {
      const file = await findDriveVaultFile();
      if (!file?.id) {
        return notify("Chưa có file kho 2FA nào trên Google Drive của tài khoản này.");
      }
      const dlRes = await window.CalendarApi.googleApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`
      );
      if (!dlRes.ok) throw new Error("Không tải được nội dung file từ Drive");
      const rawText = await dlRes.text();
      const loaded = await decryptVaultPayload(rawText, pin);
      totpAccounts = loaded;
      saveLocalTotp();
      await renderTotpVault();
      notify(`☁️ Đã giải mã & tải ${totpAccounts.length} tài khoản 2FA từ Google Drive!`);
    } catch (err) {
      notify("Không thể giải mã/tải từ Drive (kiểm tra lại Master PIN hoặc quyền Drive): " + (err?.message || ""));
    }
  }

  // Tạo mã QR trực tiếp trên Canvas (hỗ trợ đầy đủ tiếng Việt UTF-8, nạp đa CDN fallback)
  async function generateQrCanvas() {
    const text = (document.getElementById("qrTextInput")?.value || "").trim();
    const wrap = document.getElementById("qrCanvasPreview");
    const dlLink = document.getElementById("qrDownloadLink");
    if (!wrap) return;
    if (!text) return notify("Hãy nhập nội dung hoặc đường link để tạo mã QR.");

    try {
      const qrProvider = await ensureQrLib();
      wrap.innerHTML = "";
      const cv = document.createElement("canvas");

      if (qrProvider.kind === "qrcode-generator") {
        const utf8Bytes = new TextEncoder().encode(text);
        const binaryStr = Array.from(utf8Bytes, (b) => String.fromCharCode(b)).join("");
        const qr = qrProvider.lib(0, "M");
        qr.addData(binaryStr, "Byte");
        qr.make();

        const moduleCount = qr.getModuleCount();
        const quietZone = 4;
        const targetSize = 240;
        const cellSize = Math.max(2, Math.floor(targetSize / (moduleCount + quietZone * 2)));
        const actualSize = cellSize * (moduleCount + quietZone * 2);

        cv.width = actualSize;
        cv.height = actualSize;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, actualSize, actualSize);
        ctx.fillStyle = "#111827";

        for (let r = 0; r < moduleCount; r++) {
          for (let c = 0; c < moduleCount; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect((c + quietZone) * cellSize, (r + quietZone) * cellSize, cellSize, cellSize);
            }
          }
        }
      } else {
        new qrProvider.lib({
          element: cv,
          value: text,
          size: 240,
          padding: 16,
          level: "M",
          background: "#ffffff",
          foreground: "#111827"
        });
      }

      cv.style.borderRadius = "12px";
      cv.style.background = "#ffffff";
      cv.style.maxWidth = "100%";
      cv.style.height = "auto";
      wrap.appendChild(cv);

      if (dlLink) {
        dlLink.href = cv.toDataURL("image/png");
        dlLink.classList.remove("hidden");
      }
      notify("Đã tạo mã QR thành công!");
    } catch (err) {
      notify("Không tạo được mã QR: " + (err?.message || "kiểm tra lại kết nối mạng hoặc độ dài nội dung."));
    }
  }


  function bindEvents() {
    // 2FA TOTP & QR events
    document.getElementById("totpAddAccountBtn")?.addEventListener("click", async () => {
      const issuer = document.getElementById("totpIssuerInput")?.value || "";
      const secretField = document.getElementById("totpSecretField");
      const rawSec = secretField?.value || "";
      const parsed = parseOtpAuthOrSecret(rawSec, issuer);
      if (!parsed.secret || parsed.secret.length < 8) {
        return notify("Secret Key Base32 không hợp lệ (chỉ gồm chữ cái A-Z và số 2-7).");
      }
      totpAccounts.push(parsed);
      saveLocalTotp();
      if (secretField) secretField.value = "";
      await renderTotpVault();
      notify(`Đã thêm tài khoản 2FA: ${parsed.label}`);
    });

    document.getElementById("totpVaultContainer")?.addEventListener("click", async (e) => {
      const copyBtn = e.target.closest(".totp-copy-code-btn");
      if (copyBtn) {
        const code = copyBtn.dataset.totpCode || "";
        if (/^\d{6}$/.test(code)) {
          try {
            await navigator.clipboard.writeText(code);
            notify(`Đã sao chép mã 2FA: ${code}`);
          } catch {}
        }
        return;
      }

      const delBtn = e.target.closest(".totp-del-btn");
      if (delBtn) {
        const id = delBtn.dataset.totpId;
        totpAccounts = totpAccounts.filter((x) => x.id !== id);
        saveLocalTotp();
        await renderTotpVault();
        notify("Đã xóa tài khoản 2FA khỏi danh sách.");
      }
    });

    document.getElementById("totpSyncSaveDriveBtn")?.addEventListener("click", saveTotpToGoogleDrive);
    document.getElementById("totpSyncLoadDriveBtn")?.addEventListener("click", loadTotpFromGoogleDrive);
    document.getElementById("qrMakeBtn")?.addEventListener("click", generateQrCanvas);

  }

  return {
    loadLocalTotp,
    renderTotpVault,
    startTotpTicker,
    updateTotpDriveBadge,
    bindEvents
  };
})();
