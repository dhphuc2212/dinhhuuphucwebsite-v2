import { detectSourceCategory, fetchBasicMetadata } from "./extractors.js";
import { readUserJsonFromHostDrive, writeUserJsonToHostDrive } from "../shared/host-drive.js";

function normalizeText(str = "") {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(str = "") {
  const stopWords = new Set([
    "la", "va", "cua", "cho", "ve", "nhung", "cac", "mot", "co", "khong",
    "toi", "minh", "ban", "ay", "nay", "do", "khi", "nao", "gi", "sao",
    "nhu", "the", "trong", "ngoai", "tren", "duoi", "voi", "tu", "den",
    "da", "dang", "se", "duoc", "bi", "hay", "hoac"
  ]);
  return normalizeText(str)
    .split(" ")
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

export async function getBrainIndex(email, env) {
  if (!email || !env.AUTH_SESSIONS) return [];
  try {
    const raw = await env.AUTH_SESSIONS.get(`brain_index:${email}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveBrainIndex(email, indexList, env) {
  await env.AUTH_SESSIONS.put(`brain_index:${email}`, JSON.stringify(indexList));
}

function buildIndexEntry(fullItem) {
  return {
    id: fullItem.id,
    title: fullItem.title,
    category: fullItem.category || "idea",
    sourceType: fullItem.sourceType || "note",
    tags: fullItem.tags || [],
    sourceUrl: fullItem.sourceUrl || "",
    preview: (fullItem.summary || "").slice(0, 320),
    searchText: normalizeText(
      `${fullItem.title} ${fullItem.category || ""} ${(fullItem.tags || []).join(" ")} ${(fullItem.summary || "").slice(0, 2200)}`
    ),
    createdAt: fullItem.createdAt,
    updatedAt: fullItem.updatedAt || fullItem.createdAt
  };
}

export async function saveMemoryEntry(email, payload, env) {
  if (!email || !env.AUTH_SESSIONS) return null;

  const id = "mem_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  const sourceUrl = String(payload.sourceUrl || "").trim().slice(0, 500);
  let title = String(payload.title || "").trim().slice(0, 180);
  let summary = String(payload.summary || payload.content || "").trim().slice(0, 16000);
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).slice(0, 12)
    : [];
  const category = String(payload.category || detectSourceCategory(sourceUrl)).toLowerCase().trim();
  const sourceType = String(payload.sourceType || (sourceUrl ? "ai_url" : "ai_idea")).trim();

  if (sourceUrl && (!title || summary.length < 40)) {
    const meta = await fetchBasicMetadata(sourceUrl);
    if (meta) {
      if (!title && meta.title) title = meta.title.slice(0, 180);
      if (meta.snippet && !summary.includes(meta.snippet)) {
        summary = summary ? `${summary}\n(${meta.snippet})` : meta.snippet;
      }
    }
  }

  if (!title) {
    title = summary.slice(0, 65) + (summary.length > 65 ? "..." : "");
  }

  const createdAt = new Date().toISOString();
  const fullItem = {
    id,
    title,
    category,
    sourceType,
    summary,
    tags,
    sourceUrl,
    aiProvider: payload.provider || "",
    createdAt,
    updatedAt: createdAt
  };

  await env.AUTH_SESSIONS.put(`brain_item:${email}:${id}`, JSON.stringify(fullItem));

  const indexList = await getBrainIndex(email, env);
  await saveBrainIndex(email, [buildIndexEntry(fullItem), ...indexList], env);

  return fullItem;
}

export async function updateMemoryEntry(email, id, updates, env) {
  if (!email || !id || !env.AUTH_SESSIONS) return null;

  const raw = await env.AUTH_SESSIONS.get(`brain_item:${email}:${id}`);
  if (!raw) return null;

  const existing = JSON.parse(raw);
  const nextTitle = updates.title !== undefined ? String(updates.title).trim().slice(0, 180) : existing.title;
  const nextSummary = updates.summary !== undefined ? String(updates.summary).trim().slice(0, 16000) : existing.summary;
  const nextUrl = updates.sourceUrl !== undefined ? String(updates.sourceUrl).trim().slice(0, 500) : existing.sourceUrl || "";
  const nextCategory =
    updates.category !== undefined
      ? String(updates.category).toLowerCase().trim()
      : existing.category || detectSourceCategory(nextUrl);
  const nextTags =
    Array.isArray(updates.tags)
      ? updates.tags.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).slice(0, 12)
      : existing.tags || [];

  const updated = {
    ...existing,
    title: nextTitle || existing.title,
    summary: nextSummary,
    sourceUrl: nextUrl,
    category: nextCategory || "idea",
    tags: nextTags,
    updatedAt: new Date().toISOString()
  };

  await env.AUTH_SESSIONS.put(`brain_item:${email}:${id}`, JSON.stringify(updated));

  const indexList = await getBrainIndex(email, env);
  const nextEntry = buildIndexEntry(updated);
  const found = indexList.some((it) => it.id === id);
  const nextIndex = found
    ? indexList.map((it) => (it.id === id ? nextEntry : it))
    : [nextEntry, ...indexList];
  await saveBrainIndex(email, nextIndex, env);

  return updated;
}

export async function syncBrainToHostDrive(email, env) {
  if (!email || !env?.AUTH_SESSIONS) return false;
  try {
    const indexList = await getBrainIndex(email, env);
    const items = (
      await Promise.all(
        indexList.map(async (entry) => {
          try {
            const raw = await env.AUTH_SESSIONS.get(`brain_item:${email}:${entry.id}`);
            return raw ? JSON.parse(raw) : entry;
          } catch {
            return entry;
          }
        })
      )
    ).filter(Boolean);

    return await writeUserJsonToHostDrive(
      email,
      "second-brain",
      "brain_data.json",
      {
        version: 1,
        email,
        updatedAt: new Date().toISOString(),
        index: indexList,
        items
      },
      env
    );
  } catch {
    return false;
  }
}

export async function recoverBrainFromHostDrive(email, env) {
  if (!email || !env?.AUTH_SESSIONS) return [];
  try {
    const backup = await readUserJsonFromHostDrive(email, "second-brain", "brain_data.json", env);
    if (!backup || typeof backup !== "object") return [];
    const fullItems = Array.isArray(backup.items) ? backup.items.filter((x) => x && x.id) : [];
    const indexList =
      fullItems.length > 0
        ? fullItems.map((it) => buildIndexEntry(it))
        : Array.isArray(backup.index)
        ? backup.index.filter((x) => x && x.id)
        : [];

    if (!indexList.length) return [];

    await Promise.all(
      fullItems.map((it) =>
        env.AUTH_SESSIONS.put(`brain_item:${email}:${it.id}`, JSON.stringify(it)).catch(() => {})
      )
    );
    await saveBrainIndex(email, indexList, env);
    return indexList;
  } catch {
    return [];
  }
}

export async function searchRelevantMemories(email, query, env, limit = 6) {
  if (!email || !env.AUTH_SESSIONS) return [];
  let indexList = await getBrainIndex(email, env);
  if (indexList.length === 0) {
    indexList = await recoverBrainFromHostDrive(email, env);
  }
  if (indexList.length === 0) return [];

  const qNorm = normalizeText(query);
  const qTokens = tokenize(query);
  const isGeneralRecall =
    /da luu|da day|bo nao|ghi nho gi|tat ca|danh sach|hom truoc|nhung gi|video|youtube|facebook|tiktok|y tuong|idea/i.test(
      qNorm
    ) && qTokens.length <= 5;

  const scored = indexList.map((item, idx) => {
    const hay =
      item.searchText ||
      normalizeText(`${item.title} ${item.category || ""} ${(item.tags || []).join(" ")} ${item.preview || ""}`);
    let score = 0;

    if (qNorm && hay.includes(qNorm)) score += 12;
    for (const tk of qTokens) {
      if (hay.includes(tk)) score += 3;
    }
    if (isGeneralRecall) score += Math.max(1, 6 - idx);
    return { item, score };
  });

  const topMatches = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  if (topMatches.length === 0) return [];

  const detailed = await Promise.all(
    topMatches.map(async ({ item }) => {
      try {
        const raw = await env.AUTH_SESSIONS.get(`brain_item:${email}:${item.id}`);
        return raw ? JSON.parse(raw) : item;
      } catch {
        return item;
      }
    })
  );

  return detailed.filter(Boolean);
}
