export function formatIsoToDmy(isoStr = "") {
  const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : isoStr;
}

function normalizeSchedulesFromObj(obj) {
  const list = Array.isArray(obj?.schedules)
    ? obj.schedules.filter((it) => it && typeof it === "object" && (it.title || it.targetTitle))
    : [];
  if (list.length > 0) return list;
  if (obj?.schedule && typeof obj.schedule === "object" && (obj.schedule.title || obj.schedule.targetTitle)) {
    return [obj.schedule];
  }
  return [];
}

export function extractAiPayload(result) {
  const raw = result?.response ?? result;

  if (raw && typeof raw === "object") {
    if (typeof raw.reply === "string") {
      const schedules = normalizeSchedulesFromObj(raw);
      return {
        reply: raw.reply,
        schedule: schedules[0] || null,
        schedules,
        memoryToSave: raw.memoryToSave || null
      };
    }
    if (typeof raw.response === "string") {
      return extractAiPayload({ response: raw.response });
    }
    return { reply: JSON.stringify(raw), schedule: null, schedules: [], memoryToSave: null };
  }

  const rawText = String(raw || "").trim();
  if (!rawText) {
    return { reply: "Xin lỗi, tôi chưa nhận được phản hồi từ AI.", schedule: null, schedules: [], memoryToSave: null };
  }

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const obj = JSON.parse(jsonMatch[0]);
      if (obj && typeof obj.reply === "string") {
        const schedules = normalizeSchedulesFromObj(obj);
        return {
          reply: obj.reply,
          schedule: schedules[0] || null,
          schedules,
          memoryToSave: obj.memoryToSave || null
        };
      }
    } catch {}
  }

  return { reply: rawText, schedule: null, schedules: [], memoryToSave: null };
}
