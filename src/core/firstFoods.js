// Home Hub — src/core/firstFoods.js
// v1.28.0 — the baby's first-foods chart (like the one on the fridge). Pure — no React, no browser.
// Every food has up to 5 tries to tick off. The 11 common allergens are counted from their own ticks AND
// from foods that contain them (peanut butter → peanut, yoghurt → milk). Stored in the shared "kids"
// collection: kids.foods[memberId][foodId] = { dates: ["YYYY-MM-DD", …], reaction?, name?, cat? },
// kids.notes[memberId] = "…".
import { stageOf } from "./family.js";

export const TRIES = 5;
const isKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(String(k || ""));
const clean = (v, n = 60) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const foodId = (name) => clean(name, 40).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// The chart's sections, in the order the chart reads.
export const SECTIONS = [
  { id: "fruits", label: "Fruits", emoji: "🍎", foods: ["Apple", "Apricot", "Avocado", "Banana", "Blackberry", "Blueberry", "Cantaloupe", "Cherry", "Coconut", "Cranberry", "Fig", "Grape", "Grapefruit", "Kiwi Fruit", "Lemon", "Lime", "Mandarin", "Mango", "Nectarine", "Orange", "Papaya", "Peach", "Pear", "Pineapple", "Plum", "Pomegranate", "Prune", "Raisin", "Raspberry", "Strawberry", "Tomato", "Watermelon"] },
  { id: "veggies", label: "Veggies", emoji: "🥦", foods: ["Asparagus", "Beetroot", "Broccoli", "Brussels Sprout", "Cabbage", "Capsicum", "Carrot", "Cauliflower", "Celery", "Corn", "Cucumber", "Eggplant", "Garlic", "Ginger", "Green Bean", "Kale", "Mushroom", "Onion", "Parsnip", "Peas", "Potato", "Pumpkin", "Spinach", "Squash", "Sweet Potato", "Zucchini"] },
  { id: "dairy", label: "Dairy", emoji: "🧀", foods: ["Butter", "Cheddar Cheese", "Cottage Cheese", "Cream", "Custard", "Goat's Cheese", "Milk", "Mozzarella", "Parmesan Cheese", "Ricotta", "Sour Cream", "Swiss Cheese", "Yoghurt"] },
  { id: "protein", label: "Protein", emoji: "🍗", foods: ["Almond Butter", "Beef Strips", "Beef Mince", "Cannellini Beans", "Chicken", "Chickpeas", "Crab Meat", "Eggs", "Hummus", "Kidney Beans", "Lamb", "Lentils", "Peanut Butter", "Pinto Beans", "Pork", "Prawn", "Salmon", "Sardines", "Tempeh", "Tofu", "Trout", "Tuna", "Turkey Mince", "White Fish"] },
  { id: "grains", label: "Grains & seeds", emoji: "🌾", foods: ["Barley", "Bread", "Chia Seeds", "Couscous", "Egg Noodles", "English Muffin", "Hemp Seeds", "Oats", "Pasta", "Polenta", "Quinoa", "Rice", "Rice Cake", "Tortilla"] },
  { id: "flavours", label: "Other flavours", emoji: "🌿", foods: ["Cinnamon", "Coconut Oil", "Nutmeg", "Oregano", "Parsley", "Pesto", "Rosemary"] },
];
// The common allergens, with a safe way to give each, and the chart foods that count towards them.
export const ALLERGENS = [
  { id: "egg", label: "Egg", emoji: "🥚", how: "well-cooked egg — scrambled, omelette strips or mashed hard-boiled", from: ["eggs", "egg-noodles", "custard"] },
  { id: "milk", label: "Milk", emoji: "🥛", how: "yoghurt, cheese, or milk in cooking (cow's milk as a main drink from 12 months)", from: ["butter", "cheddar-cheese", "cottage-cheese", "cream", "custard", "milk", "mozzarella", "parmesan-cheese", "ricotta", "sour-cream", "swiss-cheese", "yoghurt"] },
  { id: "fish", label: "Fish", emoji: "🐟", how: "soft cooked fish, flaked, every bone out", from: ["salmon", "sardines", "trout", "tuna", "white-fish"] },
  { id: "shellfish", label: "Shellfish", emoji: "🦐", how: "cooked prawn or crab, finely chopped", from: ["prawn", "crab-meat"] },
  { id: "peanut", label: "Peanut", emoji: "🥜", how: "smooth peanut butter or paste, thinned or stirred into food (never whole nuts)", from: ["peanut-butter"] },
  { id: "cashew", label: "Cashews", emoji: "🌰", how: "smooth cashew paste stirred into food (never whole nuts)", from: [] },
  { id: "sesame", label: "Sesame", emoji: "⚪", how: "a little hulled tahini stirred into food, or hummus", from: ["hummus"] },
  { id: "walnut", label: "Walnuts", emoji: "🌰", how: "finely ground walnut or walnut paste stirred into food (never whole nuts)", from: [] },
  { id: "soy", label: "Soy", emoji: "🫘", how: "soft tofu, tempeh or soy yoghurt", from: ["tofu", "tempeh"] },
  { id: "wheat", label: "Wheat", emoji: "🍞", how: "toast fingers, soft pasta or wheat cereal", from: ["bread", "couscous", "egg-noodles", "english-muffin", "pasta"] },
  { id: "kiwi", label: "Kiwi fruit", emoji: "🥝", how: "ripe kiwi, mashed or in soft pieces", from: ["kiwi-fruit"] },
];
const CHART = new Map(SECTIONS.flatMap((s) => s.foods.map((f) => [foodId(f), { name: f, cat: s.id }])));
const allergen = (id) => ALLERGENS.find((a) => a.id === id);
const OLD_IDS = { dairy: "milk" }; // 1.24's tracker used "dairy"

/* ---- storage ---- */
export function normalizeFood(id, r) {
  if (!r || typeof r !== "object") return null;
  let dates = Array.isArray(r.dates) ? r.dates.filter(isKey) : [];
  if (!dates.length && isKey(r.first)) {                    // 1.24 records: first/last/times → dates
    const n = Math.max(1, Math.min(TRIES, Math.round(Number(r.times) || 1)));
    dates = Array.from({ length: n }, (_, i) => (i === n - 1 && isKey(r.last) ? r.last : r.first));
  }
  if (!dates.length) return null;
  const out = { dates: dates.sort().slice(-30) };
  if (clean(r.reaction, 160)) out.reaction = clean(r.reaction, 160);
  if (!CHART.has(id) && !allergen(id)) { out.name = clean(r.name, 40) || id; out.cat = SECTIONS.some((s) => s.id === r.cat) ? r.cat : "other"; }
  return out;
}
export function normalizeFoods(foods) {
  if (!foods || typeof foods !== "object") return {};
  const out = {};
  for (const [raw, r] of Object.entries(foods)) {
    const id = OLD_IDS[raw] || foodId(raw);
    const n = id && normalizeFood(id, r);
    if (n) out[id] = n;
  }
  return out;
}
const foodsOf = (kids, memberId) => normalizeFoods(kids && kids.foods && kids.foods[memberId]);
const withFoods = (kids, memberId, foods) => ({ ...kids, foods: { ...(kids.foods || {}), [memberId]: foods } });

/* ---- ticking ---- */
// One try today (or on dateKey). A food not on the chart is added under its section ("Add a food").
export function logFood(kids, memberId, idOrName, dateKey, cat) {
  if (!isKey(dateKey)) return kids;
  const id = allergen(idOrName) || CHART.has(idOrName) ? idOrName : foodId(idOrName);
  if (!id) return kids;
  const foods = foodsOf(kids, memberId);
  const cur = foods[id] || (CHART.has(id) || allergen(id) ? {} : { name: clean(idOrName, 40), cat: cat || "other" });
  foods[id] = { ...cur, dates: [...(cur.dates || []), dateKey].sort().slice(-30) };
  return withFoods(kids, memberId, foods);
}
// Take the last try off (the food goes back to "not tried" after its last one).
export function undoFood(kids, memberId, id) {
  const foods = foodsOf(kids, memberId);
  const cur = foods[id];
  if (!cur) return kids;
  const dates = cur.dates.slice(0, -1);
  if (dates.length || (cur.name && !CHART.has(id))) foods[id] = { ...cur, dates };
  if (!dates.length) delete foods[id];
  return withFoods(kids, memberId, foods);
}
export function setReaction(kids, memberId, id, text) {
  const foods = foodsOf(kids, memberId);
  if (!foods[id]) return kids;
  const next = { ...foods[id] };
  if (clean(text, 160)) next.reaction = clean(text, 160); else delete next.reaction;
  foods[id] = next;
  return withFoods(kids, memberId, foods);
}
export function setNotes(kids, memberId, text) {
  return { ...kids, notes: { ...((kids && kids.notes) || {}), [memberId]: String(text || "").slice(0, 2000) } };
}
export const notesOf = (kids, memberId) => String((kids && kids.notes && kids.notes[memberId]) || "");

/* ---- reading the chart ---- */
const status = (n, reaction) => (reaction ? "reaction" : n === 0 ? "todo" : n >= TRIES ? "done" : "started");
// Every section with its foods: [{ id, label, emoji, foods: [{ id, name, tries, dates, last, reaction, state }] }]
export function chart(kids, memberId) {
  const mine = foodsOf(kids, memberId);
  const row = (id, name) => {
    const r = mine[id] || {}, dates = r.dates || [];
    return { id, name, tries: Math.min(TRIES, dates.length), dates, last: dates[dates.length - 1] || null, reaction: r.reaction || "", state: status(dates.length, r.reaction) };
  };
  const extra = Object.entries(mine).filter(([id]) => !CHART.has(id) && !allergen(id));
  return [
    ...SECTIONS.map((s) => ({ ...s, foods: [...s.foods.map((f) => row(foodId(f), f)), ...extra.filter(([, r]) => r.cat === s.id).map(([id, r]) => row(id, r.name))] })),
    ...(extra.some(([, r]) => r.cat === "other") ? [{ id: "other", label: "Other foods", emoji: "🍽️", foods: extra.filter(([, r]) => r.cat === "other").map(([id, r]) => row(id, r.name)) }] : []),
  ];
}
// The allergens: their own ticks plus the days a food containing them was eaten (each day counted once).
export function allergenStatus(kids, memberId, todayKey) {
  const mine = foodsOf(kids, memberId);
  return ALLERGENS.map((a) => {
    const days = [...new Set([...(mine[a.id] ? mine[a.id].dates : []), ...a.from.flatMap((f) => (mine[f] ? mine[f].dates : []))])].sort();
    const reaction = (mine[a.id] && mine[a.id].reaction) || a.from.map((f) => mine[f] && mine[f].reaction).find(Boolean) || "";
    const via = a.from.filter((f) => mine[f]).map((f) => CHART.get(f).name);
    const last = days[days.length - 1] || null;
    const lapsed = last && todayKey && (Date.parse(todayKey) - Date.parse(last)) / 86_400_000 > 7;
    return { ...a, tries: Math.min(TRIES, days.length), dates: days, last, via, reaction, own: !!mine[a.id],
      state: reaction ? "reaction" : !days.length ? "todo" : lapsed ? "lapsed" : days.length >= TRIES ? "done" : "started" };
  });
}
export function chartSummary(kids, memberId, todayKey) {
  const foods = chart(kids, memberId).flatMap((s) => s.foods);
  const al = allergenStatus(kids, memberId, todayKey);
  return { tried: foods.filter((f) => f.tries).length, total: foods.length, done: foods.filter((f) => f.state === "done").length,
    allergens: al.filter((a) => a.tries).length, allergenTotal: al.length, nextAllergen: al.find((a) => a.state === "todo") || null };
}
export const trackedBabies = (members, todayKey) => (members || []).filter((m) => stageOf(m, todayKey) === "baby");

// For the week planner: what the baby has had, what to keep going, what to try next, and what to leave out.
export function firstFoodsText(members, kids, todayKey) {
  return trackedBabies(members, todayKey).map((m) => {
    const secs = chart(kids, m.id), al = allergenStatus(kids, m.id, todayKey);
    const all = secs.flatMap((s) => s.foods);
    const tried = all.filter((f) => f.tries && !f.reaction).map((f) => f.name.toLowerCase());
    const going = all.filter((f) => f.state === "started").map((f) => f.name.toLowerCase());
    const next = secs.filter((s) => s.id !== "flavours").flatMap((s) => s.foods.filter((f) => f.state === "todo").slice(0, 4).map((f) => f.name.toLowerCase()));
    const reacted = [...new Set([...all.filter((f) => f.reaction).map((f) => f.name.toLowerCase()), ...al.filter((a) => a.state === "reaction").map((a) => a.label.toLowerCase())])];
    const bits = [`FIRST FOODS FOR ${m.name} (from the family's first-foods chart — each food gets ${TRIES} tries): has had ${tried.length ? tried.slice(0, 40).join(", ") : "nothing yet"}.`];
    if (going.length) bits.push(`Offer these again (fewer than ${TRIES} tries so far): ${going.slice(0, 15).join(", ")}.`);
    if (next.length) bits.push(`Good new ones to try: ${next.slice(0, 16).join(", ")}.`);
    const todo = al.filter((a) => a.state === "todo"), lapsed = al.filter((a) => a.state === "lapsed");
    if (todo.length) bits.push(`Allergy foods not had yet: ${todo.map((a) => `${a.label.toLowerCase()} (${a.how})`).join("; ")}. In ${m.name}'s own ideas this week, bring in ONE of these at a time — a new one no more than every couple of days, never two new ones on the same day, and early in the day so any reaction is seen.`);
    if (lapsed.length) bits.push(`Not had for over a week — keep these going: ${lapsed.map((a) => a.label.toLowerCase()).join(", ")}.`);
    if (reacted.length) bits.push(`${m.name} reacted to ${reacted.join(", ")} — leave ${reacted.length === 1 ? "it" : "them"} out completely (that's for the GP).`);
    return bits.join(" ");
  }).join("\n");
}
