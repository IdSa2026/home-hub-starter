// Home Hub — src/core/cooked.js (1.35.0)
// After the week is planned: what was actually cooked. "We had this" or "We had something else" on any meal
// (today or the last couple of days) takes the right things off the pantry — and changing it later puts the
// earlier meal's things back first, so nothing is taken twice. Dinners also stay in step with the dinner log
// on the Recipes page (its "meal-<date>" record is set too, so that log doesn't take them off again).
// Pure — no browser.
import { addDaysKey, weekdayIndex } from "./dates.js";
import { normalizePantry, undoUses, useItems, useRecipe } from "./pantry.js";
import { normalizeMealPlan } from "./recipes.js";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const ateKey = (date, slot) => `ate:${date}:${slot}`;
export const COOKED_BACK_DAYS = 2;   // today, yesterday and the day before

// The plan is by weekday; the date a day's meal was (or is) eaten: its most recent date up to today.
// → { date, ago } (ago 0 = today). Only today and the last couple of days can be marked as cooked.
export function cellDate(day, todayKey) {
  const ago = (weekdayIndex(todayKey) - DAYS.indexOf(day) + 7) % 7;
  return { date: addDaysKey(todayKey, -ago), ago };
}
export const canMarkCooked = (day, todayKey) => DAYS.includes(day) && cellDate(day, todayKey).ago <= COOKED_BACK_DAYS;

// What's been marked on the plan for a meal: the dish name, or null.
export const cookedDish = (pantry, date, slot) => normalizePantry(pantry).cooked[ateKey(date, slot)] || null;

// Record what was cooked: { date, slot, dish, recipe?, servings?, items? [{ id, amount }] }.
export function recordCooked(pantry, { date, slot, dish, recipe, servings, items }) {
  const key = ateKey(date, slot);
  let p = undoUses(pantry, key);
  if (slot === "Dinner") p = undoUses(p, `meal-${date}`);
  if (recipe) p = useRecipe(p, recipe, servings, date, key, 1);
  if (items && items.length) p = useItems(p, items, date, key);
  const name = String(dish || "").trim().slice(0, 80);
  p.cooked = { ...p.cooked, [key]: name, ...(slot === "Dinner" ? { [`meal-${date}`]: name } : {}) };
  return p;
}
// Take it back (marked by mistake): everything it took is put back. For a dinner, the dinner log's own record
// ("meal-<date>") stays, so the Recipes page doesn't quietly take it off again.
export function unrecordCooked(pantry, date, slot) {
  let p = undoUses(pantry, ateKey(date, slot));
  if (slot === "Dinner") p = undoUses(p, `meal-${date}`);
  const cooked = { ...p.cooked };
  delete cooked[ateKey(date, slot)];
  p.cooked = cooked;
  return p;
}

// Days the planned meal could move to: that meal empty on the day, soonest first → [{ day, ahead }].
export function freeDaysFor(plan, slot, fromDay, todayKey) {
  const p = normalizeMealPlan(plan), t = weekdayIndex(todayKey);
  return DAYS.filter((d) => d !== fromDay && !p[d][slot]).map((d) => ({ day: d, ahead: (DAYS.indexOf(d) - t + 7) % 7 })).sort((a, b) => a.ahead - b.ahead);
}
// The plan after "we had something else": the actual dish in its place, and the planned one moved (or dropped).
export function planAfterSwap(plan, day, slot, actual, moveTo) {
  const p = normalizeMealPlan(plan);
  const planned = p[day][slot];
  p[day][slot] = String(actual || "").trim();
  if (moveTo && planned && DAYS.includes(moveTo) && !p[moveTo][slot]) p[moveTo][slot] = planned;
  return p;
}
