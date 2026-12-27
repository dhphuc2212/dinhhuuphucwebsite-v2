window.SecondBrainApi = (function () {
  async function checkHealth() {
    return window.DhpApi.request("/api/brain/health");
  }

  async function listItems() {
    return window.DhpApi.request("/api/brain");
  }

  async function getItem(id) {
    return window.DhpApi.request(`/api/brain/item/${encodeURIComponent(id)}`);
  }

  async function ingestItem(payload) {
    return window.DhpApi.request("/api/brain", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  async function saveManual(payload) {
    return ingestItem({ ...payload, skipAi: true, sourceType: "manual" });
  }

  async function updateItem(id, payload) {
    return window.DhpApi.request(`/api/brain/item/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  }

  async function askBrain(question, history = []) {
    return window.DhpApi.request("/api/brain/ask", {
      method: "POST",
      body: JSON.stringify({
        question,
        history,
        today: window.DhpUtils?.getTodayIso ? window.DhpUtils.getTodayIso() : "",
        timezone: window.DhpUtils?.getTimezone ? window.DhpUtils.getTimezone() : "Asia/Ho_Chi_Minh"
      })
    });
  }

  async function deleteItem(id) {
    return window.DhpApi.request(`/api/brain/item/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  return {
    checkHealth,
    listItems,
    getItem,
    ingestItem,
    saveManual,
    updateItem,
    askBrain,
    deleteItem
  };
})();
