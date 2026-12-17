// Home Hub — src/core/pantry.js
// What's in the cupboard and fridge: how much is left, when fresh food should be used by, how fast
// the family gets through things, and what to buy again. Pure — no React, no browser.
//
// Shape (synced as the "pantry" collection):
//   { items: [ { id, name, amount, unit, category, start, boughtOn, useBy, low,
//                buys: [{ ref, date, amount }],   ← what came in (ref = shopping item id, so an untick can take it back)
//                uses: [{ date, amount, ref }] } ],  ← what recipes used (ref = the dinner it went into)
//     cooked: { [mealId]: "dish" } }                ← dinners already taken off the pantry
// useBy: the date to use it by — an estimate from typical shelf life, or the exact date off the pack
// when useByExact is true (since 1.21.0; an exact date is never replaced by an estimate).
// amount: in the item's own unit; null = "some" (amount unknown).
import { guessAisle } from "./shopping.js";

const DAY = 86_400_000;
const KEEP_EVENTS = 40;

/* ---------------- units ---------------- */
const MASS = { g: 1, kg: 1000, mg: 0.001, oz: 28.35, lb: 453.6 };
const VOLUME = { ml: 1, l: 1000, litre: 1000, litres: 1000, tsp: 5, tbsp: 15, cup: 250, cups: 250 };
const COUNT = ["", "whole", "each", "piece", "pieces", "can", "cans", "tin", "tins", "jar", "pkt", "packet", "packets", "bunch", "bunches", "slice", "slices", "clove", "cloves", "dozen"];
export const unitKind = (u) => { const x = String(u || "").toLowerCase(); return x in MASS ? "mass" : x in VOLUME ? "volume" : COUNT.includes(x) ? "count" : "other:" + x; };
const toBase = (amount, unit) => { const u = String(unit || "").toLowerCase(); return u in MASS ? amount * MASS[u] : u in VOLUME ? amount * VOLUME[u] : u === "dozen" ? amount * 12 : amount; };
const fromBase = (base, unit) => { const u = String(unit || "").toLowerCase(); return u in MASS ? base / MASS[u] : u in VOLUME ? base / VOLUME[u] : u === "dozen" ? base / 12 : base; };
// An amount in another unit, or null when they can't be compared (cups of rice vs a 1 kg bag).
export function convert(amount, fromUnit, toUnit) {
  if (amount === null || amount === undefined) return null;
  const a = unitKind(fromUnit), b = unitKind(toUnit);
  if (a !== b) return null;
  return fromBase(toBase(Number(amount) || 0, fromUnit), toUnit);
}
const round = (n) => (n === null ? null : Math.round(n * 100) / 100);

/* ---------------- names ---------------- */
const NOISE = /\b(fresh|large|small|medium|chopped|diced|sliced|minced|grated|finely|roughly|peeled|ripe|organic|free[- ]range|lean|boneless|skinless|extra virgin|plain|full cream|lite|light|reduced fat|woolworths|coles|aldi|homebrand|essentials|macro|select|pack|packet|pkt|bag|bottle|tub|block)\b/g;
export function nameKey(name) {
  return String(name || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z\s]/g, " ").replace(NOISE, " ")
    .split(/\s+/).filter(Boolean).map((w) => w.replace(/(ies)$/, "y").replace(/(oes)$/, "o").replace(/([^s])s$/, "$1")).join(" ").trim();
}
// Words that make a different product: "coconut milk" isn't milk, "chicken stock" isn't chicken.
const DIFFERENT = /\b(coconut|almond|soy|oat|rice|peanut|stock|broth|powder|paste|sauce|condensed|evaporated|cream|vinegar|juice|zest|oil|seed|flake|cube|noodle|cracker|cake|chip|bar|biscuit|cookie|pudding|nibble|pouch|meltie|puff|rusk|jelly|lolly|lollie|ice block|yoghurt|yogurt|passata|ketchup|sausage|kit|dressing|chocolate|cheese)\b/g;
// Baby and toddler food ("… pouch 4m+", "melties 36m+") is for the little one: it only ever matches its own
// name, never a recipe's "sweet potato" or "berries" (fixed in 1.19.3).
// Things that aren't food (nappies, wipes, tissues, a mop refill…) are never a recipe's ingredient.
export const isHousehold = (name) => /\b(nappy|nappies|wipes|tissues?|mop|sticky tape|sellotape|body wash|shampoo|conditioner|soap|detergent|dishwashing|laundry|toilet paper|paper towels?|cling wrap|foil|bin bags?|batteries|stainless steel bottle|water bottle|effervescent tablets|toothpaste|toothbrush)\b/i.test(String(name || ""));
export const isBabyFood = (name) => /\b\d{1,2}\s?m\s?\+|\b(pouch|pouches|melties|teething|rusks?|toddler|infant|baby food|baby cereal|formula)\b/i.test(String(name || ""));
const extraWords = (long, short) => long.split(" ").filter((w) => !short.split(" ").includes(w)).join(" ");
// The pantry item a recipe ingredient (or a bought thing) refers to: same name, or one name inside the
// other when the extra words don't make it a different product ("chicken thigh fillets" → "Chicken thighs").
export function findItem(items, name) {
  const k = nameKey(name);
  if (!k) return null;
  const inside = (a, b) => ` ${a} `.includes(` ${b} `) && !extraWords(a, b).match(DIFFERENT);
  const exact = items.find((i) => nameKey(i.name) === k);
  if (exact) return exact;
  // Otherwise the closest name that contains the other (fewest extra words), never baby food or household things.
  let best = null, bestExtra = Infinity;
  for (const i of items) {
    const ik = nameKey(i.name);
    if (!ik || isBabyFood(i.name) || isHousehold(i.name)) continue;
    const extra = inside(k, ik) ? extraWords(k, ik) : inside(ik, k) ? extraWords(ik, k) : null;
    if (extra === null) continue;
    const n = extra ? extra.split(" ").length : 0;
    if (n < bestExtra) { best = i; bestExtra = n; }
  }
  return best;
}

/* ---------------- typical shelf life and pack sizes (rough, for home use) ---------------- */
const SHELF = [
  [/frozen|ice cream/, 120], [/\bcan\b|\btin\b|canned|tinned|chickpea|lentil|kidney bean|coconut milk|tomato paste|passata|condensed|evaporated/, 365],
  [/stock|broth|oil|vinegar|soy|sauce|honey|jam|peanut butter|vegemite|spice|paprika|cumin|salt|pepper\b|curry paste|powder|cube/, 270],
  [/rice|pasta|spaghetti|noodle|flour|sugar|oat|cereal|quinoa|couscous|breadcrumb/, 270],
  [/\bmilk\b/, 7], [/\bcream\b/, 10], [/yog(h)?urt/, 14], [/\bbutter\b/, 60], [/\begg/, 28], [/parmesan|cheddar|tasty cheese|hard cheese/, 45], [/\bcheese\b/, 21],
  [/\bbread\b|\broll\b|bun\b|baguette|sourdough/, 5], [/wrap|tortilla|pita/, 14],
  [/mince|chicken|beef|lamb|pork|steak|fish|salmon|prawn|seafood/, 3], [/sausage/, 4], [/bacon|ham\b/, 10],
  [/lettuce|spinach|salad|rocket|basil|coriander|parsley|mint\b|herb/, 5], [/berr/, 4], [/banana|avocado|mushroom/, 5],
  [/tomato|capsicum|zucchini|cucumber|broccoli|cauliflower|bean\b|corn\b/, 7], [/apple|orange|lemon|lime|carrot|celery/, 21],
  [/potato|sweet potato|pumpkin|onion/, 30], [/garlic|ginger/, 45], [/peas\b/, 120],
];
const SHELF_BY_AISLE = { Produce: 7, Meat: 3, Dairy: 10, Bakery: 5, Frozen: 120, Pantry: 270, Other: 90 };
export function shelfLifeDays(name, category) {
  const n = String(name || "").toLowerCase();
  if (/frozen/.test(n) || category === "Frozen") return 120;
  for (const [re, d] of SHELF) if (re.test(n)) return d;
  return SHELF_BY_AISLE[category] || 90;
}
// When the shopping list says just "Milk", assume the usual pack (labelled "about").
const PACKS = [
  [/\bmilk\b/, 2, "l"], [/\bcream\b/, 300, "ml"], [/yog(h)?urt/, 1, "kg"], [/\bbutter\b/, 250, "g"], [/\begg/, 12, ""], [/\bcheese\b/, 500, "g"],
  [/\bbread\b/, 1, ""], [/rice\b/, 1, "kg"], [/pasta|spaghetti|penne/, 500, "g"], [/flour/, 1, "kg"], [/sugar/, 1, "kg"], [/\boats?\b/, 750, "g"],
  [/olive oil|\boil\b/, 750, "ml"], [/chicken (thigh|breast)/, 1, "kg"], [/mince/, 500, "g"], [/banana/, 6, ""], [/apple/, 6, ""], [/onion/, 1, "kg"], [/potato/, 2, "kg"],
];
export function typicalPack(name) {
  const n = String(name || "").toLowerCase();
  for (const [re, amount, unit] of PACKS) if (re.test(n)) return { amount, unit };
  return null;
}

/* ---------------- the pantry ---------------- */
export const emptyPantry = () => ({ items: [], cooked: {} });
const num = (v) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? null : Math.max(0, Number(v)));
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));

export function normalizePantry(raw) {
  const p = emptyPantry();
  if (!raw || typeof raw !== "object") return p;
  const seen = new Set();
  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    if (!it || typeof it !== "object") continue;
    const name = String(it.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
    const id = String(it.id || "");
    if (!name || !id || seen.has(id)) continue;
    seen.add(id);
    const events = (list) => (Array.isArray(list) ? list : []).filter((e) => e && isDate(e.date)).map((e) => ({ date: e.date, amount: num(e.amount), ...(e.ref ? { ref: String(e.ref) } : {}) })).slice(-KEEP_EVENTS);
    p.items.push({
      id, name, amount: num(it.amount), unit: String(it.unit || "").toLowerCase().slice(0, 12),
      category: ["Produce", "Meat", "Dairy", "Bakery", "Frozen", "Pantry", "Other"].includes(it.category) ? it.category : guessAisle(name),
      start: num(it.start), boughtOn: isDate(it.boughtOn) ? it.boughtOn : null, useBy: isDate(it.useBy) ? it.useBy : null,
      low: !!it.low, about: !!it.about, useByExact: !!(it.useByExact && isDate(it.useBy)), buys: events(it.buys), uses: events(it.uses),
    });
  }
  // "meal-<date>" = dinners logged on the Recipes page; "ate:<date>:<slot>" = meals marked on the week plan (1.35.0)
  if (raw.cooked && typeof raw.cooked === "object") for (const [k, v] of Object.entries(raw.cooked)) if (/^(meal-\d{4}-\d{2}-\d{2}|ate:\d{4}-\d{2}-\d{2}:(Breakfast|Lunch|Dinner|Snacks))$/.test(k)) p.cooked[k] = String(v || "");
  return p;
}

const addDays = (date, n) => new Date(Date.parse(date + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / DAY);

// Something came in (bought, read off a receipt or a photo, or typed): top up what's there, or add it.
// { name, amount, unit, category } — amount 0/null with a known usual pack uses the pack ("about").
export function addStock(pantry, things, date, newId) {
  const p = normalizePantry(pantry);
  for (const t of things) {
    const name = String(t.name || "").trim();
    if (!name) continue;
    let amount = num(t.amount) || null, unit = String(t.unit || "").toLowerCase(), about = false;
    if (!amount) { const pack = typicalPack(name); if (pack) { amount = pack.amount; unit = pack.unit; about = true; } }
    const category = t.category && t.category !== "Other" ? t.category : guessAisle(name);
    const existing = findItem(p.items, name);
    const ref = t.ref ? { ref: String(t.ref) } : {};
    if (existing) {
      const add = amount === null ? null : convert(amount, unit, existing.unit);
      const buy = { date, amount: add === null ? null : round(add), ...ref }; // in the item's own unit, so an undo is exact
      if (existing.amount !== null && add !== null) existing.amount = round(existing.amount + add);
      else if (existing.amount === null && add === null) existing.amount = null;
      else if (amount !== null && existing.amount === null) { existing.amount = amount; existing.unit = unit; }
      // incompatible units with a known amount: keep the old figure, mark it as an estimate
      else existing.about = true;
      existing.start = existing.amount;
      existing.boughtOn = date;
      const given = isDate(t.useBy) ? t.useBy : null;
      const keepExact = existing.useByExact && existing.useBy >= date && (!given || existing.useBy <= given); // the older pack goes off first
      if (keepExact) { /* unchanged */ }
      else if (given) { existing.useBy = given; existing.useByExact = true; }
      else { existing.useBy = addDays(date, shelfLifeDays(existing.name, existing.category)); existing.useByExact = false; }
      existing.low = false;
      existing.about = existing.about || about;
      existing.buys = [...existing.buys, buy].slice(-KEEP_EVENTS);
    } else {
      const given = isDate(t.useBy) ? t.useBy : null;
      p.items.push({ id: newId(), name, amount, unit, category, start: amount, boughtOn: date, useBy: given || addDays(date, shelfLifeDays(name, category)), useByExact: !!given, low: false, about, buys: [{ date, amount, ...ref }], uses: [] });
    }
  }
  return p;
}

// A shopping-list tick taken back: undo exactly what that tick added.
export function undoStock(pantry, ref) {
  const p = normalizePantry(pantry);
  for (const it of p.items) {
    const buy = it.buys.find((b) => b.ref === ref);
    if (!buy) continue;
    it.buys = it.buys.filter((b) => b !== buy);
    if (it.amount !== null && buy.amount !== null) it.amount = round(Math.max(0, it.amount - buy.amount));
    if (!it.buys.length && !it.uses.length) p.items = p.items.filter((x) => x !== it);
  }
  return p;
}

// A recipe was cooked: take its ingredients (scaled to how many were cooked for) off the pantry.
export function useRecipe(pantry, recipe, servings, date, ref, sign = 1) {
  const p = normalizePantry(pantry);
  const scale = recipe.servings ? (servings || recipe.servings) / recipe.servings : 1;
  for (const ing of recipe.ingredients || []) {
    const it = findItem(p.items, ing.name);
    if (!it) continue;
    const need = ing.amount ? convert(ing.amount * scale, ing.unit, it.unit) : null;
    if (sign > 0) {
      it.uses = [...it.uses, { date, amount: need === null ? null : round(need), ...(ref ? { ref } : {}) }].slice(-KEEP_EVENTS);
      if (it.amount !== null && need !== null) it.amount = round(Math.max(0, it.amount - need));
    } else { // undo: a dinner changed to something else
      const use = it.uses.find((u) => u.ref === ref);
      if (!use) continue;
      it.uses = it.uses.filter((u) => u !== use);
      if (it.amount !== null && use.amount !== null) it.amount = round(it.amount + use.amount);
    }
  }
  return p;
}

// Keep the pantry in step with dinners logged on the Recipes page (tastes.meals): each new dinner that's a
// saved recipe is taken off once; if a dinner is changed to something else, the old one is put back.
export function syncCooked(pantry, meals, recipes, servings, since) {
  let p = normalizePantry(pantry);
  const find = (dish) => recipes.find((r) => r.title.trim().toLowerCase() === String(dish || "").trim().toLowerCase());
  for (const m of meals || []) {
    if (since && m.date < since) continue; // nothing before the pantry existed
    const done = p.cooked[m.id];
    if (done !== undefined && done.toLowerCase() === m.dish.toLowerCase()) continue;
    if (done) { const old = find(done); if (old) p = useRecipe(p, old, servings, m.date, m.id, -1); }
    const r = find(m.dish);
    if (r) p = useRecipe(p, r, servings, m.date, m.id, 1);
    p.cooked = { ...p.cooked, [m.id]: m.dish };
  }
  const dayOf = (k) => k.replace(/^ate:|^meal-/, "");
  const keys = Object.keys(p.cooked).sort((a, b) => dayOf(a).localeCompare(dayOf(b))).slice(-160);
  p.cooked = Object.fromEntries(keys.map((k) => [k, p.cooked[k]]));
  return p;
}

// How it's going for one item: days to its use-by, and when it runs out at the recent rate of use.
export function itemStatus(item, today) {
  const daysToUseBy = item.useBy ? daysBetween(today, item.useBy) : null;
  const recent = item.uses.filter((u) => u.amount !== null && daysBetween(u.date, today) <= 28 && daysBetween(u.date, today) >= 0);
  const firstDay = recent.length ? Math.min(...recent.map((u) => daysBetween(u.date, today))) : null;
  const span = Math.max(7, firstDay || 0, item.boughtOn ? Math.min(28, daysBetween(item.boughtOn, today)) : 0);
  const perDay = recent.length ? recent.reduce((s, u) => s + u.amount, 0) / span : 0;
  const runsOutDays = item.amount !== null && perDay > 0 ? Math.floor(item.amount / perDay) : null;
  const fraction = item.amount !== null && item.start ? item.amount / item.start : null;
  let level = "ok", reason = "";
  if (item.amount === 0) { level = "out"; reason = "Used up"; }
  else if (item.low) { level = "low"; reason = "Marked as running low"; }
  else if (daysToUseBy !== null && daysToUseBy < 0) { level = "expiring"; reason = "Past its use-by — check it"; }
  else if (daysToUseBy !== null && daysToUseBy <= (item.useByExact ? 3 : 2) && (item.useByExact || item.category !== "Pantry")) { level = "expiring"; reason = daysToUseBy === 0 ? "Use today" : `Use within ${daysToUseBy} day${daysToUseBy === 1 ? "" : "s"}`; }
  else if (runsOutDays !== null && runsOutDays <= 4) { level = "low"; reason = runsOutDays <= 0 ? "About to run out" : `Runs out in about ${runsOutDays} day${runsOutDays === 1 ? "" : "s"}`; }
  else if (fraction !== null && fraction <= 0.15) { level = "low"; reason = "Nearly gone"; }
  return { daysToUseBy, runsOutDays, perDay: round(perDay), fraction, level, reason };
}

// What to buy again, worst first (used up → low → expiring).
export function suggestions(pantry, today) {
  const order = { out: 0, low: 1, expiring: 2 };
  return normalizePantry(pantry).items
    .map((it) => ({ item: it, status: itemStatus(it, today) }))
    .filter((x) => x.status.level !== "ok")
    .sort((a, b) => order[a.status.level] - order[b.status.level] || a.item.name.localeCompare(b.item.name));
}

// For "Plan my week": fresh things to use up soon.
export function useUpSoon(pantry, today, days = 4) {
  return normalizePantry(pantry).items
    .filter((it) => it.amount !== 0 && it.useBy && (it.useByExact || it.category !== "Pantry") && daysBetween(today, it.useBy) >= 0 && daysBetween(today, it.useBy) <= days)
    .sort((a, b) => (a.useBy < b.useBy ? -1 : 1))
    .map((it) => it.name);
}

// Set (or clear) an item's exact use-by / best-before date. Clearing goes back to the estimate.
export function setUseBy(pantry, id, date, today) {
  const p = normalizePantry(pantry);
  return { ...p, items: p.items.map((it) => {
    if (it.id !== id) return it;
    if (isDate(date)) return { ...it, useBy: date, useByExact: true };
    const from = it.boughtOn || today;
    return { ...it, useBy: isDate(from) ? addDays(from, shelfLifeDays(it.name, it.category)) : null, useByExact: false };
  }) };
}

// Items read by the AI (receipt / shelf photo) or typed → clean things to add. Drops bags, totals, discounts.
const NOT_FOOD = /\b(total|subtotal|gst|eftpos|change|cash|card|savings?|discount|rewards?|points|bag|bags|deposit|rounding|balance)\b/i;
export function cleanFoundItems(list) {
  return (Array.isArray(list) ? list : [])
    .map((x) => ({ name: String((x && x.name) || "").replace(/\s+/g, " ").trim().slice(0, 60), amount: num(x && x.amount), unit: String((x && x.unit) || "").toLowerCase().trim().slice(0, 12), category: x && x.category, ...(isDate(x && x.useBy) ? { useBy: x.useBy } : {}) }))
    .filter((x) => x.name && !NOT_FOOD.test(x.name));
}

export function pantryPhotoPrompt(kind) {
  const what = kind === "receipt"
    ? "This is a photo of a supermarket receipt (or online order). List each food or household grocery item bought. Turn abbreviations into plain names (e.g. \"WW FC MILK 2L\" → name \"Full cream milk\", amount 2, unit \"l\"). Leave out bags, totals, discounts and payments."
    : "This is a photo of a pantry shelf, fridge or freezer. List each food item you can clearly see, with a rough amount if you can tell (e.g. a 1 kg bag of rice, 2 L of milk, 6 eggs); otherwise amount 0.";
  return `${what}
Respond with ONLY a JSON array like [{"name":"Basmati rice","amount":1,"unit":"kg","category":"Pantry"}].
unit is one of g, kg, ml, l, or "" for a count. category is one of Produce, Meat, Dairy, Bakery, Frozen, Pantry, Other.`;
}

/* ---------------- "In pantry" from a shopping review (1.34.0) ---------------- */
// "We've got 200 g of that": the pantry now holds that much (a stocktake, not a purchase). If the item is
// already in the pantry its amount is set to this (in its own unit where they convert); otherwise it's added.
// → { pantry, undo } — undo puts back exactly what was there.
export function setOnHand(pantry, thing, date, newId) {
  const p = normalizePantry(pantry);
  const name = String((thing && thing.name) || "").trim();
  const amount = num(thing && thing.amount);
  if (!name || amount === null || amount < 0) return { pantry: p, undo: null };
  const unit = String(thing.unit || "").toLowerCase();
  const existing = findItem(p.items, name);
  if (existing) {
    const prev = JSON.parse(JSON.stringify(existing));
    const conv = convert(amount, unit, existing.unit);
    if (conv !== null) existing.amount = round(conv);
    else { existing.amount = amount; existing.unit = unit; }
    existing.start = Math.max(existing.start || 0, existing.amount);
    existing.low = false; existing.about = false;
    return { pantry: p, undo: { id: existing.id, prev } };
  }
  const category = thing.category && thing.category !== "Other" ? thing.category : guessAisle(name);
  const id = newId();
  p.items.push({ id, name, amount, unit, category, start: amount, boughtOn: date, useBy: addDays(date, shelfLifeDays(name, category)), useByExact: false, low: false, about: false, buys: [], uses: [] });
  return { pantry: p, undo: { id, prev: null } };
}
export function undoOnHand(pantry, undo) {
  const p = normalizePantry(pantry);
  if (!undo || !undo.id) return p;
  if (!undo.prev) p.items = p.items.filter((i) => i.id !== undo.id);
  else p.items = p.items.map((i) => (i.id === undo.id ? normalizePantry({ items: [undo.prev] }).items[0] || i : i));
  return p;
}
// How much still needs buying once some is on hand: a number in the needed unit (0 = nothing to buy),
// or null when the two can't be compared (then it's left to the person).
export function stillToBuy(need, have) {
  if (!need || !(Number(need.amount) > 0)) return 0;
  const h = convert(Number(have.amount) || 0, have.unit, need.unit);
  if (h === null) return null;
  return Math.max(0, round(Number(need.amount) - h));
}

/* ---------------- what was actually cooked, from the week plan (1.35.0) ---------------- */
// Take back everything used under one ref (a meal marked earlier, now changed).
export function undoUses(pantry, ref) {
  const p = normalizePantry(pantry);
  for (const it of p.items) {
    const mine = it.uses.filter((u) => u.ref === ref);
    if (!mine.length) continue;
    for (const u of mine) if (it.amount !== null && u.amount !== null) it.amount = round(it.amount + u.amount);
    it.uses = it.uses.filter((u) => u.ref !== ref);
  }
  return p;
}
// Pantry items used by a meal that isn't a saved recipe: [{ id, amount }] in each item's own unit
// (amount null = "some", which notes the use without changing the amount).
export function useItems(pantry, used, date, ref) {
  const p = normalizePantry(pantry);
  for (const u of used || []) {
    const it = p.items.find((i) => i.id === u.id);
    if (!it) continue;
    const amount = num(u.amount);
    it.uses = [...it.uses, { date, amount, ...(ref ? { ref } : {}) }].slice(-KEEP_EVENTS);
    if (it.amount !== null && amount !== null) it.amount = round(Math.max(0, it.amount - amount));
  }
  return p;
}
