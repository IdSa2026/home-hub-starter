// Home Hub — src/core/shopping.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
import { addPart, consolidate, partsToItem, sameThing } from "./consolidate.js";

// Merge shopping entries that are the same thing (see core/consolidate.js); sums amounts,
// keeps the first useful category, tracks source recipes.
export function aggregateShopping(entries) {
  return consolidate(entries);   // duplicates merged and amounts added across units (1.34.0)
}

// ---- shopping: standard items + list merge ----
// Add template item names to a list, skipping ones already present (case-insensitive).
export function mergeStandardItems(items, standardNames, idFactory) {
  const have = new Set(items.map((i) => (i.name || "").trim().toLowerCase()));
  const additions = [];
  standardNames.forEach((name, idx) => {
    const key = name.trim().toLowerCase();
    if (key && !have.has(key)) {
      have.add(key);
      additions.push({ id: idFactory ? idFactory(idx) : "std" + idx, name: name.trim(), amount: 0, unit: "", category: guessAisle(name), done: false, sources: [] });
    }
  });
  return [...items, ...additions];
}

// Merge new entries into a list's items: open items with the same name + unit add up (keeping
// their id and every source recipe); ticked items are left alone; new items get fresh ids.
export function mergeIntoList(items, additions, idFactory = (i) => "s" + i) {
  // Same thing already on the list (and not ticked off)? Add to it, across units where they convert (1.34.0).
  const open = items.filter((i) => !i.done).map((i) => ({ ...i, sources: [...(i.sources || [])] }));
  const done = items.filter((i) => i.done);
  let n = 0;
  for (const a of consolidate(additions)) {
    const cur = open.find((i) => sameThing(i.name, a.name));
    if (cur) {
      let parts = [{ amount: cur.amount || 0, unit: cur.unit || "" }, ...(cur.also || [])];
      for (const p of [{ amount: a.amount || 0, unit: a.unit || "" }, ...(a.also || [])]) parts = addPart(parts, p);
      const merged = partsToItem(parts);
      cur.amount = merged.amount; cur.unit = merged.unit;
      if (merged.also) cur.also = merged.also; else delete cur.also;
      for (const s of a.sources || []) if (!cur.sources.includes(s)) cur.sources.push(s);
    } else {
      open.push({ id: idFactory(n++), name: a.name, amount: a.amount || 0, unit: a.unit || "", ...(a.also ? { also: a.also } : {}), category: a.category || "Other", done: false, sources: [...(a.sources || [])] });
    }
  }
  return [...open, ...done];
}

// Group a list's items by aisle, in shop order. An item with an aisle name not on the list (from an
// older version, an import or the AI) goes under "Other" instead of disappearing (fixed in 1.10.0).
export const AISLE_ORDER = ["Produce", "Meat", "Dairy", "Bakery", "Frozen", "Pantry", "Other"];
export function groupByAisle(items) {
  const g = {};
  for (const it of items || []) {
    const aisle = AISLE_ORDER.includes(it.category) ? it.category : "Other";
    (g[aisle] ||= []).push(it);
  }
  return AISLE_ORDER.filter((c) => g[c]).map((c) => [c, g[c]]);
}

// Which aisle a typed item belongs in, from common Australian grocery words (1.10.2).
// Anything not recognised stays in "Other". Checked word by word, most specific aisle first.
const AISLE_WORDS = [
  // phrases that would otherwise be caught by a word in another aisle (tomato sauce, peanut butter…)
  ["Pantry", /\b(sauce|paste|tinned|canned|tin of|peanut butter|coconut (milk|cream)|stock|soup|passata|chutney|relish|dressing)\b/],
  ["Frozen", /\b(frozen|ice ?cream|ice ?blocks?|peas and corn|fish fingers|hash browns?)\b/],
  ["Dairy", /\b(milk|cheese|butter|yogh?urt|cream|eggs?|custard|margarine|feta|parmesan|mozzarella|cheddar|sour cream)\b/],
  ["Meat", /\b(chicken|beef|lamb|pork|mince|sausages?|bacon|ham|steaks?|fish|salmon|prawns?|tuna steaks?|turkey|chops?|thighs?|drumsticks?|schnitzels?|salami)\b/],
  ["Bakery", /\b(bread|rolls?|wraps?|tortillas?|bagels?|muffins?|crumpets?|croissants?|buns?|pita|naan|loaf)\b/],
  ["Produce", /\b(bananas?|apples?|oranges?|lemons?|limes?|pears?|grapes|berries|strawberr(y|ies)|blueberr(y|ies)|avocados?|tomato(es)?|potato(es)?|onions?|garlic|carrots?|lettuce|spinach|broccoli|zucchini|capsicums?|cucumbers?|mushrooms?|herbs|basil|parsley|coriander|ginger|celery|corn|pumpkin|sweet potato(es)?|kale|salad|fruit|veg(etables)?|mandarins?|mango(es)?|watermelon|kiwi ?fruit)\b/],
  ["Pantry", /\b(rice|pasta|flour|sugar|salt|pepper|oil|vinegar|sauce|stock|coffee|tea|cereal|oats|weet-?bix|honey|jam|vegemite|peanut butter|spices?|beans|lentils|tinned|canned|noodles|biscuits?|crackers|chips|chocolate|nuts|tuna|baking|cocoa|soy|ketchup|mayo(nnaise)?|mustard)\b/],
];
export function guessAisle(name) {
  const n = String(name || "").toLowerCase();
  for (const [aisle, re] of AISLE_WORDS) if (re.test(n)) return aisle;
  return "Other";
}
