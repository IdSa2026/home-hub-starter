// Home Hub — src/core/recipes.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.

export function scaleAmount(amount, baseServings, targetServings) {
  if (!amount || !baseServings || !targetServings) return amount || 0;
  const v = (amount * targetServings) / baseServings;
  return Math.round(v * 100) / 100;
}

// ---- meals ----
export const MEAL_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snacks"];

export function recipesForMeal(recipes, slot) {
  if (!slot) return recipes;
  return recipes.filter((r) => (r.meals && r.meals.length ? r.meals.includes(slot) : slot === "Dinner"));
}

export function emptyMealPlan() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const plan = {};
  for (const d of days) { plan[d] = {}; for (const s of MEAL_SLOTS) plan[d][s] = ""; }
  return plan;
}

// Upgrade an old-style plan ({Mon:"..."}) to the slot-based shape.
export function normalizeMealPlan(plan) {
  const base = emptyMealPlan();
  if (!plan) return base;
  for (const day of Object.keys(base)) {
    const v = plan[day];
    if (typeof v === "string") base[day].Dinner = v;
    else if (v && typeof v === "object") for (const s of MEAL_SLOTS) base[day][s] = v[s] || "";
  }
  return base;
}

// The AI's week plan → a meal plan, or null when the reply isn't a usable plan (so the current plan
// is kept and the family is told, instead of being wiped by an empty one — fixed in 1.10.2).
export function planFromAi(json) {
  const plan = normalizeMealPlan(json && typeof json === "object" && !Array.isArray(json) ? json : null);
  const filled = Object.values(plan).reduce((n, day) => n + Object.values(day).filter((v) => typeof v === "string" && v.trim()).length, 0);
  return filled >= 7 ? plan : null; // at least a meal a day
}
