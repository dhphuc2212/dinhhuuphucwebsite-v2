window.SecondBrainApi = (function () {
  async function listItems() {
    return window.DhpApi.request("/api/brain");
  }

  async function ingestItem(payload) {
    return window.DhpApi.request("/api/brain", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  async function saveManual(payload) {
    return ingestItem(payload);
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

  return { listItems, ingestItem, saveManual, askBrain, deleteItem };
})();
