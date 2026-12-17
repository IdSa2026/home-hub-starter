// Home Hub — src/core/consolidate.js (1.34.0)
// One line per thing on a shopping list. Duplicates are the same thing written differently
// ("Chicken thighs" / "chicken thigh fillets, diced"), and their amounts are added up when the units can be
// (500 g + 1 kg → 1.5 kg; 2 tbsp + 1 tsp). Amounts that can't be added (3 cloves of garlic and 20 g of garlic)
// stay on the one line as "3 cloves + 20 g" (the extra parts are kept in `also`). Pure — no browser.
import { nameKey, unitKind } from "./pantry.js";
import { friendlyAmount } from "./meals.js";

const MASS = { g: 1, kg: 1000, mg: 0.001, oz: 28.35, lb: 453.6 };
const VOLUME = { ml: 1, l: 1000, litre: 1000, litres: 1000, tsp: 5, tbsp: 15, cup: 250, cups: 250 };
// Counts only add up when they count the same thing: cans with cans, cloves with cloves.
const COUNT_AS = { "": "", whole: "", each: "", piece: "", pieces: "", can: "can", cans: "can", tin: "can", tins: "can", clove: "clove", cloves: "clove",
  bunch: "bunch", bunches: "bunch", slice: "slice", slices: "slice", pkt: "pkt", packet: "pkt", packets: "pkt", jar: "jar", dozen: "" };
const round = (n) => Math.round(n * 100) / 100;

// Which amounts can be added together, and in what common measure.
export function family(unit) {
  const u = String(unit || "").toLowerCase().trim();
  const k = unitKind(u);
  if (k === "mass") return { id: "mass", base: MASS[u] };
  if (k === "volume") return { id: "volume", base: VOLUME[u] };
  if (u in COUNT_AS) return { id: "count:" + COUNT_AS[u], base: u === "dozen" ? 12 : 1 };
  return { id: "other:" + u, base: 1 };
}
// The pantry's name key ("Onions, finely diced" → "onion"), plus a few words that don't change what you buy
// ("chicken thigh fillets" is "chicken thighs").
const keyOf = (name) => (nameKey(name).replace(/\b(fillet|raw|uncooked)\b/g, " ").replace(/\s+/g, " ").trim()) || String(name || "").trim().toLowerCase();
export const sameThing = (a, b) => keyOf(a) === keyOf(b);

// Add a part ({ amount, unit }) to a list of parts, adding it to one in the same family (in that part's unit).
export function addPart(parts, part) {
  const amount = Number(part.amount) || 0, unit = String(part.unit || "");
  const f = family(unit);
  const same = parts.find((p) => family(p.unit).id === f.id);
  if (!same) return [...parts, { amount: round(amount), unit }];
  return parts.map((p) => {
    if (p !== same) return p;
    const into = family(p.unit).base;
    // keep the bigger unit when the new amount is the bigger one (500 g + 1 kg → 1.5 kg)
    const total = p.amount * into + amount * f.base;
    const useNew = amount * f.base > p.amount * into && unit;
    const u = useNew ? unit : p.unit, b = useNew ? f.base : into;
    return { amount: round(total / b), unit: u };
  });
}
// A list of parts → { amount, unit, also }: parts with no amount ("some") drop out if any part has one.
// 1400 g reads better as 1.4 kg, 3500 ml as 3.5 l.
const tidy = (p) => (p.unit === "g" && p.amount >= 1000 ? { amount: round(p.amount / 1000), unit: "kg" } : p.unit === "ml" && p.amount >= 1000 ? { amount: round(p.amount / 1000), unit: "l" } : p);
export function partsToItem(parts) {
  const real = parts.filter((p) => p.amount > 0).map(tidy);
  const list = real.length ? real : parts.slice(0, 1);
  const [main, ...also] = list.length ? list : [{ amount: 0, unit: "" }];
  return { amount: main.amount || 0, unit: main.unit || "", ...(also.length ? { also } : {}) };
}
const partsOf = (it) => [{ amount: Number(it.amount) || 0, unit: it.unit || "" }, ...(Array.isArray(it.also) ? it.also : [])];

// Entries ({ name, amount, unit, category, recipe | sources, …other fields kept from the first }) → one per thing.
export function consolidate(entries) {
  const groups = new Map();
  for (const e of entries || []) {
    const name = String((e && e.name) || "").replace(/\s+/g, " ").trim();
    if (!name) continue;
    const k = keyOf(name);
    const srcs = Array.isArray(e.sources) ? e.sources : e.recipe ? [e.recipe] : [];
    if (!groups.has(k)) {
      const { recipe, ...rest } = e;
      groups.set(k, { ...rest, name, category: e.category || "Other", sources: [...srcs], parts: [], count: 0 });
    }
    const g = groups.get(k);
    g.count++;
    for (const p of partsOf(e)) g.parts = addPart(g.parts, p);
    for (const s of srcs) if (!g.sources.includes(s)) g.sources.push(s);
    if ((!g.category || g.category === "Other") && e.category && e.category !== "Other") g.category = e.category;
    if (name.length < g.name.length && keyOf(name) === k) g.name = name;   // the plainest wording ("Onions" over "Onions, finely diced")
  }
  return [...groups.values()].map(({ parts, count, also, ...g }) => ({ ...g, ...partsToItem(parts), ...(count > 1 ? { merged: count } : {}) }));
}

// A review's rows → what goes to the shopping list (ticked to buy; the review's own bits left behind).
export const listAdditions = (items) => (items || []).filter((x) => x.keep).map(({ name, amount, unit, also, category, sources }) =>
  ({ name, amount, unit, ...(also ? { also } : {}), category, sources: sources && sources.length ? sources : ["Week plan"] }));

// "1.5 kg", "3 cloves + 20 g", "" for "some".
export function amountLabel(item) {
  return partsOf(item).filter((p) => p.amount > 0).map((p) => `${friendlyAmount(p.amount, p.unit)}${p.unit ? " " + p.unit : ""}`).join(" + ");
}
