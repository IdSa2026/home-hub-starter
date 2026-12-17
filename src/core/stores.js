// Home Hub — src/core/stores.js
// v1.26.0 — shopping lists by store. Pure — no React, no browser.
// Each list has a `store` type: the supermarket (aisles, Woolworths search, the pantry, weekly staples),
// Bunnings, Kmart / Big W, the chemist, or "anywhere". The type decides its sections, its search link,
// and whether a ticked item goes into the pantry. Recipes and the meal planner always add to the supermarket.
import { guessAisle, AISLE_ORDER } from "./shopping.js";

const siteSearch = (site) => (name) => `https://www.google.com/search?q=${encodeURIComponent(`${String(name || "").trim()} site:${site}`)}`;
const woolies = (name) => "https://www.woolworths.com.au/shop/search/products?searchTerm=" + encodeURIComponent(String(name || "").trim());

export const STORES = [
  { id: "groceries", label: "Supermarket", name: "Groceries", emoji: "🛒", sections: AISLE_ORDER, search: woolies, searchName: "Woolworths", pantry: true, staples: true },
  { id: "hardware", label: "Bunnings", name: "Bunnings", emoji: "🔨", search: siteSearch("bunnings.com.au"), searchName: "Bunnings",
    sections: ["Garden", "Paint", "Tools", "Plumbing", "Electrical", "Building", "Cleaning & storage", "Other"] },
  { id: "homewares", label: "Kmart / Big W", name: "Kmart / Big W", emoji: "🏬", search: siteSearch("kmart.com.au OR site:bigw.com.au"), searchName: "Kmart & Big W",
    sections: ["Kids & baby", "Clothing & shoes", "Home & kitchen", "Bedroom & bathroom", "Toys & party", "Tech", "Other"] },
  { id: "chemist", label: "Chemist", name: "Chemist", emoji: "💊", search: siteSearch("chemistwarehouse.com.au"), searchName: "Chemist Warehouse",
    sections: ["Baby", "Medicine & first aid", "Personal care", "Other"] },
  { id: "general", label: "Anywhere", name: "General", emoji: "📝", search: null, sections: ["Other"] },
];
export const storeById = (id) => STORES.find((s) => s.id === id) || STORES[STORES.length - 1];

// Words that say which store something comes from, and which part of it. Checked in order.
const SECTION_WORDS = {
  hardware: [
    ["Garden", /\b(potting mix|mulch|seeds?|seedlings?|plants?|fertili[sz]er|weed ?killer|hose|sprinkler|pots?|planter|soil|lawn|garden (bed|hose|tools?|gloves|edging|stakes|lights|soil)|secateurs|trimmer line|whipper ?snipper)\b/],
    ["Paint", /\b(paint|primer|undercoat|roller|brush(es)?|drop sheet|sugar soap|masking tape|filler|polyfilla|stain|varnish|sandpaper)\b/],
    ["Plumbing", /\b(tap|washer|plumb|pipe|teflon|thread tape|toilet seat|shower head|drain|silicone|sealant)\b/],
    ["Electrical", /\b(extension (lead|cord)|power ?board|globes?|light bulbs?|led|batter(y|ies)|switch|cable ties?|smoke alarm)\b/],
    ["Tools", /\b(drill|drill bits?|screwdriver|hammer|pliers|spanner|saw|blades?|tape measure|level|clamp|tool ?box|sander|ryobi|makita|stanley)\b/],
    ["Building", /\b(screws?|nails?|bolts?|nuts and bolts|hinges?|brackets?|timber|ply(wood)?|sleepers?|concrete|cement|pavers?|fence|gate|glue|adhesive|liquid nails|wall plugs?|hooks?)\b/],
    ["Cleaning & storage", /\b(shelving|storage|ladder|bucket|broom|mop|pressure washer|bin|wheelie)\b/],
  ],
  homewares: [
    ["Kids & baby", /\b(baby|kids?|toddler|school (shoes|bag|uniform)|lunch ?box|drink bottle|bibs?|sippy|high ?chair|pram|onesie|bodysuits?)\b/],
    ["Clothing & shoes", /\b(socks|undies|underwear|pyjamas|pjs|shirts?|t-shirts?|shorts|pants|jeans|dress|jumper|hoodie|jacket|shoes|thongs|sandals|hats?|swimmers|rashie)\b/],
    ["Bedroom & bathroom", /\b(sheets?|doona|quilt|pillows?|blankets?|towels?|bath ?mat|shower curtain|mattress protector|manchester)\b/], // (tea towels are caught by Home & kitchen first — see sectionFor)
    ["Toys & party", /\b(toys?|lego|puzzle|game|party|balloons?|candles|costume|craft|stickers|colouring|gift|wrapping|card)\b/],
    ["Tech", /\b(charger|usb|cable|headphones|earbuds|phone case|hdmi|speaker)\b/],
    ["Home & kitchen", /\b(container|tupperware|plates?|bowls?|cups?|mugs?|glasses|cutlery|frypan|saucepan|baking tray|tea towels?|cushions?|frames?|rug|basket|hangers|storage tubs?|candle|vase|clock|lamp)\b/],
  ],
  chemist: [
    ["Baby", /\b(nappy rash|sudocrem|bepanthen|teething|infant (panadol|nurofen)|baby (panadol|nurofen|wipes|wash|oil|sunscreen)|dummy|dummies|formula)\b/],
    ["Medicine & first aid", /\b(panadol|paracetamol|nurofen|ibuprofen|antihistamine|claratyne|zyrtec|cold and flu|cough|throat|lozenges|bandaids?|band-aids?|bandage|antiseptic|betadine|thermometer|hydralyte|gastrolyte|script|prescription|vitamins?|probiotic|fish oil|eye drops|nasal spray|repellent|aerogard|stingose)\b/],
    ["Personal care", /\b(sunscreen|deodorant|shampoo|conditioner|toothpaste|toothbrush|floss|mouthwash|razor|moisturi[sz]er|lip balm|makeup|tampons|pads|contact lens)\b/],
  ],
};

// Which store a typed item most likely comes from, or null when it's a grocery or unclear.
// (Groceries are the default list, so only the other stores need spotting.)
export function guessStore(name) {
  const n = String(name || "").toLowerCase();
  if (!n.trim()) return null;
  for (const store of ["chemist", "hardware", "homewares"]) {
    for (const [, re] of SECTION_WORDS[store]) if (re.test(n)) {
      // "tea towels" and "garden peas" are still groceries-ish… but a grocery aisle match wins only for food words.
      if (store !== "chemist" && guessAisle(n) !== "Other" && !/\b(towels?|garden|paint|pots?|plates?|cups?|bowls?)\b/.test(n)) return null;
      return store;
    }
  }
  return null;
}
export function sectionFor(name, storeId) {
  if (storeId === "groceries") return guessAisle(name);
  const n = String(name || "").toLowerCase();
  if (storeId === "homewares" && /\btea towels?\b/.test(n)) return "Home & kitchen"; // (no regex "look-behind": older iPhones can't run it)
  for (const [section, re] of SECTION_WORDS[storeId] || []) if (re.test(n)) return section;
  return "Other";
}
// A list's items grouped into its store's sections, in shop order ("Other" last). "Anywhere" lists aren't grouped.
export function groupForStore(items, storeId) {
  const store = storeById(storeId);
  const g = {};
  for (const it of items || []) {
    const sec = store.sections.includes(it.category) ? it.category : storeId === "groceries" ? "Other" : sectionFor(it.name, storeId);
    (g[sec] ||= []).push(it);
  }
  return store.sections.filter((s) => g[s]).map((s) => [storeId === "general" ? "" : s, g[s]]);
}

// The lists every household starts with (fixed ids, so two devices adding them merge into one).
export const DEFAULT_LISTS = [
  { id: "list-groceries", name: "Groceries", store: "groceries" },
  { id: "list-hardware", name: "Bunnings", store: "hardware" },
  { id: "list-homewares", name: "Kmart / Big W", store: "homewares" },
  { id: "list-general", name: "General", store: "general" },
];
const guessListStore = (l) => {
  if (STORES.some((s) => s.id === l.store)) return l.store;
  const n = String(l.name || "").toLowerCase();
  if (l.id === "list-groceries" || /groc|food|supermarket|woolies|woolworths|coles|aldi|iga/.test(n)) return "groceries";
  if (/bunnings|hardware|mitre ?10/.test(n)) return "hardware";
  if (/kmart|big ?w|target/.test(n)) return "homewares";
  if (/chemist|pharmac/.test(n)) return "chemist";
  return "general";
};
// Every list gets a store; once (storesAdded), the household gets the default lists it's missing.
export function normalizeShopping(raw) {
  const st = raw && Array.isArray(raw.lists) ? raw : { activeId: "list-groceries", lists: [], standard: [] };
  let lists = st.lists.filter((l) => l && l.id).map((l) => ({ ...l, items: Array.isArray(l.items) ? l.items : [], store: guessListStore(l) }));
  if (!st.storesAdded) {
    for (const d of DEFAULT_LISTS) if (!lists.some((l) => !l.archived && l.store === d.store) && !lists.some((l) => l.id === d.id)) lists.push({ ...d, items: [], archived: false });
  }
  if (!lists.some((l) => !l.archived)) lists.push({ ...DEFAULT_LISTS[0], items: [], archived: false });
  const live = lists.filter((l) => !l.archived);
  const activeId = live.some((l) => l.id === st.activeId) ? st.activeId : live[0].id;
  return { ...st, lists, activeId, standard: Array.isArray(st.standard) ? st.standard : [], storesAdded: true };
}
export const liveLists = (st) => normalizeShopping(st).lists.filter((l) => !l.archived);
// The list for a store (the first live one), e.g. where recipes and the planner add their ingredients.
export function listForStore(st, storeId) {
  const live = liveLists(st);
  return live.find((l) => l.store === storeId) || null;
}
export const groceryList = (st) => listForStore(st, "groceries") || liveLists(st)[0];

// "Finish this shop": the ticked items become a past trip (in History, to reuse), the rest stay on the list.
export function finishShop(st, listId, at) {
  const s = normalizeShopping(st);
  const list = s.lists.find((l) => l.id === listId);
  if (!list) return s;
  const bought = list.items.filter((i) => i.done);
  if (!bought.length) return s;
  const trip = { id: `${list.id}-trip-${at}`, name: list.name, store: list.store, items: bought, archived: true, archivedAt: at };
  return { ...s, lists: [...s.lists.map((l) => (l.id === listId ? { ...l, items: l.items.filter((i) => !i.done) } : l)), trip] };
}
// Move an item to another list (it keeps its name and amount; its section is worked out again).
export function moveItem(st, fromId, itemId, toId) {
  const s = normalizeShopping(st);
  const from = s.lists.find((l) => l.id === fromId), to = s.lists.find((l) => l.id === toId);
  const it = from && from.items.find((i) => i.id === itemId);
  if (!it || !to || fromId === toId) return s;
  const moved = { ...it, category: sectionFor(it.name, to.store) };
  return { ...s, lists: s.lists.map((l) => (l.id === fromId ? { ...l, items: l.items.filter((i) => i.id !== itemId) } : l.id === toId ? { ...l, items: [...l.items, moved] } : l)) };
}
// What's left on each live list: [{ id, name, emoji, left }]
export function listSummary(st) {
  return liveLists(st).map((l) => ({ id: l.id, name: l.name, store: l.store, emoji: storeById(l.store).emoji, left: l.items.filter((i) => !i.done).length, items: l.items.filter((i) => !i.done) }));
}
