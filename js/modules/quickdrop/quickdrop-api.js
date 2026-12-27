window.DhpQuickDropApi = (function () {
  function list() {
    return window.DhpApi.request("/api/quickdrop", { method: "GET" });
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

  return {
    list,
    create,
    remove
  };
})();
