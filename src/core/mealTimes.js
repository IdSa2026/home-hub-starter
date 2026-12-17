// Home Hub — src/core/mealTimes.js (1.36.0)
// When to start cooking, and what time the meal is ready by.
//   • Each meal has a "ready by" time: the family's usual one (Settings → Meal times), or a one-off for that
//     date (set on the week plan or from a calendar suggestion).
//   • Start = ready − the recipe's minutes, rounded down to 5 minutes.
//   • Steps that need doing earlier ("marinate for 4 hours", "soak overnight", "chill 2 hours") get their own
//     heads-up when the recipe's minutes clearly don't include them.
//   • If someone's out until close to dinner (a calendar event ending then), it suggests a later ready time.
// Pure — no browser.
import { addDaysKey, weekdayIndex } from "./dates.js";
import { stepTimers } from "./cook.js";

export const DEFAULT_TIMES = { Breakfast: "07:30", Lunch: "12:30", Dinner: "18:00" };
export const TIMED_SLOTS = ["Breakfast", "Lunch", "Dinner"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ok = (t) => /^\d{1,2}:\d{2}$/.test(String(t || ""));
export const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
export const fromMin = (n) => { const x = ((Math.round(n) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
export const timeText = (t) => { if (!ok(t)) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

// The date a plan day means when looking ahead: today, or the next one coming.
export const nextDate = (day, todayKey) => addDaysKey(todayKey, (DAYS.indexOf(day) - weekdayIndex(todayKey) + 7) % 7);

// "Ready by" for a meal on a date: a one-off for that date, else the family's usual time.
export function readyBy(settings, dateKey, slot) {
  if (!TIMED_SLOTS.includes(slot)) return null;
  const one = settings && settings.readyOn && settings.readyOn[`${dateKey}:${slot}`];
  if (ok(one)) return one;
  const usual = settings && settings.mealTimes && settings.mealTimes[slot];
  return ok(usual) ? usual : DEFAULT_TIMES[slot];
}
// Settings with a one-off ready time set (time null = back to usual); old dates tidied away.
export function withReadyOn(settings, dateKey, slot, time, todayKey) {
  const keep = todayKey ? addDaysKey(todayKey, -7) : "";
  const readyOn = Object.fromEntries(Object.entries((settings && settings.readyOn) || {}).filter(([k, v]) => ok(v) && (!keep || k.slice(0, 10) >= keep)));
  if (ok(time)) readyOn[`${dateKey}:${slot}`] = time; else delete readyOn[`${dateKey}:${slot}`];
  return { ...settings, readyOn };
}

// Steps to do well ahead: a waiting word and a long time (or "overnight").
const AHEAD = /\b(marinat\w*|soak\w*|chill\w*|refrigerat\w*|rest\w*|prove|proving|rise|rising|set\b|freez\w*|brine|brining|defrost\w*|thaw\w*)/i;
export function aheadSteps(recipe) {
  const out = [];
  (recipe && recipe.steps || []).forEach((text, i) => {
    if (!AHEAD.test(text)) return;
    if (/\bovernight\b|\bthe (night|day) before\b/i.test(text)) { out.push({ step: i, text, minutes: null, overnight: true }); return; }
    const longest = Math.max(0, ...stepTimers(text).map((t) => t.seconds / 60));
    if (longest >= 60) out.push({ step: i, text, minutes: Math.round(longest), overnight: false });
  });
  return out;
}
const short = (text) => { const s = String(text).replace(/\s+/g, " ").trim(); const first = (s.match(/^[^.!?]*[.!?]?/) || [s])[0] || s; return first.length > 70 ? first.slice(0, 67).trim() + "…" : first; };   // no look-behind: older iPhones

// The plan for one meal: { ready, start, minutes, ahead: [{ what, start | null, overnight, minutes }] }.
// No start without a recipe (a typed meal has no cooking time).
export function cookPlan(recipe, ready) {
  if (!ok(ready)) return null;
  if (!recipe) return { ready, start: null, minutes: null, ahead: [] };
  const minutes = Math.max(0, Number(recipe.minutes) || 0);
  const start = fromMin(Math.floor((toMin(ready) - minutes) / 5) * 5);
  const ahead = aheadSteps(recipe)
    .filter((a) => a.overnight || minutes < a.minutes + 15)   // the recipe's minutes don't already cover it
    .map((a) => ({ what: short(a.text), overnight: a.overnight, minutes: a.minutes, start: a.overnight ? null : fromMin(Math.floor((toMin(start) - a.minutes) / 5) * 5) }));
  return { ready, start, minutes, ahead };
}

// Someone out until close to dinner? → { time, because } for a later ready time, or null.
// Only for dinner, only events that end between 3:30 and 8 pm and within half an hour of (or after) dinner.
export function suggestReadyBy(events, dateKey, slot, ready, eventsForDate) {
  if (slot !== "Dinner" || !ok(ready)) return null;
  let latest = null;
  for (const e of eventsForDate(events || [], dateKey)) {
    if (!e.time || e.span) continue;
    const end = ok(e.endTime) ? e.endTime : fromMin(toMin(e.time) + 60);
    const m = toMin(end);
    if (m < toMin("15:30") || m > toMin("20:00") || m < toMin(ready) - 30) continue;
    if (!latest || m > toMin(latest.end)) latest = { end, title: e.title };
  }
  if (!latest) return null;
  const time = fromMin(Math.ceil((toMin(latest.end) + 30) / 15) * 15);
  return toMin(time) > toMin(ready) ? { time, because: `${latest.title} finishes ${timeText(latest.end)}` } : null;
}

// Today's cooking: the planned meals that have a recipe, with their times.
export function cookingFor(plan, recipes, settings, dateKey, findRecipeByTitle) {
  const day = DAYS[weekdayIndex(dateKey)];
  return TIMED_SLOTS.map((slot) => {
    const dish = plan && plan[day] && plan[day][slot];
    if (!dish) return null;
    const recipe = findRecipeByTitle(recipes, dish) || null;
    const ready = readyBy(settings, dateKey, slot);
    return { slot, dish, recipe, ...cookPlan(recipe, ready) };
  }).filter(Boolean);
}

// Where things stand now: "later" | "start" (start time reached) | "late" (less time left than it takes) | "past".
export function cookingNow(item, nowMin) {
  if (!item || !item.ready) return null;
  const ready = toMin(item.ready);
  if (nowMin >= ready) return "past";
  if (!item.start) return "later";
  const start = toMin(item.start);
  if (nowMin < start) return "later";
  return nowMin < start + 10 ? "start" : "late";
}

// Alerts due now for today's cooking (each once): "start" at the start time, "ahead" at an early step's time.
// → [{ id, text }]
export function cookAlerts(items, dateKey, nowMin, fired = []) {
  const out = [];
  const near = (t) => ok(t) && nowMin >= toMin(t) && nowMin < toMin(t) + 30;
  for (const it of items || []) {
    for (const a of it.ahead || []) {
      const id = `cook:${dateKey}:${it.slot}:ahead:${a.start}`;
      if (a.start && near(a.start) && !fired.includes(id)) out.push({ id, text: `🥣 For ${it.dish}: ${a.what} — ready by ${timeText(it.ready)}` });
    }
    const id = `cook:${dateKey}:${it.slot}:start`;
    if (it.start && near(it.start) && !fired.includes(id)) out.push({ id, text: `🍳 Time to start ${it.dish} — ready by ${timeText(it.ready)}` });
  }
  return out;
}
// Overnight steps for tomorrow's meals, for an evening heads-up ("the night before").
export function overnightFor(plan, recipes, todayKey, findRecipeByTitle) {
  const tomorrow = addDaysKey(todayKey, 1), day = DAYS[weekdayIndex(tomorrow)];
  const out = [];
  for (const slot of TIMED_SLOTS) {
    const dish = plan && plan[day] && plan[day][slot];
    const recipe = dish && findRecipeByTitle(recipes, dish);
    if (!recipe) continue;
    for (const a of aheadSteps(recipe)) if (a.overnight) out.push({ slot, dish, what: short(a.text) });
  }
  return out;
}
