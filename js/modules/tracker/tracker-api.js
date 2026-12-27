window.DhpTrackerApi = (function () {
  async function list() {
    return window.DhpApi.request("/api/tracker");
  }

  async function create(payload) {
    return window.DhpApi.request("/api/tracker", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  async function createBatch(items) {
    return window.DhpApi.request("/api/tracker", {
      method: "POST",
      body: JSON.stringify({ items })
    });
  }

  async function update(id, payload) {
    return window.DhpApi.request(`/api/tracker/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  }

  async function remove(id) {
    return window.DhpApi.request(`/api/tracker/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  async function syncBatch(updates) {
    return window.DhpApi.request("/api/tracker/sync", {
      method: "POST",
      body: JSON.stringify({ updates })
    });
  }

  async function parsePo({ text = "", media = null, today = "" }) {
    return window.DhpApi.request("/api/tracker/parse-po", {
      method: "POST",
      body: JSON.stringify({ text, media, today })
    });
  }

  return {
    list,
    create,
    createBatch,
    update,
    remove,
    syncBatch,
    parsePo
  };
})();
