window.CalendarApi = (function () {
  let sessionId = localStorage.getItem("dhp_gcal_sid") || "";
  let accessToken = "";
  let accessTokenExpiresAtMs = 0;
  let userEmail = localStorage.getItem("dhp_gcal_email") || "";
  let userName = localStorage.getItem("dhp_gcal_name") || "";
  let userPicture = localStorage.getItem("dhp_gcal_pic") || "";
  let userProfile = { birthday: "", phone: "", gender: "", bio: "" };
  let expiresAtMs = Number(localStorage.getItem("dhp_gcal_exp") || "0") || 0;
  let hasDriveScope = localStorage.getItem("dhp_gcal_drive") === "1";
  let isAdmin = localStorage.getItem("dhp_gcal_admin") === "1";
  let hostVaultReady = localStorage.getItem("dhp_gcal_host_ready") === "1";
  let refreshTimer = null;
  let ongoingRefreshPromise = null;

  function persistCache() {
    try {
      if (sessionId) localStorage.setItem("dhp_gcal_sid", sessionId);
      else localStorage.removeItem("dhp_gcal_sid");

      if (userEmail) localStorage.setItem("dhp_gcal_email", userEmail);
      else localStorage.removeItem("dhp_gcal_email");

      if (userName) localStorage.setItem("dhp_gcal_name", userName);
      else localStorage.removeItem("dhp_gcal_name");

      if (userPicture) localStorage.setItem("dhp_gcal_pic", userPicture);
      else localStorage.removeItem("dhp_gcal_pic");

      if (expiresAtMs) localStorage.setItem("dhp_gcal_exp", String(expiresAtMs));
      else localStorage.removeItem("dhp_gcal_exp");

      if (hasDriveScope) localStorage.setItem("dhp_gcal_drive", "1");
      else localStorage.removeItem("dhp_gcal_drive");

      if (isAdmin) localStorage.setItem("dhp_gcal_admin", "1");
      else localStorage.removeItem("dhp_gcal_admin");

      if (hostVaultReady) localStorage.setItem("dhp_gcal_host_ready", "1");
      else localStorage.removeItem("dhp_gcal_host_ready");
    } catch {}
  }

  function getAuthState() {
    return {
      sessionId,
      accessToken,
      accessTokenExpiresAtMs,
      userEmail,
      userName,
      userPicture,
      userProfile,
      expiresAtMs,
      hasDriveScope,
      isAdmin,
      hostVaultReady,
      isLoggedIn: Boolean(accessToken || (sessionId && expiresAtMs > Date.now()))
    };
  }

  function setUserProfile(nextProfile) {
    userProfile = { ...userProfile, ...(nextProfile || {}) };
  }

  function scheduleAutoRefresh(expiresInSec = 3500, onStateChange) {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    const delayMs = Math.max(15000, (Number(expiresInSec) - 120) * 1000);
    refreshTimer = setTimeout(() => {
      refreshSession({ onStateChange });
    }, delayMs);
  }

  const TERMINAL_AUTH_REASONS = new Set([
    "session_expired",
    "missing_refresh_token",
    "invalid_grant",
    "expired",
    "revoked"
  ]);

  async function refreshSession({ onStateChange, retryCount = 0 } = {}) {
    if (ongoingRefreshPromise) return ongoingRefreshPromise;

    ongoingRefreshPromise = (async () => {
      try {
        sessionId = localStorage.getItem("dhp_gcal_sid") || sessionId;
        const headers = {};
        if (sessionId) headers["X-Session-Id"] = sessionId;

        const res = await fetch("/api/auth/refresh", {
          credentials: "include",
          cache: "no-store",
          headers
        });
        if (!res.ok) return null;
        const data = await res.json();

        if (data.authenticated && data.accessToken) {
          accessToken = data.accessToken;
          const expiresInSec = Math.max(60, Number(data.expiresIn) || 3600);
          accessTokenExpiresAtMs = Date.now() + expiresInSec * 1000;
          userEmail = data.email || userEmail || "Tài khoản Google";
          userName = data.name || userName || "";
          userPicture = data.picture || userPicture || "";
          if (data.profile) userProfile = { ...userProfile, ...data.profile };
          expiresAtMs = Number(data.expiresAtMs) || 0;
          hasDriveScope = Boolean(data.hasDriveScope);
          isAdmin = Boolean(data.isAdmin);
          hostVaultReady = Boolean(data.hostVaultReady);
          persistCache();
          if (typeof onStateChange === "function") onStateChange(true);
          window.dispatchEvent(new CustomEvent("dhp:auth-updated", { detail: getAuthState() }));
          scheduleAutoRefresh(expiresInSec, onStateChange);
          return accessToken;
        }

        if (sessionId && data.reason === "session_not_found" && retryCount < 2) {
          ongoingRefreshPromise = null;
          await new Promise((r) => setTimeout(r, 1200));
          return refreshSession({ onStateChange, retryCount: retryCount + 1 });
        }

        if (TERMINAL_AUTH_REASONS.has(data.reason) || (data.reason === "session_not_found" && retryCount >= 2)) {
          clearAuth();
          if (typeof onStateChange === "function") onStateChange(false);
          window.dispatchEvent(new CustomEvent("dhp:auth-updated", { detail: getAuthState() }));
        }
      } catch {}
      return null;
    })();

    try {
      return await ongoingRefreshPromise;
    } finally {
      ongoingRefreshPromise = null;
    }
  }

  async function ensureValidAccessToken(forceRefresh = false, minTtlMs = 180000) {
    if (!forceRefresh && accessToken && accessTokenExpiresAtMs > Date.now() + minTtlMs) {
      return accessToken;
    }
    return await refreshSession();
  }

  function clearAuth() {
    if (refreshTimer) clearTimeout(refreshTimer);
    sessionId = "";
    accessToken = "";
    accessTokenExpiresAtMs = 0;
    userEmail = "";
    userName = "";
    userPicture = "";
    userProfile = { birthday: "", phone: "", gender: "", bio: "" };
    expiresAtMs = 0;
    hasDriveScope = false;
    isAdmin = false;
    hostVaultReady = false;
    persistCache();
  }

  function login(remember60 = true, returnTab = "") {
    const qs = new URLSearchParams({ remember60: remember60 ? "1" : "0" });
    if (returnTab) qs.set("return_tab", returnTab);
    window.location.assign(`/api/auth/google/start?${qs.toString()}`);
  }

  function loginForQuickDrop(remember60 = true) {
    login(remember60, "quickdrop");
  }

  function connectHostDriveVault(returnTab = "quickdrop") {
    const qs = new URLSearchParams({
      remember60: "1",
      host_vault: "1",
      consent: "1",
      return_tab: returnTab || "quickdrop"
    });
    window.location.assign(`/api/auth/google/start?${qs.toString()}`);
  }

  function loginWithDrive(remember60 = true, returnToolCat = "drive") {
    const qs = new URLSearchParams({
      remember60: remember60 ? "1" : "0",
      extra: "drive",
      return_tab: "tools",
      return_tool_cat: returnToolCat || "drive"
    });
    window.location.assign(`/api/auth/google/start?${qs.toString()}`);
  }

  async function logout() {
    const oldSid = sessionId;
    clearAuth();
    window.dispatchEvent(new CustomEvent("dhp:auth-updated", { detail: getAuthState() }));
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: oldSid ? { "X-Session-Id": oldSid } : {}
      });
    } catch {}
  }

  function handleRedirectParams(notify) {
    if (window.location.hash && window.location.hash.includes("gcal_sid=")) {
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const newSid = hashParams.get("gcal_sid");
      if (newSid) {
        sessionId = newSid;
        userEmail = hashParams.get("gcal_email") || "";
        userName = hashParams.get("gcal_name") || "";
        userPicture = hashParams.get("gcal_pic") || "";
        expiresAtMs = Number(hashParams.get("gcal_exp") || "0") || 0;
        hasDriveScope = hashParams.get("gcal_drive") === "1";
        isAdmin = hashParams.get("gcal_admin") === "1";
        hostVaultReady = hashParams.get("gcal_host_ready") === "1";
        persistCache();
      }
    }

    const params = new URLSearchParams(window.location.search);
    const returnTab = params.get("tab");
    const returnToolCat = params.get("tool_cat");
    if (returnTab) {
      try {
        sessionStorage.setItem("dhp_pending_tab", returnTab);
        if (returnToolCat) sessionStorage.setItem("dhp_pending_tool_cat", returnToolCat);
      } catch {}
    }

    if (params.get("gcal_ok") === "1") {
      const isDriveOk = params.get("drive_ok") === "1";
      const isHostVaultOk = params.get("host_vault_ok") === "1";
      window.history.replaceState({}, "", window.location.pathname + (returnTab ? `#${returnTab}` : ""));
      if (notify) {
        notify(
          isHostVaultOk
            ? "✅ Đã kết nối Kho Google Drive trung tâm cho toàn bộ website!"
            : isDriveOk
            ? `Đã cấp quyền Google Drive cho ${userName || userEmail || "bạn"}! Bạn có thể bắt đầu sao chép ngay.`
            : `Xin chào ${userName || userEmail || "bạn"}! Đã kết nối Google.`
        );
      }
    } else if (params.get("gcal_error")) {
      window.history.replaceState({}, "", window.location.pathname + (returnTab ? `#${returnTab}` : ""));
      if (notify) notify("Đăng nhập Google không thành công: " + params.get("gcal_error"));
    }
  }

  async function googleApiFetch(url, options = {}) {
    const token = await ensureValidAccessToken(false);
    if (!token) return { status: 401, ok: false, json: async () => ({}) };

    const makeReq = (tk) =>
      fetch(url, {
        ...options,
        headers: {
          ...(options.headers || {}),
          Authorization: `Bearer ${tk}`
        }
      });

    let res = await makeReq(token);
    if (res.status === 401) {
      const refreshed = await ensureValidAccessToken(true);
      if (refreshed) res = await makeReq(refreshed);
    }
    return res;
  }

  async function fetchEventsForDate(dateStr) {
    const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
    url.searchParams.set("timeMin", `${dateStr}T00:00:00+07:00`);
    url.searchParams.set("timeMax", `${dateStr}T23:59:59+07:00`);
    url.searchParams.set("maxResults", "50");
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");

    const res = await googleApiFetch(url.toString());
    if (!res.ok) return { ok: false, status: res.status, items: [] };
    const data = await res.json();
    return { ok: true, items: data.items || [] };
  }

  async function insertEvent(payload) {
    const res = await googleApiFetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { ok: false, error: err?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true, data: await res.json() };
  }

  async function patchEvent(eventId, payload) {
    const endpoint = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`;
    const res = await googleApiFetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return null;
    return await res.json();
  }

  async function removeEvent(eventId) {
    const endpoint = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`;
    const res = await googleApiFetch(endpoint, { method: "DELETE" });
    if (res.status === 204 || res.ok) return { ok: true };
    const err = await res.json().catch(() => ({}));
    return { ok: false, status: res.status, error: err?.error?.message || "" };
  }

  return {
    getAuthState,
    setUserProfile,
    refreshSession,
    ensureValidAccessToken,
    login,
    loginForQuickDrop,
    connectHostDriveVault,
    loginWithDrive,
    logout,
    handleRedirectParams,
    googleApiFetch,
    fetchEventsForDate,
    insertEvent,
    patchEvent,
    removeEvent
  };
})();
