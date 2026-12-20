// Home Hub — src/core/planner.js
// "Plan my week", v1.19: the AI sees the whole pantry (by aisle, with what needs using up), the saved
// recipes and the family's tastes, and searches recipe sites for new ideas. What comes back is a set of
// suggestions to check over — each meal says what it uses from the pantry and what we'd need to buy —
// and nothing changes until a parent taps "Use this plan". Pure — no React, no browser.
import { consolidate, sameThing } from "./consolidate.js";
import { findRecipeByTitle } from "./meals.js";
import { convert, findItem, isBabyFood, isHousehold, normalizePantry } from "./pantry.js";
import { guessAisle } from "./shopping.js";
import { recipeLine } from "./tastes.js";

export const PLAN_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const PLAN_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snacks"];
export const SOURCES = ["saved", "web", "idea", "simple"];
const AISLES = ["Produce", "Meat", "Dairy", "Bakery", "Frozen", "Pantry", "Other"];

// Recipe sites the planner may search: a wide spread of Australian and international cooks. Only sites
// that let Anthropic's search read them are listed (checked live 5 Dec 2026). taste.com.au, BBC Good Food,
// delicious., Best Recipes, Kidspot, Allrecipes, Serious Eats, Epicurious, Bon Appétit, Simply Recipes,
// EatingWell and The Guardian refuse it, and one refused site in the list makes the whole search fail.
export const RECIPE_SITES = [
  "recipetineats.com", "womensweeklyfood.com.au", "sbs.com.au", "abc.net.au", "woolworths.com.au", "coles.com.au",
  "donnahay.com.au", "marionskitchen.com", "myfoodbook.com.au", "aldi.com.au", "gourmettraveller.com.au",
  "4ingredients.com.au", "sprinklesandsprouts.com.au", "stayathomemum.com.au",
  "jamieoliver.com", "nigella.com", "budgetbytes.com", "olivemagazine.com", "kitchensanctuary.com", "cafedelites.com",
  "onceuponachef.com", "natashaskitchen.com", "themediterraneandish.com", "justonecookbook.com", "rasamalaysia.com",
  "hot-thai-kitchen.com", "indianhealthyrecipes.com", "loveandlemons.com",
];

// The family's favourite recipe site (1.39.0): the planner uses its recipes first — saved ones, then real ones
// found on the site — before other sites, and makes up its own ideas only as a last resort.
export const FAVOURITE_SITE = { domain: "recipetineats.com", name: "RecipeTin Eats" };
const isFavourite = (r, fav = FAVOURITE_SITE) => !!fav && String((r && r.sourceUrl) || "").toLowerCase().includes(fav.domain);
// A saved recipe for the planner: its main ingredients, with ★ in front when it's from the favourite site.
export const plannerRecipeLine = (r, fav = FAVOURITE_SITE) => (isFavourite(r, fav) ? "★ " : "") + recipeLine(r);
// Favourite-site recipes first, so the AI sees them first.
const favouritesFirst = (list, fav) => [...list.filter((r) => isFavourite(r, fav)), ...list.filter((r) => !isFavourite(r, fav))];

// When the AI service refuses some sites ("The following domains are not accessible…: ['a.com', 'b.com']"),
// the sites it named — so the planner can drop them and search the rest.
export function refusedSites(message) {
  const m = String(message || "").match(/domains are not accessible[^[]*\[([^\]]*)\]/i);
  return m ? m[1].split(",").map((x) => x.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean) : [];
}

// Things every kitchen has — never "needed", never on the shopping list.
const STAPLE = /^(salt|pepper|black pepper|salt and pepper|salt & pepper|water|ice|boiling water|cold water|warm water)$/i;
const isStaple = (name) => STAPLE.test(String(name || "").trim());

const DAY = 86_400_000;
const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / DAY);
const clean = (v, max = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const inStock = (pantry) => normalizePantry(pantry).items.filter((it) => it.amount !== 0);
const foodInStock = (pantry) => inStock(pantry).filter((it) => !isHousehold(it.name));
const amountText = (it) => (it.amount === null ? "" : `${it.about ? "about " : ""}${Math.round(it.amount * 100) / 100}${it.unit ? " " + it.unit : ""}`);

// The whole pantry for the AI, aisle by aisle; fresh things close to their use-by are flagged.
export function pantryForPlanner(pantry, today) {
  const items = foodInStock(pantry); // nappies, wipes and the like aren't the planner's business
  if (!items.length) return "";
  const lines = [];
  for (const aisle of AISLES) {
    const list = items.filter((it) => it.category === aisle).sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) continue;
    lines.push(`${aisle}: ${list.map((it) => {
      const bits = [amountText(it)];
      const d = it.useBy && (it.useByExact || it.category !== "Pantry") ? daysBetween(today, it.useBy) : null;
      if (d !== null && d >= 0 && d <= 4) bits.push(`USE SOON — ${d === 0 ? "today" : `within ${d} day${d === 1 ? "" : "s"}`}`);
      else if (d !== null && d < 0 && it.useByExact) bits.push("PAST ITS USE-BY — check it first");
      if (it.low) bits.push("running low");
      if (isBabyFood(it.name)) bits.push("baby food — only for the baby's own snacks, not family meals");
      const extra = bits.filter(Boolean).join(", ");
      return extra ? `${it.name} (${extra})` : it.name;
    }).join("; ")}`);
  }
  return lines.join("\n");
}

// The shape every suggested meal comes back in.
const MEAL_SHAPE = `{"dish": short name, "from": "saved" | "web" | "idea" | "simple", "url": the recipe page (only for "web"), "uses": [pantry items it uses, named as in the pantry list], "needs": [what we'd have to buy], "kids": {child's name: how to serve it for them} (only if THE FAMILY below lists children)}`;
const FROM_RULES = `"from" means: "saved" = one of our saved recipes (copy its title EXACTLY, without the ★ or the [brackets]); "web" = a real recipe page you found by searching (give its exact url — never make one up); "idea" = a new home-made recipe idea of your own built around what's in the pantry; "simple" = no recipe needed (fruit, toast, yoghurt, leftovers).`;

// The "Plan my week" request.
export function plannerPrompt({ recipes, servings, summary, pantryText, slots = PLAN_SLOTS, recipesForSlot, webSearch, sites = RECIPE_SITES, dateText = "", familyText = "", favourite = FAVOURITE_SITE }) {
  const byMeal = slots.map((s) => `${s}: ${favouritesFirst(recipesForSlot(recipes, s), favourite).map((r) => plannerRecipeLine(r, favourite)).join(" | ") || "none"}`).join("\n");
  const favSearch = favourite && sites.includes(favourite.domain);
  return `Plan a week of family meals, Monday–Sunday: breakfast, lunch, dinner and snacks, for ${servings} people, in Australia.
${dateText ? `${dateText}\n` : ""}${familyText ? `\n${familyText}\n` : ""}
WHAT'S IN OUR PANTRY, FRIDGE AND FREEZER (cook from this first; things marked USE SOON go early in the week):
${pantryText || "(the pantry list is empty)"}

OUR SAVED RECIPES (main ingredients in [brackets]${favourite ? `; ★ = from ${favourite.name}, our favourite recipe site` : ""}):
${byMeal}
${summary ? `\nWHAT WE KNOW ABOUT THIS FAMILY — follow it:\n${summary}\nChoose meals the whole family will enjoy: lean towards what people like and the favourites, keep anyone's dislikes out of shared meals (or say "(no mushrooms for Sam)" in the dish name if it's easy to leave out), and never include a NEVER food.\n` : ""}
HOW TO CHOOSE:
- Build the week around what we already have, so we buy as little as possible. Use the USE SOON things first.
${favourite ? `- ${favourite.name} FIRST: for dinners and lunches, use our ★ saved ${favourite.name} recipes first, then other saved recipes${webSearch && favSearch ? `, then new real recipes from ${favourite.name} (search ${favourite.domain} — from "web" with the page's exact url)` : ""}. ${webSearch ? "Other recipe sites only when" : "New ideas of your own (from \"idea\") only when"} ${favourite.name} has nothing that fits${webSearch ? `, and make up your own ideas (from "idea") only as a last resort` : ""}. Keep variety — don't repeat a dish in the week.` : "- Mix our saved recipes with new ideas so the week has variety."}${webSearch ? `
- Search the web for new dinner (and lunch) recipes that use what we have.${favourite && favSearch ? ` Search ${favourite.domain} first; if you need more, try other sites such as ${sites.filter((x) => x !== favourite.domain).slice(0, 6).join(", ")}.` : ` Spread them across DIFFERENT sites — for example ${sites.slice(0, 8).join(", ")} — not all from one.`} Use up to 4 searches, then stop searching and write the plan.` : `
- Don't give web links.`}
- Balance quick weeknights with a bigger weekend meal. Breakfasts and snacks can be simple.

${FROM_RULES}
Each meal is ${MEAL_SHAPE}. For "simple" meals "uses"/"needs" can be short or empty.
Your final answer must be ONLY JSON, with all seven weekday keys Mon to Sun (in any order), shaped like {"Mon":{"Breakfast":{…},"Lunch":{…},"Dinner":{…},"Snacks":{…}}, … "Sun":{…}${familyText.includes('"Baby"') ? ', "Baby":{…}' : ""}} — no citations or notes inside the JSON.`;
}

// Swap one meal: a single different suggestion for that day and meal.
export function swapPrompt({ day, slot, current, others, recipes, servings, summary, pantryText, recipesForSlot, webSearch, dateText = "", familyText = "", favourite = FAVOURITE_SITE }) {
  return `Suggest one different ${slot.toLowerCase()} for ${day} for a family of ${servings} in Australia, instead of "${current || "nothing"}".${dateText ? `\n${dateText}` : ""}
Don't repeat anything already in this week's plan: ${others.join(", ") || "nothing yet"}.
${familyText ? `\n${familyText.split("\n").filter((l) => !l.includes('"Baby"')).join("\n")}\n` : ""}
WHAT'S IN OUR PANTRY (cook from this first; USE SOON things are best):
${pantryText || "(empty)"}

OUR SAVED RECIPES for ${slot}${favourite ? ` (★ = from ${favourite.name}, our favourite — pick those first)` : ""}: ${favouritesFirst(recipesForSlot(recipes, slot), favourite).map((r) => plannerRecipeLine(r, favourite)).join(" | ") || "none"}
${summary ? `\nWHAT WE KNOW ABOUT THIS FAMILY — follow it (never a NEVER food):\n${summary}\n` : ""}
${webSearch ? `You may search once for a recipe page if that gives a better option${favourite ? ` — search ${favourite.domain} first` : ""}.` : "Don't give web links."}
${FROM_RULES}
Your final answer must be ONLY JSON shaped ${MEAL_SHAPE}`;
}

// One suggested meal from the AI → a clean meal, or null. Checks "uses"/"needs" against the real pantry
// (the AI's guess is only a starting point) and a saved recipe's own ingredients.
export function cleanMeal(raw, recipes, pantry) {
  const m = typeof raw === "string" ? { dish: raw } : raw;
  if (!m || typeof m !== "object") return null;
  const dish = clean(m.dish || m.title || m.name, 80).replace(/^★\s*/, "");
  if (!dish) return null;
  const saved = findRecipeByTitle(recipes, dish);
  let from = SOURCES.includes(m.from) ? m.from : "idea";
  let url = /^https?:\/\/[^\s"]+$/i.test(String(m.url || "").trim()) ? String(m.url).trim() : "";
  if (saved) { from = "saved"; url = ""; }
  else if (from === "saved") from = "idea";       // said "saved" but isn't one of ours
  if (from === "web" && !url) from = "idea";
  if (from !== "web") url = "";
  const items = inStock(pantry);
  const wanted = saved
    ? saved.ingredients.map((i) => i.name)
    : [...(Array.isArray(m.uses) ? m.uses : []), ...(Array.isArray(m.needs) ? m.needs : [])].map((x) => clean(x, 60));
  const uses = [], needs = [];
  for (const name of wanted) {
    if (!name || isStaple(name)) continue;
    const have = findItem(items, name);
    if (have) { if (!uses.includes(have.name)) uses.push(have.name); }
    else if (!needs.some((n) => n.toLowerCase() === name.toLowerCase())) needs.push(name);
  }
  const kids = m.kids && typeof m.kids === "object" && !Array.isArray(m.kids)
    ? Object.fromEntries(Object.entries(m.kids).map(([k, v]) => [clean(k, 30), clean(v, 200)]).filter(([k, v]) => k && v).slice(0, 8)) : {};
  return { dish: saved ? saved.title : dish, from, ...(url ? { url } : {}), uses: uses.slice(0, 12), needs: needs.slice(0, 12), ...(Object.keys(kids).length ? { kids } : {}) };
}

// The AI's week → suggestions { Mon: { Breakfast: meal | null, … }, … }, or null if it isn't a usable week.
export function suggestionsFromAi(json, recipes, pantry) {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const out = {};
  let filled = 0;
  for (const d of PLAN_DAYS) {
    out[d] = {};
    for (const s of PLAN_SLOTS) {
      const meal = cleanMeal(json[d] && json[d][s], recipes, pantry);
      out[d][s] = meal;
      if (meal) filled++;
    }
  }
  return filled >= 7 ? out : null;
}

// Every meal in a set of suggestions, with its day and slot.
export function eachMeal(sugg) {
  const list = [];
  for (const d of PLAN_DAYS) for (const s of PLAN_SLOTS) if (sugg && sugg[d] && sugg[d][s]) list.push({ day: d, slot: s, meal: sugg[d][s] });
  return list;
}

// Plain week plan (dish names) from the suggestions — the shape the planner grid uses.
export function planFromSuggestions(sugg) {
  const plan = {};
  for (const d of PLAN_DAYS) { plan[d] = {}; for (const s of PLAN_SLOTS) plan[d][s] = (sugg && sugg[d] && sugg[d][s] && sugg[d][s].dish) || ""; }
  return plan;
}

export function setSuggestion(sugg, day, slot, meal) {
  const next = {};
  for (const d of PLAN_DAYS) next[d] = { ...(sugg && sugg[d]) };
  next[day][slot] = meal || null;
  return next;
}

// How the week leans on the pantry: meals, pantry items used, and the sites the web ideas came from.
export function planSummary(sugg) {
  const meals = eachMeal(sugg);
  const used = new Set(), sites = new Set();
  for (const { meal } of meals) {
    meal.uses.forEach((u) => used.add(u));
    if (meal.url) { try { sites.add(new URL(meal.url).hostname.replace(/^www\./, "")); } catch { /* skip */ } }
  }
  return { meals: meals.length, pantryUsed: used.size, sites: [...sites], toSave: meals.filter(({ meal, slot }) => needsRecipe(meal, slot)).length };
}

// Which approved meals become saved recipes: web finds are imported, new ideas are written up
// (not "simple" ones, and not snacks).
export function needsRecipe(meal, slot) {
  return !!meal && slot !== "Snacks" && (meal.from === "web" || meal.from === "idea");
}

// After approval: what to buy — only what the pantry doesn't already cover. Saved recipes give exact
// amounts (scaled); other meals give the AI's "needs". Things we have but not enough of are topped up.
export function missingForPlan({ plan, recipes, servings, pantry, sugg, buildList }) {
  const items = inStock(pantry);
  const built = buildList(plan, recipes, servings);
  const out = [];
  let covered = 0;
  for (const it of built.items) {
    if (isStaple(it.name)) continue;
    const have = findItem(items, it.name);
    if (have) {
      const haveAmount = have.amount === null ? null : convert(have.amount, have.unit, it.unit);
      if (haveAmount === null || !it.amount || haveAmount >= it.amount) { covered++; continue; }
      out.push({ ...it, amount: Math.round((it.amount - haveAmount) * 100) / 100, topUp: have.name });
      continue;
    }
    out.push(it);
  }
  for (const { day, slot, meal } of eachMeal(sugg)) {
    const cell = plan[day] && plan[day][slot];
    if (!cell || findRecipeByTitle(recipes, cell)) continue; // a recipe already counted above
    for (const n of meal.needs) {
      if (findItem(items, n) || out.some((o) => sameThing(o.name, n))) continue;
      out.push({ name: n, amount: 0, unit: "", category: guessAisle(n), sources: [cell] });
    }
  }
  return { items: consolidate(out), covered };   // one line per thing (1.34.0)
}

/* ---- tidying the pantry's aisles ---- */
export function pantrySortPrompt(pantry) {
  const list = normalizePantry(pantry).items.map((it) => `${it.id} | ${it.name} | ${it.category}`).join("\n");
  return `These are the items in a family's pantry, fridge and freezer, as "id | name | current aisle":
${list}

Put each item in the right aisle: one of ${AISLES.join(", ")} (Pantry = dry goods, tins, jars, sauces, spices, oils; Other = only non-food or truly unclear).
Respond with ONLY a JSON object of the items whose aisle should CHANGE, like {"pan-12":"Dairy","pan-40":"Produce"}. Leave out items that are already right.`;
}

// The AI's answer → a list of changes [{ id, name, from, to }] (unknown ids, bad aisles and no-ops dropped).
export function aisleChanges(pantry, json) {
  if (!json || typeof json !== "object" || Array.isArray(json)) return [];
  const items = normalizePantry(pantry).items;
  const out = [];
  for (const [id, to] of Object.entries(json)) {
    const it = items.find((x) => x.id === id);
    if (it && AISLES.includes(to) && to !== it.category) out.push({ id, name: it.name, from: it.category, to });
  }
  return out;
}

export function applyAisles(pantry, changes) {
  const p = normalizePantry(pantry);
  const by = new Map(changes.map((c) => [c.id, c.to]));
  return { ...p, items: p.items.map((it) => (by.has(it.id) ? { ...it, category: by.get(it.id) } : it)) };
}

// The JSON out of a planner reply. Web-search replies can have words (even [brackets]) before the
// plan, so look for the week (or the single meal) itself first.
// Find the plan in the AI's reply. The week may start on any day (it's told the week starts today), and
// there may be words before or after it (1.32.1 — a plan starting "Sun" used to be thrown away).
const STARTS = { week: /\{\s*"(Mon|Tue|Wed|Thu|Fri|Sat|Sun)"\s*:/g, meal: /\{\s*"dish"\s*:/g };
// The whole {...} starting at i, matching braces and skipping anything inside strings.
function objectAt(t, i) {
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < t.length; j++) {
    const ch = t[j];
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return t.slice(i, j + 1);
  }
  return null;
}
export function plannerJson(text, kind = "week") {
  const t = String(text || "").replace(/```(?:json)?/gi, "");
  const re = new RegExp(STARTS[kind === "week" ? "week" : "meal"].source, "g");
  const tryParse = (s) => { try { const j = JSON.parse(s); return j && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { return null; } };
  let m;
  while ((m = re.exec(t))) {
    const whole = objectAt(t, m.index);
    const j = (whole && tryParse(whole)) || tryParse(t.slice(m.index, t.lastIndexOf("}") + 1));
    if (j) return j;
  }
  return null;
}
