// Home Hub — src/core/tastes.js
// What the family likes, so the meal planner gets better over time. Pure — no React, no browser.
//
// Shape (synced as the "tastes" collection):
//   { profiles: { [memberId]: { likes, dislikes, never } },   ← "never" = allergies / won't-eat, a hard rule
//     meals: [ { id: "meal-YYYY-MM-DD", date, dish, ratings: { [memberId]: 1 | -1 } } ],   ← what was actually had
//     notes: "this week's notes",
//     learned: [ { id, kind: "like"|"dislike"|"never"|"note", who: memberId|null, text, date } ],   ← told to the assistant (1.21.0)
//     swapped: [ { dish, date } ],                       ← meals swapped out of a suggested week
//     approved: [ { dish, cuisine, effort, slot, date } ] }   ← meals in weeks the family approved

const MAX_TEXT = 300;
const KEEP_MEALS = 180; // about six months of dinners
export const DAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const clean = (v, max = MAX_TEXT) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));

export function emptyTastes() {
  return { profiles: {}, meals: [], notes: "", learned: [], swapped: [], approved: [] };
}
const KINDS = ["like", "dislike", "never", "note"];
const KEEP_LEARNED = 60, KEEP_SWAPPED = 40, KEEP_APPROVED = 200;

export function normalizeTastes(raw) {
  const t = emptyTastes();
  if (!raw || typeof raw !== "object") return t;
  if (raw.profiles && typeof raw.profiles === "object") {
    for (const [id, p] of Object.entries(raw.profiles)) {
      if (!p || typeof p !== "object") continue;
      t.profiles[id] = { likes: clean(p.likes), dislikes: clean(p.dislikes), never: clean(p.never) };
    }
  }
  if (Array.isArray(raw.meals)) {
    t.meals = raw.meals
      .filter((m) => m && isDate(m.date) && clean(m.dish, 80))
      .map((m) => {
        const ratings = {};
        for (const [k, v] of Object.entries(m.ratings || {})) if (v === 1 || v === -1) ratings[k] = v;
        return { id: `meal-${m.date}`, date: m.date, dish: clean(m.dish, 80), ratings };
      })
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .slice(-KEEP_MEALS);
  }
  t.notes = clean(raw.notes, 500);
  const seen = new Set();
  t.learned = (Array.isArray(raw.learned) ? raw.learned : [])
    .filter((l) => l && KINDS.includes(l.kind) && clean(l.text, 140) && isDate(l.date))
    .map((l) => ({ id: String(l.id || `learn-${l.date}-${clean(l.text, 40)}`), kind: l.kind, who: l.who ? String(l.who) : null, text: clean(l.text, 140), date: l.date }))
    .filter((l) => { const k = `${l.kind}|${l.who}|${l.text.toLowerCase()}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(-KEEP_LEARNED);
  t.swapped = (Array.isArray(raw.swapped) ? raw.swapped : []).filter((x) => x && clean(x.dish, 80) && isDate(x.date))
    .map((x) => ({ dish: clean(x.dish, 80), date: x.date })).slice(-KEEP_SWAPPED);
  t.approved = (Array.isArray(raw.approved) ? raw.approved : []).filter((x) => x && clean(x.dish, 80) && isDate(x.date))
    .map((x) => ({ dish: clean(x.dish, 80), cuisine: clean(x.cuisine, 30), effort: clean(x.effort, 20), slot: clean(x.slot, 20), date: x.date })).slice(-KEEP_APPROVED);
  return t;
}

// What someone told the meal assistant that's worth keeping: [{ kind, who: a family member's name, text }].
// Names are matched to the family (first name, any case); unknown names are kept as notes about the family.
export function addLearned(tastes, items, members, date) {
  const t = normalizeTastes(tastes);
  const byName = (n) => { const k = String(n || "").trim().toLowerCase(); return k ? members.find((m) => m.name.toLowerCase() === k || m.name.toLowerCase().split(" ")[0] === k) : null; };
  const added = [];
  for (const raw of Array.isArray(items) ? items : []) {
    if (!raw || !KINDS.includes(raw.kind) || !clean(raw.text, 140)) continue;
    const m = byName(raw.who);
    const item = { id: `learn-${date}-${t.learned.length + added.length}-${clean(raw.text, 24).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, kind: raw.kind, who: m ? m.id : null, text: clean(raw.text, 140), date };
    if (raw.who && !m && raw.kind !== "note") item.text = clean(`${raw.who}: ${item.text}`, 140);
    added.push(item);
  }
  const before = t.learned.length;
  const next = normalizeTastes({ ...t, learned: [...t.learned, ...added] });
  return { tastes: next, added: next.learned.slice(before) };
}
export function forgetLearned(tastes, id) {
  const t = normalizeTastes(tastes);
  return { ...t, learned: t.learned.filter((l) => l.id !== id) };
}
export function noteSwap(tastes, dish, date) {
  const t = normalizeTastes(tastes);
  return clean(dish, 80) && isDate(date) ? normalizeTastes({ ...t, swapped: [...t.swapped, { dish, date }] }) : t;
}
export function noteApproved(tastes, meals, date) {
  const t = normalizeTastes(tastes);
  return normalizeTastes({ ...t, approved: [...t.approved, ...meals.map((m) => ({ ...m, date }))] });
}
// "Italian (6), Mexican (4)…" — the kinds of meals the family keeps approving.
export function mealTypes(tastes) {
  const count = (key) => {
    const c = new Map();
    for (const a of normalizeTastes(tastes).approved) if (a[key] && a[key] !== "Other" && a.slot !== "Snacks") c.set(a[key], (c.get(a[key]) || 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  };
  return { cuisines: count("cuisine").slice(0, 6), efforts: count("effort") };
}

export function setProfile(tastes, memberId, patch) {
  const t = normalizeTastes(tastes);
  const cur = t.profiles[memberId] || { likes: "", dislikes: "", never: "" };
  t.profiles[memberId] = { likes: clean(patch.likes ?? cur.likes), dislikes: clean(patch.dislikes ?? cur.dislikes), never: clean(patch.never ?? cur.never) };
  return t;
}

// "We had this" — one dinner per date. Changing the dish keeps nobody's old ratings (they were for something else).
export function logMeal(tastes, date, dish) {
  const t = normalizeTastes(tastes);
  const name = clean(dish, 80);
  if (!isDate(date) || !name) return t;
  const i = t.meals.findIndex((m) => m.date === date);
  if (i >= 0) t.meals[i] = t.meals[i].dish.toLowerCase() === name.toLowerCase() ? t.meals[i] : { ...t.meals[i], dish: name, ratings: {} };
  else t.meals.push({ id: `meal-${date}`, date, dish: name, ratings: {} });
  return normalizeTastes(t);
}

// A thumbs up (1) or down (-1); the same again takes it back. Logs the dinner too.
export function rateMeal(tastes, date, dish, memberId, vote) {
  const t = logMeal(tastes, date, dish);
  const m = t.meals.find((x) => x.date === date);
  if (!m) return t;
  if (m.ratings[memberId] === vote || (vote !== 1 && vote !== -1)) delete m.ratings[memberId];
  else m.ratings[memberId] = vote;
  return t;
}

export function mealOn(tastes, date) {
  return normalizeTastes(tastes).meals.find((m) => m.date === date) || null;
}

const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86_400_000);

// Every dish the family has had: how often, when last, and the thumbs.
export function dishStats(tastes, today) {
  const by = new Map();
  for (const m of normalizeTastes(tastes).meals) {
    const key = m.dish.toLowerCase();
    const s = by.get(key) || { dish: m.dish, times: 0, up: 0, down: 0, last: null, lovers: new Set(), haters: new Set() };
    s.times++; s.dish = m.dish;
    if (!s.last || m.date > s.last) s.last = m.date;
    for (const [who, v] of Object.entries(m.ratings)) {
      if (v === 1) { s.up++; s.lovers.add(who); s.haters.delete(who); } else { s.down++; s.haters.add(who); s.lovers.delete(who); }
    }
    by.set(key, s);
  }
  return [...by.values()].map((s) => ({ ...s, lovers: [...s.lovers], haters: [...s.haters], daysAgo: today && s.last ? daysBetween(s.last, today) : null, score: s.up - s.down }));
}

// The words that go to the AI: a short, plain summary of the family's tastes.
export function tasteSummary(tastes, members, today) {
  const t = normalizeTastes(tastes);
  const name = (id) => (members.find((m) => m.id === id) || {}).name || "someone";
  const lines = [];
  const profs = members.map((m) => [m, t.profiles[m.id]]).filter(([, p]) => p && (p.likes || p.dislikes || p.never));
  if (profs.length) {
    lines.push("Family food profiles:");
    for (const [m, p] of profs) lines.push(`- ${m.name}: ${[p.likes && `likes ${p.likes}`, p.dislikes && `dislikes ${p.dislikes}`, p.never && `NEVER give them ${p.never}`].filter(Boolean).join("; ")}`);
  }
  const who = (l) => (l.who ? name(l.who) : "the family");
  const toldNever = t.learned.filter((l) => l.kind === "never").map((l) => `${l.text} (${who(l)})`);
  const never = [...profs.map(([m, p]) => p.never && `${p.never} (${m.name})`).filter(Boolean), ...toldNever];
  if (never.length) lines.push(`HARD RULE — allergies / won't eat; never plan a meal containing: ${never.join(", ")}.`);
  const stats = dishStats(t, today);
  const fav = stats.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.daysAgo - b.daysAgo).slice(0, 10);
  if (fav.length) lines.push(`Family favourites (bring these back now and then): ${fav.map((s) => `${s.dish} (${s.up}👍${s.daysAgo !== null ? `, last had ${s.daysAgo} days ago` : ""})`).join("; ")}.`);
  const flop = stats.filter((s) => s.score < 0 || s.haters.length).sort((a, b) => a.score - b.score).slice(0, 10);
  if (flop.length) lines.push(`Not popular — avoid, or only if the people who disliked it aren't eating: ${flop.map((s) => `${s.dish} (👎 from ${s.haters.map(name).join(" & ") || "the family"})`).join("; ")}.`);
  const recent = today ? stats.filter((s) => s.daysAgo !== null && s.daysAgo >= 0 && s.daysAgo <= 13).map((s) => s.dish) : [];
  if (recent.length) lines.push(`Had in the last two weeks (don't repeat): ${recent.join(", ")}.`);
  const told = t.learned.filter((l) => l.kind !== "never");
  if (told.length) {
    const say = (l) => (l.kind === "like" ? `${who(l)} likes ${l.text}` : l.kind === "dislike" ? `${who(l)} doesn't like ${l.text}` : l.text);
    lines.push(`What the family has told the assistant over time: ${told.slice(-25).map(say).join("; ")}.`);
  }
  const types = mealTypes(t);
  if (types.cuisines.length) lines.push(`Meal types the family usually approves: ${types.cuisines.map(([c, n]) => `${c} (${n})`).join(", ")}${types.efforts.length ? `; effort mostly ${types.efforts.map(([e, n]) => `${e} (${n})`).join(", ")}` : ""}.`);
  const swapped = [...new Set(t.swapped.slice(-15).map((x) => x.dish))];
  if (swapped.length) lines.push(`Swapped out of suggested weeks lately — suggest these less: ${swapped.join(", ")}.`);
  if (t.notes) lines.push(`This week's notes from the family: ${t.notes}`);
  return lines.join("\n");
}

// Safety net after the AI plans: any planned meal that has someone's "never" food (kind "never") or something
// they don't like (kind "dislike") — by the dish's name or in a saved recipe's ingredients.
export function preferenceWarnings(plan, recipes, tastes, members) {
  const t = normalizeTastes(tastes);
  const rules = [];
  for (const m of members) {
    const p = t.profiles[m.id];
    if (!p) continue;
    for (const [kind, text] of [["never", p.never], ["dislike", p.dislikes]]) {
      for (const word of String(text || "").split(/[,;/]| and | or /i).map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 3)) {
        rules.push({ kind, member: m.name, word, stem: word.replace(/(es|s)$/, "") });
      }
    }
  }
  for (const l of t.learned) {
    if (l.kind !== "never" && l.kind !== "dislike") continue;
    const m = members.find((x) => x.id === l.who);
    for (const word of String(l.text).split(/[,;/]| and | or /i).map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 3 && w.split(" ").length <= 3)) {
      rules.push({ kind: l.kind, member: m ? m.name : "family", word, stem: word.replace(/(es|s)$/, "") });
    }
  }
  if (!rules.length || !plan) return [];
  const out = [];
  for (const [day, slots] of Object.entries(plan)) {
    for (const [slot, dish] of Object.entries(slots || {})) {
      if (!dish) continue;
      const recipe = recipes.find((r) => r.title.toLowerCase() === String(dish).toLowerCase());
      const text = [dish, ...(recipe ? recipe.ingredients.map((i) => i.name) : [])].join(" | ").toLowerCase();
      for (const r of rules) if (text.includes(r.stem)) out.push({ kind: r.kind, day, slot, dish, member: r.member, word: r.word });
    }
  }
  return out;
}
export const allergyWarnings = (plan, recipes, tastes, members) => preferenceWarnings(plan, recipes, tastes, members).filter((w) => w.kind === "never");

// Saved recipes for the AI: the exact title plus the main ingredients, so it can tell what's in them.
export function recipeLine(r) {
  const ings = (r.ingredients || []).map((i) => i.name).filter(Boolean).slice(0, 8);
  return ings.length ? `${r.title} [${ings.join(", ")}]` : r.title;
}

// Tonight's dinner from the week plan (plans are Mon–Sun, by weekday).
export function plannedDinner(plan, date) {
  if (!plan || !isDate(date)) return "";
  const day = DAY_KEYS[new Date(date + "T12:00:00").getDay()];
  const v = plan[day];
  return String((v && typeof v === "object" ? v.Dinner : typeof v === "string" ? v : "") || "").trim();
}
