// Home Hub — src/core/meals.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
// Recipe categories (cuisine, effort), filtering, reading AI recipe replies, and turning the
// week's meal plan into a shopping list.
import { MEAL_SLOTS, normalizeMealPlan, scaleAmount } from "./recipes.js";
import { aggregateShopping } from "./shopping.js";

export const CUISINES = ["Australian", "Italian", "Chinese", "Japanese", "Thai", "Indian", "Mexican", "Mediterranean", "Middle Eastern", "American", "Other"];
export const EFFORTS = [
  { id: "quick", label: "Quick", hint: "20 min or less" },
  { id: "easy", label: "Easy", hint: "everyday cooking" },
  { id: "weekend", label: "Weekend project", hint: "over an hour or fiddly" },
];
export const CATEGORIES = ["Produce", "Meat", "Dairy", "Bakery", "Frozen", "Pantry", "Other"];

export function effortFor(minutes) {
  const m = Number(minutes) || 0;
  if (m && m <= 20) return "quick";
  if (m && m <= 60) return "easy";
  return m ? "weekend" : "easy";
}
// A recipe's effort: what was chosen, otherwise worked out from its cooking time.
export function recipeEffort(r) {
  return EFFORTS.some((e) => e.id === r.effort) ? r.effort : effortFor(r.minutes);
}
export function effortLabel(id) {
  return (EFFORTS.find((e) => e.id === id) || EFFORTS[1]).label;
}

// filter: { meal, cuisine, effort, q } — any can be empty / "All".
export function filterRecipes(recipes, filter = {}) {
  const q = (filter.q || "").trim().toLowerCase();
  const on = (v) => v && v !== "All";
  return recipes.filter((r) => {
    if (on(filter.meal) && !((r.meals && r.meals.length ? r.meals : ["Dinner"]).includes(filter.meal))) return false;
    if (on(filter.cuisine) && (r.cuisine || "Other") !== filter.cuisine) return false;
    if (on(filter.effort) && recipeEffort(r) !== filter.effort) return false;
    if (q) {
      const hay = [r.title, r.cuisine, ...(r.ingredients || []).map((i) => i.name)].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// Pull the JSON out of an AI reply even if it's wrapped in ``` fences or a sentence.
export function extractJson(text) {
  const t = String(text || "").replace(/```(?:json)?/gi, "");
  const starts = [t.indexOf("{"), t.indexOf("[")].filter((i) => i >= 0);
  if (!starts.length) throw new Error("no JSON in reply");
  const start = Math.min(...starts);
  const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (end <= start) throw new Error("no JSON in reply");
  return JSON.parse(t.slice(start, end + 1));
}

// Make an AI- or user-supplied recipe safe to store. Throws if there's no title or no ingredients.
export function normalizeRecipe(raw, extra = {}) {
  if (!raw || typeof raw !== "object") throw new Error("not a recipe");
  const title = String(raw.title || "").trim();
  const ingredients = (Array.isArray(raw.ingredients) ? raw.ingredients : [])
    .map((i) => ({
      name: String((i && i.name) || "").trim(),
      amount: Math.max(0, Number(i && i.amount) || 0),
      unit: String((i && i.unit) || "").trim(),
      category: CATEGORIES.includes(i && i.category) ? i.category : "Other",
    }))
    .filter((i) => i.name);
  if (!title || !ingredients.length) throw new Error("recipe needs a title and ingredients");
  const minutes = Math.max(0, Math.round(Number(raw.minutes) || 0)) || 30;
  const meals = (Array.isArray(raw.meals) ? raw.meals : []).filter((m) => MEAL_SLOTS.includes(m));
  return {
    title,
    servings: Math.max(1, Math.round(Number(raw.servings) || 4)),
    minutes,
    ingredients,
    steps: (Array.isArray(raw.steps) ? raw.steps : []).map((s) => String(s).trim()).filter(Boolean),
    meals: meals.length ? meals : ["Dinner"],
    cuisine: CUISINES.includes(raw.cuisine) ? raw.cuisine : "Other",
    effort: EFFORTS.some((e) => e.id === raw.effort) ? raw.effort : effortFor(minutes),
    ...(raw.sourceUrl ? { sourceUrl: String(raw.sourceUrl) } : {}),
    ...extra,
  };
}

export function findRecipeByTitle(recipes, title) {
  const t = String(title || "").trim().toLowerCase();
  return t ? recipes.find((r) => r.title.trim().toLowerCase() === t) || null : null;
}

// Turn the week's plan into shopping: every planned meal that matches a saved recipe adds its
// ingredients, scaled to `servings`. Meals typed in that aren't saved recipes are listed so you can
// add what they need by hand.
// servings: a number, or (day) => number for portions that change by day (someone away — v1.23.0).
export function buildListFromPlan(plan, recipes, servings) {
  const p = normalizeMealPlan(plan);
  const entries = [], used = [], unmatched = [];
  for (const day of Object.keys(p)) {
    const sv = typeof servings === "function" ? servings(day) : servings;
    for (const slot of MEAL_SLOTS) {
      const cell = (p[day][slot] || "").trim();
      if (!cell) continue;
      const r = findRecipeByTitle(recipes, cell);
      if (!r) { if (!unmatched.includes(cell)) unmatched.push(cell); continue; }
      used.push(r.title);
      for (const ing of r.ingredients) {
        entries.push({
          name: ing.name, unit: ing.unit, category: ing.category || "Other", recipe: r.title,
          amount: ing.amount ? scaleAmount(ing.amount, r.servings, sv || r.servings) : 0,
        });
      }
    }
  }
  return { items: aggregateShopping(entries), meals: used.length, recipes: [...new Set(used)], unmatched };
}

export function woolworthsSearchUrl(name) {
  return "https://www.woolworths.com.au/shop/search/products?searchTerm=" + encodeURIComponent(String(name || "").trim());
}

// "400 g spaghetti | Pantry", "1/2 cup milk", "2 large eggs", "salt" → ingredient.
// Only real units count as units, so "2 large eggs" is 2 × "large eggs".
export const UNITS = ["g", "kg", "mg", "ml", "l", "tsp", "tbsp", "cup", "cups", "oz", "lb", "pinch", "bunch", "bunches", "can", "cans",
  "tin", "tins", "clove", "cloves", "slice", "slices", "whole", "piece", "pieces", "pkt", "packet", "packets", "jar", "sprig", "sprigs", "handful"];
export function parseIngredientLine(line) {
  const [main, cat] = String(line).split("|").map((s) => s.trim());
  if (!main) return null;
  const category = CATEGORIES.includes(cat) ? cat : "Other";
  const m = main.match(/^(\d+\s+\d+\s*\/\s*\d+|\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)\s+(.+)$/); // mixed fraction first
  if (!m) return { name: main, amount: 0, unit: "", category };
  const num = m[1].trim();
  let amount;
  const mixed = num.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/), frac = num.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (mixed) amount = +mixed[1] + mixed[2] / mixed[3];
  else if (frac) amount = frac[1] / frac[2];
  else amount = parseFloat(num);
  amount = Math.round(amount * 100) / 100;
  const rest = m[2].trim();
  const [first, ...others] = rest.split(/\s+/);
  if (others.length && UNITS.includes(first.toLowerCase())) return { name: others.join(" "), amount, unit: first.toLowerCase(), category };
  return { name: rest, amount, unit: "", category };
}

// How an amount should read on a shopping list: whole eggs and lemons (rounded up — you can't buy a
// third of an egg), grams/ml to the nearest 5, spoons and cups to the nearest quarter.
// The exact amount stays stored, so merging stays accurate; this only changes what's shown.
const COUNTABLE = ["", "whole", "piece", "pieces", "can", "cans", "tin", "tins", "clove", "cloves", "slice", "slices", "bunch", "bunches", "pkt", "packet", "packets", "jar", "sprig", "sprigs", "handful"];
export function friendlyAmount(amount, unit) {
  const a = Number(amount) || 0;
  if (!a) return "";
  const u = String(unit || "").toLowerCase();
  let v;
  if (COUNTABLE.includes(u)) v = Math.ceil(a - 1e-9);
  else if (u === "g" || u === "ml") v = a < 10 ? Math.round(a * 10) / 10 : Math.round(a / 5) * 5;
  else if (u === "kg" || u === "l") v = Math.max(0.1, Math.round(a * 10) / 10);
  else if (["cup", "cups", "tbsp", "tsp"].includes(u)) v = Math.max(0.25, Math.round(a * 4) / 4);
  else v = Math.round(a * 100) / 100;
  return String(v);
}
export function shoppingLabel(item) {
  const one = (amount, unit) => { const n = friendlyAmount(amount, unit); return n ? `${n}${unit ? " " + unit : ""}` : ""; };
  // "3 cloves + 20 g" when the same thing came in amounts that don't add up (1.34.0)
  return [one(item.amount, item.unit), ...(Array.isArray(item.also) ? item.also.map((p) => one(p.amount, p.unit)) : [])].filter(Boolean).join(" + ");
}

/* ---- recipes from websites (ingredients and method, credited, with a link back) ---- */
const SITE_NAMES = { "recipetineats.com": "RecipeTin Eats", "taste.com.au": "taste.com.au", "bbcgoodfood.com": "BBC Good Food", "delicious.com.au": "delicious.", "allrecipes.com": "Allrecipes", "jamieoliver.com": "Jamie Oliver", "sbs.com.au": "SBS Food", "abc.net.au": "ABC Everyday" };
export function siteName(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; }
  const known = Object.keys(SITE_NAMES).find((d) => host === d || host.endsWith("." + d));
  return known ? SITE_NAMES[known] : host;
}
// The same page however it was copied: no "www.", no tracking bits, no trailing slash.
export function linkKey(url) {
  try {
    const u = new URL(url);
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch { return ""; }
}
// A pasted list of links (one per line, or mixed in with other text) → the ones to import.
export function parseLinks(text, recipes = [], max = 30) {
  const have = new Set(recipes.map((r) => r.sourceUrl && linkKey(r.sourceUrl)).filter(Boolean));
  const seen = new Set();
  const todo = [], already = [];
  for (const raw of String(text || "").match(/https?:\/\/[^\s<>"')]+/gi) || []) {
    const url = raw.replace(/[.,;]+$/, "");
    const key = linkKey(url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    (have.has(key) ? already : todo).push(url);
  }
  return { todo: todo.slice(0, max), already, extra: Math.max(0, todo.length - max) };
}
