window.DhpQuickDropApi = (function () {
  function list() {
    return window.DhpApi.request("/api/quickdrop", { method: "GET" });
  }

  function initUpload({ name, size, mimeType }) {
    return window.DhpApi.request("/api/quickdrop/upload-init", {
      method: "POST",
      body: JSON.stringify({
        name: name || "tep-quickdrop",
        size: Number(size) || 0,
        mimeType: mimeType || "application/octet-stream"
      })
    });
  }

  function create(payload) {
    return window.DhpApi.request("/api/quickdrop", {
      method: "POST",
      body: JSON.stringify(payload || {})
    });
  }

  function remove(id) {
    return window.DhpApi.request(`/api/quickdrop/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  function getFileUrl(itemId, download = false) {
    return `/api/quickdrop/file/${encodeURIComponent(itemId)}${download ? "?download=1" : ""}`;
  }

  return {
    list,
    initUpload,
    create,
    remove,
    getFileUrl
  };
})();
