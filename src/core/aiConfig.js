// Home Hub — src/core/aiConfig.js
// Pure logic — no React, no browser APIs. Shared by the app (lib/ai.js) and the online backend
// (worker/ai.js) so the AI model and what a request may contain are defined in one place.

export const AI_MODEL = "claude-sonnet-5-5";
export const AI_MAX_TOKENS = 16000;
// How hard the AI works (and thinks) on a request. Sonnet 5.5 thinks by default at "high", and thinking
// counts towards max_tokens, so busy jobs like the week planner ask for less (fixed in 1.19.2).
export const AI_EFFORTS = ["low", "medium", "high"];
// Server tools the AI may use: reading a recipe page, and (from v1.19) searching recipe sites for the week planner.
export const AI_ALLOWED_TOOLS = ["web_fetch_20250910", "web_search_20250305"];
const TOOL_NAMES = { web_fetch_20250910: "web_fetch", web_search_20250305: "web_search" };
const TOOL_MAX_USES = { web_fetch_20250910: 3, web_search_20250305: 5 };
const domains = (list) => (Array.isArray(list) ? list.filter((d) => typeof d === "string" && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d)).slice(0, 40) : []);

// Clean a request before it goes to the AI: fixed model, capped length, only allowed tools.
export function sanitizeAiRequest(body) {
  if (!body || !Array.isArray(body.messages) || !body.messages.length) throw new Error("no messages");
  const out = {
    model: AI_MODEL,
    max_tokens: Math.min(AI_MAX_TOKENS, Math.max(1, parseInt(body.max_tokens, 10) || 1000)),
    messages: body.messages,
  };
  if (typeof body.system === "string") out.system = body.system;
  const effort = body.output_config && body.output_config.effort;
  if (AI_EFFORTS.includes(effort)) out.output_config = { effort };
  if (Array.isArray(body.tools) && body.tools.length) {
    const tools = body.tools.filter((t) => t && AI_ALLOWED_TOOLS.includes(t.type));
    if (tools.length !== body.tools.length) throw new Error("tool not allowed");
    out.tools = tools.map((t) => {
      const tool = { type: t.type, name: TOOL_NAMES[t.type], max_uses: Math.min(TOOL_MAX_USES[t.type], Math.max(1, parseInt(t.max_uses, 10) || 1)) };
      if (t.type === "web_fetch_20250910" && t.max_content_tokens) tool.max_content_tokens = Math.min(50000, t.max_content_tokens);
      if (t.type === "web_search_20250305") {
        const allowed = domains(t.allowed_domains);
        if (allowed.length) tool.allowed_domains = allowed;
        tool.user_location = { type: "approximate", country: "AU", timezone: "Australia/Brisbane" };
      }
      return tool;
    });
  }
  return out;
}
