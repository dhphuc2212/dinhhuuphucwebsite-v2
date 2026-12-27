import { fetchBasicMetadata } from "./extractors.js";
import { analyzeUrlWithAI } from "./gemini.js";

export async function summarizeUrlWithGemini(rawUrl, userNote = "", env = {}) {
  return analyzeUrlWithAI(rawUrl, userNote, "", env);
}

export async function fetchUrlMetadata(rawUrl) {
  return fetchBasicMetadata(rawUrl);
}
