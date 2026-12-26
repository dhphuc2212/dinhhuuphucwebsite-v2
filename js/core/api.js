window.DhpApi = (function () {
  function getSessionId() {
    try {
      return localStorage.getItem("dhp_gcal_sid") || "";
    } catch {
      return "";
    }
  }

  function getAuthHeaders(extra = {}) {
    const sid = getSessionId();
    return sid ? { ...extra, "X-Session-Id": sid } : { ...extra };
  }

  async function request(url, options = {}) {
    const headers = getAuthHeaders(options.headers || {});
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, {
      credentials: "include",
      cache: "no-store",
      ...options,
      headers
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { ok: false, error: text || `HTTP ${res.status}` };
    }
  }

  return { getSessionId, getAuthHeaders, request };
})();
