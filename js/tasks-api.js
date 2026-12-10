window.GoogleTasksApi = (function () {
  const Api = window.CalendarApi;
  const BASE = "https://tasks.googleapis.com/tasks/v1/lists/@default/tasks";

  function toDueRfc3339(dateStr) {
    const clean = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ""))
      ? String(dateStr)
      : window.CalendarHelpers.getTodayStr();
    return `${clean}T00:00:00.000Z`;
  }

  function extractDueDateStr(dueIso = "") {
    const m = String(dueIso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
  }

  async function fetchTasksForDate(selectedDateStr) {
    if (!Api?.googleApiFetch) {
      return { ok: false, status: 500, items: [] };
    }
    const url = new URL(BASE);
    url.searchParams.set("showCompleted", "true");
    url.searchParams.set("showHidden", "true");
    url.searchParams.set("maxResults", "100");

    const res = await Api.googleApiFetch(url.toString());
    if (!res.ok) {
      return { ok: false, status: res.status, items: [] };
    }

    const data = await res.json();
    const rawItems = Array.isArray(data.items) ? data.items : [];

    const filtered = rawItems.filter((t) => {
      if (!t || t.deleted) return false;
      const dueStr = extractDueDateStr(t.due);
      const isDone = t.status === "completed";

      if (dueStr === selectedDateStr) return true;
      if (!isDone && dueStr && dueStr < selectedDateStr) return true;
      if (!isDone && !dueStr && selectedDateStr >= window.CalendarHelpers.getTodayStr()) return true;

      return false;
    });

    return { ok: true, items: filtered };
  }

  async function createTask({ title, date, notes = "" }) {
    if (!Api?.googleApiFetch) {
      return { ok: false, error: "CalendarApi chưa sẵn sàng" };
    }
    const dueDate = date || window.CalendarHelpers.getTodayStr();
    const body = {
      title: String(title || "Công việc cần xử lý").trim(),
      notes: String(notes || "").trim(),
      due: toDueRfc3339(dueDate),
      status: "needsAction"
    };

    const res = await Api.googleApiFetch(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { ok: false, error: err?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true, data: await res.json() };
  }

  async function updateTask(taskId, { title, date, notes, completed }) {
    if (!Api?.googleApiFetch) return null;
    const endpoint = `${BASE}/${encodeURIComponent(taskId)}`;
    const patch = {};
    if (title !== undefined) patch.title = String(title || "").trim();
    if (notes !== undefined) patch.notes = String(notes || "").trim();
    if (date) patch.due = toDueRfc3339(date);
    if (typeof completed === "boolean") {
      patch.status = completed ? "completed" : "needsAction";
      patch.completed = completed ? new Date().toISOString() : null;
    }

    const res = await Api.googleApiFetch(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    });

    if (!res.ok) return null;
    return await res.json();
  }

  async function toggleTaskCompleted(taskId, completed) {
    return updateTask(taskId, { completed: Boolean(completed) });
  }

  async function deleteTask(taskId) {
    if (!Api?.googleApiFetch) return false;
    const endpoint = `${BASE}/${encodeURIComponent(taskId)}`;
    const res = await Api.googleApiFetch(endpoint, { method: "DELETE" });
    return res.status === 204 || res.ok;
  }

  async function clearCompletedTasks(taskIds = []) {
    let count = 0;
    for (const id of taskIds) {
      const ok = await deleteTask(id);
      if (ok) count++;
    }
    return count;
  }

  return {
    extractDueDateStr,
    fetchTasksForDate,
    createTask,
    updateTask,
    toggleTaskCompleted,
    deleteTask,
    clearCompletedTasks
  };
})();
