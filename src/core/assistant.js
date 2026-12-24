// Home Hub — src/core/assistant.js
// What the meal assistant (and the week planner) are told about "now" and the kitchen: today's date and
// time, the season, the coming week day by day with what's planned, and the whole pantry (v1.19.4).
// Pure — no React, no browser.
import { addDaysKey, keyToDate } from "./dates.js";
import { normalizeMealPlan } from "./recipes.js";
import { RECIPE_RULES } from "./cook.js";

const WEEKDAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SLOTS = ["Breakfast", "Lunch", "Dinner", "Snacks"];

// Southern-hemisphere seasons (Home Hub lives in Australia).
export function season(month /* 0–11 */) {
  return ["summer", "summer", "autumn", "autumn", "autumn", "winter", "winter", "winter", "spring", "spring", "spring", "summer"][month];
}

// "Saturday 5 December 2026, 3:30 pm (summer)"
export function nowLine(now) {
  const date = now.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = now.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap])\.?m\.?/i, " $1m").toLowerCase();
  return `${date.replace(",", "")}, ${time} (${season(now.getMonth())} in Australia)`;
}

// The plan is kept by weekday, so the next seven days starting today are what it covers.
export function comingDays(todayKey) {
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(todayKey, i);
    const d = keyToDate(key);
    const label = d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
    return { key, day: WEEKDAY_KEYS[d.getDay()], label: i === 0 ? `${label} (today)` : i === 1 ? `${label} (tomorrow)` : label };
  });
}

// "Sat 5 Dec (today): Breakfast Overnight oats; Dinner Pizza" … one line per day.
export function planByDate(mealPlan, todayKey) {
  const plan = normalizeMealPlan(mealPlan);
  return comingDays(todayKey).map(({ day, label }) => {
    const meals = SLOTS.filter((s) => plan[day][s]).map((s) => `${s} ${plan[day][s]}`);
    return `${label}: ${meals.length ? meals.join("; ") : "nothing planned"}`;
  }).join("\n");
}

// The week planner: what "the week" means today.
export function plannerDateText(now, todayKey) {
  const days = comingDays(todayKey);
  return `Today is ${nowLine(now)}. The plan's days are the next seven days starting today: ${days.map((d) => d.label.replace(/ \((today|tomorrow)\)/, "")).join(", ")}. Put USE SOON things on the earliest of those days, and suit the season.`;
}

// The meal assistant's briefing.
export function assistantContext({ now, todayKey, servings, recipeBook, mealPlan, pantryText, tastes, family = "", mealTimes = "", searchRules = "" }) {
  return `You are Home Hub, a friendly household meal-planning assistant on a kitchen touchscreen in Australia. Keep answers short, warm and practical (read at arm's length while cooking). The family cooks for ${servings}.

RIGHT NOW: ${nowLine(now)}. "Tonight", "tomorrow" and weekdays mean the dates below.${mealTimes ? `
MEAL TIMES (when food should be on the table; when you say when to start, work back from these): ${mealTimes}.` : ""}

THE COMING WEEK'S MEAL PLAN:
${planByDate(mealPlan, todayKey)}

WHAT'S IN THE PANTRY, FRIDGE AND FREEZER (suggest cooking from this first; USE SOON things are best used early):
${pantryText || "(the pantry list is empty)"}

SAVED RECIPES: ${recipeBook || "none yet"}.${tastes ? `\n\nWHAT WE KNOW ABOUT THIS FAMILY'S TASTES (respect any NEVER foods):\n${tastes}` : ""}

When you suggest a meal, say what it uses from the pantry and what they'd need to buy. Earlier messages in this conversation are real history — use them.${family ? `\nTHE FAMILY: ${family}` : ""}

${RECIPE_RULES}
${searchRules ? `\n${searchRules}\n` : ""}
${PLAN_RULES}

${LEARN_RULES}`;
}

// The assistant writes a little markdown (**bold**, "- " lists, "## headings"). Turn a reply into plain blocks
// to draw safely — no HTML is ever injected (v1.19.5).
// → [{ kind: "p" | "li" | "h", parts: [{ text, bold }] }]
export function chatBlocks(text) {
  const parts = (line) => {
    const out = [];
    const re = /\*\*(.+?)\*\*|__(.+?)__/g;
    let last = 0, m;
    while ((m = re.exec(line))) {
      if (m.index > last) out.push({ text: line.slice(last, m.index), bold: false });
      out.push({ text: m[1] || m[2], bold: true });
      last = m.index + m[0].length;
    }
    if (last < line.length) out.push({ text: line.slice(last), bold: false });
    return out.map((p) => ({ ...p, text: p.text.replace(/(^|\s)\*(\S[^*]*\S|\S)\*(?=\s|[.,!?]|$)/g, "$1$2") }));
  };
  const blocks = [];
  for (const raw of String(text || "").replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) { if (blocks.length && blocks[blocks.length - 1].kind !== "gap") blocks.push({ kind: "gap", parts: [] }); continue; }
    const li = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    const h = line.match(/^\s*#{1,6}\s+(.*)$/);
    if (li) blocks.push({ kind: "li", parts: parts(li[1]) });
    else if (h) blocks.push({ kind: "h", parts: [{ text: h[1].replace(/\*\*/g, ""), bold: true }] });
    else blocks.push({ kind: "p", parts: parts(line) });
  }
  while (blocks.length && blocks[blocks.length - 1].kind === "gap") blocks.pop();
  return blocks;
}

/* ---- the meal assistant's conversation, kept and shared (1.21.0) ----
   Synced as the "chat" collection: { messages: [{ id, role: "user"|"assistant", content, at, learned? }] } */
const KEEP_MESSAGES = 120;
export const emptyChat = () => ({ messages: [] });
export function normalizeChat(raw) {
  const list = raw && Array.isArray(raw.messages) ? raw.messages : [];
  const seen = new Set();
  const messages = list
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim() && m.id && !seen.has(m.id) && seen.add(m.id))
    .map((m) => ({ id: String(m.id), role: m.role, content: m.content.slice(0, 6000), at: String(m.at || ""), ...(Array.isArray(m.learned) && m.learned.length ? { learned: m.learned.map(String).slice(0, 8) } : {}),
      ...(Array.isArray(m.planned) && m.planned.length ? { planned: cleanPlanned(m.planned), ...(m.undone ? { undone: true } : {}) } : {}) }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .slice(-KEEP_MESSAGES);
  return { messages };
}
const cleanPlanned = (list) => list.filter((c) => c && SLOTS.includes(c.slot) && WEEKDAY_KEYS.includes(c.day)).slice(0, 28)
  .map((c) => ({ day: c.day, slot: c.slot, meal: String(c.meal || "").slice(0, 80), was: String(c.was || "").slice(0, 80), label: String(c.label || "").slice(0, 40) }));
export function updateMessage(chat, id, patch) {
  return normalizeChat({ messages: normalizeChat(chat).messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
}
export function addMessage(chat, msg) {
  return normalizeChat({ messages: [...normalizeChat(chat).messages, msg] });
}

// The recent conversation for the AI: the last few turns, starting with something the person said,
// with no two turns in a row from the same side (the AI service needs them to alternate).
export function chatForAi(chat, max = 20) {
  const out = [];
  for (const m of normalizeChat(chat).messages.slice(-max)) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + m.content;
    else out.push({ role: m.role, content: m.content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

// Asked of the assistant with every message, so it learns the family over time.
export const LEARN_RULES = `LEARNING: if the person tells you something lasting about the family's food — someone's likes or dislikes, an allergy or a food someone never eats, routines (e.g. "Tuesday is footy, 20 minutes max"), favourite meal types or cuisines, budget, kitchen gear — finish your reply with ONE extra last line:
LEARNED: [{"kind":"like"|"dislike"|"never"|"note","who":"<family member's first name, or empty for everyone>","text":"<for like/dislike/never: just the food, e.g. mushrooms; for note: a short fact>"}]
Only things they actually said, nothing you guessed, nothing just for today. If there's nothing lasting, leave the line out. Don't mention this line in your reply.`;

// Split the assistant's reply into what to show and what it learned.
export function splitLearned(reply) {
  const text = String(reply || "");
  const m = text.match(/\n?\s*LEARNED:\s*(\[[\s\S]*\])\s*$/);
  if (!m) return { text: text.trim(), learned: [] };
  let learned = [];
  try { const j = JSON.parse(m[1]); learned = Array.isArray(j) ? j.filter((x) => x && typeof x === "object") : []; } catch { learned = []; }
  return { text: text.slice(0, m.index).trim(), learned };
}

// ---- the assistant can put meals on the plan (1.32.0) ----
// When asked ("put that on Tuesday", "swap Thursday's dinner", "yes, do it"), the reply ends with a PLAN line
// that Home Hub applies to the week plan; the chat shows what went where, with Undo.
export const PLAN_RULES = `CHANGING THE MEAL PLAN: you can put meals on the plan above. Only when the person asks you to put, add, swap, move or clear meals (or says yes to doing so), finish your reply with ONE extra line, all on one line:
PLAN: [{"day":"<Mon|Tue|Wed|Thu|Fri|Sat|Sun from the coming week above>","slot":"Breakfast"|"Lunch"|"Dinner"|"Snacks","meal":"<the meal's name — exactly a saved recipe's title, or the title of a recipe you write in this reply; empty to clear it>"}]
Say in your reply what you've put where. Never add this line unless they asked for the plan to change. Don't mention the line itself.`;

// Take the PLAN line out of a reply (wherever it is), then the LEARNED line as before.
export function splitActions(reply) {
  const raw = String(reply || "");
  let plan = [], text = raw;
  const m = raw.match(/\n?[ \t]*PLAN:\s*(\[[\s\S]*?\])[ \t]*(?=\n|$)/);
  if (m) {
    try { const j = JSON.parse(m[1]); plan = Array.isArray(j) ? j.filter((x) => x && typeof x === "object") : []; } catch { plan = []; }
    text = raw.slice(0, m.index) + raw.slice(m.index + m[0].length);
  }
  const { text: shown, learned } = splitLearned(text);
  return { text: shown, learned, plan };
}

const DAY_NAMES = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };
function whichDay(v, todayKey) {
  const s = String(v || "").trim().toLowerCase();
  const days = comingDays(todayKey);
  if (s === "today") return days[0];
  if (s === "tomorrow") return days[1];
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return days.find((d) => d.key === s) || null;
  const name = DAY_NAMES[s.slice(0, 3)];
  return name ? days.find((d) => d.day === name) || null : null;
}

// Apply the assistant's changes. → { plan, done: [{ day, slot, meal, was, label }], skipped }
// A meal matching a saved recipe takes that recipe's exact title, so the shopping list and cook mode find it.
export function applyPlanChanges(mealPlan, changes, todayKey, recipes = []) {
  const plan = normalizeMealPlan(mealPlan), done = [];
  let skipped = 0;
  for (const c of (Array.isArray(changes) ? changes : []).slice(0, 28)) {
    const d = whichDay(c.day ?? c.date, todayKey);
    const slot = SLOTS.find((s) => s.toLowerCase() === String(c.slot || "").trim().toLowerCase());
    if (!d || !slot) { skipped++; continue; }
    let meal = String(c.meal ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    const r = meal && recipes.find((x) => x.title.toLowerCase() === meal.toLowerCase());
    if (r) meal = r.title;
    const was = plan[d.day][slot] || "";
    if (was === meal) continue;
    plan[d.day][slot] = meal;
    done.push({ day: d.day, slot, meal, was, label: `${d.label.replace(/ \((today|tomorrow)\)/, "").split(" ")[0]} ${slot.toLowerCase()}` });
  }
  return { plan, done, skipped };
}
// Undo puts back what was there — unless someone has changed that meal since.
export function undoPlanChanges(mealPlan, done) {
  const plan = normalizeMealPlan(mealPlan);
  for (const c of done || []) if (plan[c.day] && plan[c.day][c.slot] === c.meal) plan[c.day][c.slot] = c.was || "";
  return plan;
}
export const planLine = (done) => done.map((c) => (c.meal ? `${c.label}: ${c.meal}` : `${c.label} cleared`)).join(" · ");
