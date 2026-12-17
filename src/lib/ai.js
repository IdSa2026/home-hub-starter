// Home Hub — src/lib/ai.js
// Plumbing: every request to the AI (meal assistant, week planner, recipe import/scan/ideas).
//
// The Anthropic API key is entered in Settings → AI assistant and kept on this device.
// v2.0 moves the key to the shared backend so it never sits in the browser.
import { readSetting } from "./storage.js";

export const AI_KEY_SETTING = "apikey";
export { AI_MODEL } from "../core/aiConfig.js";
import { AI_MODEL } from "../core/aiConfig.js";
const API_URL = "https://api.anthropic.com/v1/messages";

// Online, requests go through Home Hub's own backend, which holds the key (see worker/index.js).
let aiEndpoint = null;
export function setAiEndpoint(path) { aiEndpoint = path; }
export function aiIsHosted() { return !!aiEndpoint; }

export function hasAiKey() {
  return !!aiEndpoint || !!readSetting(AI_KEY_SETTING);
}

export function apiHeaders() {
  const h = { "Content-Type": "application/json" };
  const key = readSetting(AI_KEY_SETTING);
  if (key) {
    h["x-api-key"] = key;
    h["anthropic-version"] = "2023-06-01";
    h["anthropic-dangerous-direct-browser-access"] = "true";
  }
  return h;
}

// Send one request; returns the reply's text. Throws a plain-English error when something's wrong.
// With web search the AI can pause part-way ("pause_turn"); it's asked to carry on (up to 3 times).
// join: how the reply's text pieces are put together ("" keeps JSON whole when citations split it).
export async function askClaude({ messages, system, maxTokens = 1500, tools, join = "\n", effort }) {
  if (!hasAiKey()) throw new Error("Add your Anthropic API key in Settings → AI assistant first");
  let sofar = [];
  for (let round = 0; round < 4; round++) {
    const convo = sofar.length ? [...messages, { role: "assistant", content: sofar }] : messages;
    let data;
    try { data = await sendOnce({ messages: convo, system, maxTokens, tools, effort }); }
    catch (e) {
      // if the AI service ever refuses the effort setting, ask again without it rather than fail
      if (!effort || !/output_config|effort/i.test(e.message || "")) throw e;
      data = await sendOnce({ messages: convo, system, maxTokens, tools });
    }
    sofar = sofar.concat(data.content || []);
    if (data.stop_reason === "max_tokens" && !sofar.some((b) => b.type === "text" && b.text.trim())) {
      throw new Error("The AI ran out of room before it answered — try again");
    }
    if (data.stop_reason !== "pause_turn") break;
  }
  const text = sofar.filter((b) => b.type === "text").map((b) => b.text);
  return text.join(join);
}

async function sendOnce({ messages, system, maxTokens, tools, effort }) {
  let res;
  try {
    res = await fetch(aiEndpoint || API_URL, {
      method: "POST",
      headers: aiEndpoint ? { "Content-Type": "application/json" } : apiHeaders(),
      body: JSON.stringify({ model: AI_MODEL, max_tokens: maxTokens, messages, ...(system ? { system } : {}), ...(tools ? { tools } : {}), ...(effort ? { output_config: { effort } } : {}) }),
    });
  } catch {
    throw new Error("Couldn't reach the AI — check the internet connection");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 503 && aiEndpoint) throw new Error("The AI isn't set up on Home Hub online yet — a parent can add the key (see DEPLOY.md)");
    if (res.status === 401) throw new Error(aiEndpoint ? "Please sign in again" : "The AI key wasn't accepted — check it in Settings → AI assistant");
    throw new Error((data.error && data.error.message) || `The AI request failed (${res.status})`);
  }
  return data;
}
