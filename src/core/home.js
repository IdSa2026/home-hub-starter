// Home Hub — src/core/home.js
// Pure logic for the Home dashboard — no React, no browser APIs. Tested in tests/regression.test.mjs.
import { MEAL_SLOTS } from "./recipes.js";
import { DAY_KEYS } from "./tastes.js";
import { itemStatus, normalizePantry } from "./pantry.js";
import { choresDueFor, choreKey } from "./chores.js";
import { eventsForDate } from "./calendar.js";

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
const dayKeyOf = (dateKey) => DAY_KEYS[new Date(dateKey + "T12:00:00").getDay()];
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

// Today's row of the week plan, as [{ slot, text }] for Breakfast, Lunch, Dinner, Snacks.
// (Older plans saved a day as a plain string: that's the dinner.)
export function todaysMeals(plan, dateKey) {
  if (!isDate(dateKey)) return MEAL_SLOTS.map((slot) => ({ slot, text: "" }));
  const v = (plan || {})[dayKeyOf(dateKey)];
  return MEAL_SLOTS.map((slot) => ({
    slot,
    text: clean(v && typeof v === "object" ? v[slot] : slot === "Dinner" && typeof v === "string" ? v : ""),
  }));
}

// "Apple, yoghurt or crackers + cheese" → ["Apple", "Yoghurt", "Crackers + cheese"]
export function splitSnacks(text) {
  const seen = new Set();
  return clean(text).split(/\s*(?:,|;|\/|\bor\b)\s*/i)
    .map((s) => s.replace(/^[-•·]\s*/, "").trim())
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .filter((s) => { const k = s.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

// Pantry things that make a good snack on their own.
const SNACKY = /\b(apples?|bananas?|oranges?|mandarins?|grapes|berries|strawberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|watermelon|rockmelon|melon|mangoes|mango|pears?|kiwi(?:fruit)?|plums?|peaches|nectarines?|cherries|pineapple|yogh?urts?|cheese|cheddar|cheese sticks?|crackers?|rice cakes?|corn thins|popcorn|nuts|almonds|cashews|trail mix|muesli bars?|granola bars?|hummus|carrots?|celery|cucumbers?|cherry tomatoes|dates|sultanas|raisins|dried apricots|biscuits?|muffins?|boiled eggs?|pretzels)\b/i;

// What's on offer for snacks today: planned ones first, then snack recipes, then snacky
// pantry things (the ones to use up soonest first). Each { label, from, chosen, note }.
export function snackOptions({ plan, dateKey, recipes = [], pantry, today = dateKey, max = 8 }) {
  const chosen = splitSnacks(todaysMeals(plan, dateKey).find((m) => m.slot === "Snacks").text);
  const out = [], seen = new Set();
  const add = (label, from, note = "") => {
    const k = clean(label).toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({ label: clean(label), from, note, chosen: chosen.some((c) => c.toLowerCase() === k) });
  };
  chosen.forEach((c) => add(c, "plan"));
  recipes.filter((r) => Array.isArray(r.meals) && r.meals.includes("Snacks") && r.title).forEach((r) => add(r.title, "recipe", "recipe"));
  const items = normalizePantry(pantry).items
    .filter((it) => SNACKY.test(it.name) && it.amount !== 0)
    .map((it) => ({ it, st: itemStatus(it, today) }))
    .filter(({ st }) => !(st.daysToUseBy !== null && st.daysToUseBy < 0))
    .sort((a, b) => (a.st.daysToUseBy ?? 999) - (b.st.daysToUseBy ?? 999) || a.it.name.localeCompare(b.it.name));
  items.forEach(({ it, st }) => add(it.name, "pantry", st.daysToUseBy !== null && st.daysToUseBy <= 2 ? "use soon" : "in the pantry"));
  return out.slice(0, Math.max(max, chosen.length));
}

// Tap a snack option: add it to today's Snacks, or take it off if it's already there.
export function toggleSnack(plan, dateKey, label) {
  if (!isDate(dateKey) || !clean(label)) return plan || {};
  const day = dayKeyOf(dateKey);
  const v = (plan || {})[day];
  const row = v && typeof v === "object" ? { ...v } : { Breakfast: "", Lunch: "", Dinner: typeof v === "string" ? v : "", Snacks: "" };
  const list = splitSnacks(row.Snacks);
  const k = clean(label).toLowerCase();
  const next = list.some((s) => s.toLowerCase() === k) ? list.filter((s) => s.toLowerCase() !== k) : [...list, clean(label)];
  return { ...(plan || {}), [day]: { ...row, Snacks: next.join(", ") } };
}

// Today's events with what's done, what's next and how soon. nowMinutes = minutes since midnight.
export function todaysAgenda(events, dateKey, nowMinutes) {
  const list = eventsForDate((events || []).filter(Boolean), dateKey); // multi-day events show on each of their days
  const mins = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  let nextFound = false;
  return list.map((e) => {
    const start = mins(e.time), end = e.span && e.span.first && start !== null ? 24 * 60 : mins(e.endTime) ?? (start === null ? null : start + 60);
    const done = start !== null && end !== null && end <= nowMinutes;
    const now = start !== null && start <= nowMinutes && !done;
    let soon = "";
    if (!done && !now && start !== null && !nextFound) {
      nextFound = true;
      const d = start - nowMinutes;
      soon = d < 60 ? `in ${Math.max(1, d)} min` : `in ${Math.round(d / 60)} h`;
    }
    return { ...e, done, now, soon: now ? "now" : soon };
  });
}

// Each person's jobs today: { memberId, done, total, pct, allDone, away }. isHome(memberId, dateKey) marks a
// child who's away today (shared care) — their jobs are paused.
export function jobsToday(members, chores, completions, dateKey, isHome = null) {
  return (members || []).map((m) => {
    if (isHome && !isHome(m.id, dateKey)) return { memberId: m.id, done: 0, total: 0, pct: 0, allDone: false, away: true };
    const list = choresDueFor(chores || [], m.id, dateKey);
    const done = list.filter((c) => (completions || {})[choreKey(dateKey, m.id, c.id)]).length;
    return { memberId: m.id, done, total: list.length, pct: list.length ? done / list.length : 0, allDone: list.length > 0 && done === list.length };
  });
}

// "12h" time from "17:45" → "5:45 pm"
// What the Home agenda shows in the time column: the start time, or for a day of a multi-day event
// "until 10:00 am" (its last day) or "All day" (the days between).
export function agendaTime(e) {
  if (e && e.span && !e.span.first) return e.span.last && e.base.time && e.base.endTime ? `until ${niceTime(e.base.endTime)}` : "All day";
  return niceTime(e && e.time);
}
export function niceTime(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
  if (!m) return "All day";
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "am" : "pm"}`;
}
