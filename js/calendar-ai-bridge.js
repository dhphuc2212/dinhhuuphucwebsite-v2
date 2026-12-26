window.CalendarAiBridge = (function () {
  const R = window.CalendarRenderer;

  function isTaskIntent(item = {}) {
    if (String(item.target || "").toLowerCase() === "task") return true;
    if (String(item.target || "").toLowerCase() === "event") return false;
    const text = `${item.title || ""} ${item.targetTitle || ""} ${item.description || ""}`.toLowerCase();
    const hasExplicitTime = Boolean(item.startTime && /^\d{1,2}:\d{2}$/.test(String(item.startTime).trim()));
    if (hasExplicitTime && /họp|gặp|call|lịch|hẹn/.test(text)) return false;
    return /báo cáo|file|làm|xử lý|gửi|kiểm tra|check|xuất|nhập|chuẩn bị|duyệt|chốt|sku|barcode|lấy hàng/.test(text);
  }

  function findBestMatch(events, targetTitle) {
    const candidates = (events || []).filter((ev) => ev.eventType !== "birthday");
    if (candidates.length === 0) return null;

    const kw = (targetTitle || "").toLowerCase().replace(/^✅\s*/, "").trim();
    if (!kw) return candidates[0];

    const exact = candidates.find((ev) =>
      (ev.summary || "").toLowerCase().replace(/^✅\s*/, "").includes(kw)
    );
    if (exact) return exact;

    const words = kw.split(/\s+/).filter((w) => w.length > 1);
    return (
      candidates.find((ev) => {
        const s = (ev.summary || "").toLowerCase();
        return words.some((w) => s.includes(w));
      }) || null
    );
  }

  async function executeAiAction(schedule, ctx) {
    if (!schedule || typeof schedule !== "object") {
      return { ok: false, message: "Dữ liệu không hợp lệ." };
    }
    const action = (schedule.action || "create").toLowerCase();
    const useTask = isTaskIntent(schedule);

    if (useTask && ctx.taskActions) {
      if (action === "create") {
        const ok = await ctx.taskActions.createTaskItem({
          title: schedule.title || "Việc cần xử lý",
          date: schedule.date || ctx.getSelectedDate(),
          notes: schedule.description || "",
          category: schedule.category || "Công Việc"
        });
        return { ok, message: ok ? "Đã thêm vào Google Tasks" : "Không thể thêm Task" };
      }

      const taskSearchDate = schedule.targetDate || schedule.date || ctx.getSelectedDate();
      if (ctx.getSelectedDate() !== taskSearchDate) {
        await ctx.selectAndLoadDate(taskSearchDate);
      } else if ((ctx.getCachedTasks ? ctx.getCachedTasks() : []).length === 0) {
        await ctx.loadEvents();
      }

      const tasks = ctx.getCachedTasks ? ctx.getCachedTasks() : [];
      const matchedTask = findBestMatch(
        tasks.map((t) => ({ ...t, summary: t.title })),
        schedule.targetTitle || schedule.title
      );

      if (!matchedTask) {
        ctx.notify("Không tìm thấy Task phù hợp để thực hiện thao tác.");
        return { ok: false, message: "Không tìm thấy Task khớp tên" };
      }

      if (action === "update") {
        const ok = await ctx.taskActions.updateTaskItem(matchedTask.id, {
          title: schedule.title || matchedTask.title,
          date: schedule.date || undefined,
          notes: schedule.description !== undefined ? schedule.description : matchedTask.notes || ""
        });
        return { ok, message: ok ? "Đã cập nhật Google Tasks" : "Lỗi cập nhật Task" };
      }

      if (action === "complete") {
        await ctx.taskActions.toggleTaskDone(matchedTask.id, typeof schedule.done === "boolean" ? schedule.done : true);
        return { ok: true, message: "Đã cập nhật trạng thái Google Tasks" };
      }

      if (action === "delete") {
        const ok = await ctx.taskActions.deleteTaskSilent(matchedTask.id, matchedTask.title);
        return { ok, message: ok ? "Đã xóa Task" : "Lỗi xóa Task" };
      }

      return { ok: false, message: "Hành động không hỗ trợ" };
    }

    if (action === "create") {
      const ok = await ctx.createEvent(schedule);
      return { ok, message: ok ? "Đã thêm vào Google Calendar" : "Không thể thêm lịch" };
    }

    const searchDate = schedule.targetDate || schedule.date || ctx.getSelectedDate();
    if (ctx.getSelectedDate() !== searchDate) {
      await ctx.selectAndLoadDate(searchDate);
    } else if (ctx.getCachedEvents().length === 0) {
      await ctx.loadEvents();
    }

    const matched = findBestMatch(ctx.getCachedEvents(), schedule.targetTitle || schedule.title);
    if (!matched) {
      ctx.notify("Không tìm thấy sự kiện phù hợp trong ngày để thực hiện thao tác.");
      return { ok: false, message: "Không tìm thấy sự kiện khớp tên" };
    }

    if (action === "delete") {
      const ok = await ctx.deleteEventSilent(matched.id, matched.summary);
      return { ok, message: ok ? "Đã xóa khỏi Google Calendar" : "Lỗi khi xóa sự kiện" };
    }

    if (action === "complete") {
      const targetDone = typeof schedule.done === "boolean" ? schedule.done : true;
      await ctx.toggleEventDone(matched.id, targetDone);
      return {
        ok: true,
        message: targetDone ? "Đã đánh dấu hoàn thành" : "Đã mở lại công việc"
      };
    }

    if (action === "update") {
      const hasDateTime = Boolean(matched.start?.dateTime);
      const oldStart = hasDateTime ? new Date(matched.start.dateTime) : null;
      const oldEnd = matched.end?.dateTime ? new Date(matched.end.dateTime) : null;
      const fallbackDate = oldStart ? R.toInputDate(oldStart) : (matched.start?.date || searchDate);
      const cleanOldTitle = (matched.summary || "").replace(/^✅\s*/, "");
      const ok = await ctx.updateEvent(matched.id, {
        title: schedule.title || cleanOldTitle,
        date: schedule.date || fallbackDate,
        startTime: schedule.startTime || (oldStart ? R.toInputTime(oldStart) : "09:00"),
        endTime: schedule.endTime || (oldEnd ? R.toInputTime(oldEnd) : "10:00"),
        description: schedule.description !== undefined ? schedule.description : matched.description || ""
      });
      return { ok, message: ok ? "Đã cập nhật trên Google Calendar" : "Lỗi cập nhật lịch" };
    }

    return { ok: false, message: "Hành động không hỗ trợ" };
  }

  return { executeAiAction };
})();
