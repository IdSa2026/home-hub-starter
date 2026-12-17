// Home Hub — src/core/family.js
// Children's ages and who's home (v1.23.0). Pure — no React, no browser.
//   member.born: "YYYY-MM" (birth month) → a stage: baby (under 1), toddler (1–3), child (4–12), teen, adult.
//   member.days: { calendar, mode, match } — for a child who isn't always here (shared care): the days he's
//     with us come from one of the family's calendars (Google or a calendar link). Events in that calendar
//     (optionally only those whose title contains `match`) mean he's WITH us ("with") or AWAY ("away").
import { addDaysKey } from "./dates.js";
import { isOnDay } from "./calendar.js";

const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ""));

export function ageMonths(born, todayKey) {
  if (!isMonth(born) || !/^\d{4}-\d{2}-\d{2}$/.test(String(todayKey || ""))) return null;
  const [by, bm] = born.split("-").map(Number), [ty, tm] = todayKey.split("-").map(Number);
  const m = (ty - by) * 12 + (tm - bm);
  return m >= 0 ? m : null;
}

export function stageOf(member, todayKey) {
  const m = ageMonths(member && member.born, todayKey);
  if (m === null) return null; // no birth month: treated as a grown-up
  if (m < 12) return "baby";
  if (m < 48) return "toddler";
  if (m < 156) return "child";
  if (m < 216) return "teen";
  return "adult";
}
export const isLittle = (member, todayKey) => ["baby", "toddler"].includes(stageOf(member, todayKey));
export const isKid = (member, todayKey) => ["baby", "toddler", "child", "teen"].includes(stageOf(member, todayKey));

// "6 months", "2 years", "5 years"
export function ageLabel(member, todayKey) {
  const m = ageMonths(member && member.born, todayKey);
  if (m === null) return "";
  if (m < 24) return `${m} month${m === 1 ? "" : "s"}`;
  return `${Math.floor(m / 12)} years`;
}

// Which calendar an event came from: "g:<account>:<calendar>" (Google) or "l:<link id>" (a calendar link).
export function calTagOf(ev) {
  if (ev && ev.google && ev.google.cal) return `g:${ev.google.acc || ""}:${ev.google.cal}`;
  if (ev && ev.link && ev.link.feed) return `l:${ev.link.feed}`;
  return null;
}

export function normalizeDays(days) {
  if (!days || typeof days !== "object" || !days.calendar) return null;
  const checklist = [...new Set((Array.isArray(days.checklist) ? days.checklist : []).map((x) => String(x || "").replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
  return { calendar: String(days.calendar), mode: days.mode === "away" ? "away" : "with", match: String(days.match || "").trim().slice(0, 40), ...(checklist.length ? { checklist } : {}) };
}

// (memberId, dateKey) → is that person home that day? Everyone without a "days" setting is always home.
// If the chosen calendar has no events at all (not synced yet, disconnected), he's treated as home — never
// quietly dropped.
export function makePresence(members, events) {
  const rules = new Map();
  for (const m of members || []) {
    const d = normalizeDays(m.days);
    if (!d) continue;
    const word = d.match.toLowerCase();
    const list = (events || []).filter((e) => calTagOf(e) === d.calendar && (!word || String(e.title || "").toLowerCase().includes(word)));
    rules.set(m.id, { ...d, list, any: (events || []).some((e) => calTagOf(e) === d.calendar) });
  }
  return (memberId, dateKey) => {
    const r = rules.get(memberId);
    if (!r || !r.any) return true;
    const hit = r.list.some((e) => isOnDay(e, dateKey));
    return r.mode === "with" ? hit : !hit;
  };
}
// Babies don't get jobs: task boards, the leaderboard, rewards and the Home jobs tile skip them.
export const taskMembersOf = (members, todayKey) => (members || []).filter((m) => stageOf(m, todayKey) !== "baby");
export const hasDays = (member) => !!normalizeDays(member && member.days);

// Portions: the usual number, one fewer for each child with set days who's away that day (at least 1).
export function servingsOn(base, members, presence, dateKey) {
  const away = (members || []).filter((m) => hasDays(m) && !presence(m.id, dateKey)).length;
  return Math.max(1, (base || 1) - away);
}

// The family, for the week planner and the assistant: ages, and who's home on which of the coming days.
export function familyLine(members, todayKey, presence, dayKeys) {
  const people = (members || []).map((m) => {
    const st = stageOf(m, todayKey), age = ageLabel(m, todayKey);
    const what = st === "baby" ? `${age}, a baby — starting solids` : st === "toddler" ? `${age}, a toddler` : st === "child" ? `${age}, a child` : st === "teen" ? `${age}, a teenager` : "adult";
    let days = "";
    if (hasDays(m) && dayKeys && dayKeys.length) {
      const here = dayKeys.filter((d) => presence(m.id, d.key)).map((d) => d.label);
      days = here.length === dayKeys.length ? " — home all week" : here.length ? ` — home only on ${here.join(", ")} (away the other days)` : " — away all week";
    }
    return `${m.name} (${what}${days})`;
  });
  return people.join("; ");
}

// Standard Australian infant and toddler feeding guidance, kept short — given to the AI whenever there's a
// baby or toddler in the family. (General guidance only: allergy questions go to the GP / child health nurse.)
export const LITTLE_ONES_RULES = `FOR THE LITTLE ONES (follow strictly):
- Babies under 12 months: no honey, no added salt or sugar, no cow's milk as a drink (fine in cooking), no whole nuts (smooth nut butters are fine), soft textures — mashed, finely minced or soft finger foods; iron-rich foods every day (meat, chicken, fish, egg, legumes, iron-fortified cereal). Set the baby's portion aside BEFORE adding salt, chilli or strong sauces.
- Under 5s: no whole nuts; cut grapes, cherry tomatoes and blueberries into quarters; no popcorn, hard raw carrot or apple chunks for toddlers (grate or steam them); go easy on chilli and salt.`;

// Little ones' notes for the approved week (shared collection "mealNotes"):
//   { notes: { Mon: { Dinner: { dish, kids: { Sam: "mash a little of the sweet potato…" } } } },
//     baby:  { Mon: { Sam: "Mashed avocado on toast fingers; iron-fortified cereal" } } }
// A note keeps its dish, so it only shows while that dish is still in the plan.
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SLOTS = ["Breakfast", "Lunch", "Dinner", "Snacks"];
const clean = (v, n = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const byName = (o) => (o && typeof o === "object" && !Array.isArray(o)
  ? Object.fromEntries(Object.entries(o).map(([k, v]) => [clean(k, 30), clean(v)]).filter(([k, v]) => k && v).slice(0, 8)) : {});
export const emptyMealNotes = () => ({ notes: {}, baby: {} });
export function normalizeMealNotes(raw) {
  const out = emptyMealNotes();
  for (const d of DAYS) {
    for (const s of SLOTS) {
      const n = raw && raw.notes && raw.notes[d] && raw.notes[d][s];
      const kids = byName(n && n.kids);
      if (n && clean(n.dish, 80) && Object.keys(kids).length) { out.notes[d] = out.notes[d] || {}; out.notes[d][s] = { dish: clean(n.dish, 80), kids }; }
    }
    const b = byName(raw && raw.baby && raw.baby[d]);
    if (Object.keys(b).length) out.baby[d] = b;
    const p = raw && raw.planned && raw.planned[d];
    if (p && /^\d{4}-\d{2}-\d{2}$/.test(p.key)) { out.planned = out.planned || {}; out.planned[d] = { key: p.key, away: (Array.isArray(p.away) ? p.away : []).map((x) => clean(x, 30)).filter(Boolean).slice(0, 8) }; }
  }
  return out;
}
// The AI's notes, by any spelling of a name → only for children in the family, under their real names.
export function kidsNotesFor(raw, members, todayKey) {
  const out = {};
  for (const [k, v] of Object.entries(byName(raw))) {
    const m = (members || []).find((x) => x.name.toLowerCase() === k.toLowerCase());
    if (m && isKid(m, todayKey)) out[m.name] = v;
  }
  return out;
}
// The planner's "Baby" part ({ Mon: { Sam: "…" } }) → only for babies and toddlers in the family.
export function babyFromAi(raw, members, todayKey) {
  const out = {};
  for (const d of DAYS) {
    const day = {};
    for (const [k, v] of Object.entries(byName(raw && raw[d]))) {
      const m = (members || []).find((x) => x.name.toLowerCase() === k.toLowerCase());
      if (m && isLittle(m, todayKey)) day[m.name] = v;
    }
    if (Object.keys(day).length) out[d] = day;
  }
  return out;
}
// The approved week's meals ({ Mon: { Dinner: { dish, kids } } }) + the babies' own ideas → mealNotes.
export function mealNotesFrom(sugg, plan, baby, members, todayKey, planned) {
  const notes = {};
  for (const d of DAYS) for (const s of SLOTS) {
    const meal = sugg && sugg[d] && sugg[d][s];
    const kids = kidsNotesFor(meal && meal.kids, members, todayKey);
    if (meal && Object.keys(kids).length) { notes[d] = notes[d] || {}; notes[d][s] = { dish: (plan && plan[d] && plan[d][s]) || meal.dish, kids }; }
  }
  return normalizeMealNotes({ notes, baby, planned });
}
// Today's notes for a meal, if that dish is still the one planned.
export function notesForMeal(mealNotes, plan, day, slot) {
  const n = mealNotes && mealNotes.notes && mealNotes.notes[day] && mealNotes.notes[day][slot];
  const dish = plan && plan[day] && plan[day][slot];
  return n && dish && n.dish.toLowerCase() === String(dish).trim().toLowerCase() ? n.kids : {};
}

// What the week planner is told about the family: ages, who's home which day, portions, the little ones'
// rules, and to add notes for the children. "" when no one has a birth month or set days (nothing changes).
export function plannerFamilyText(members, todayKey, presence, servings) {
  const kids = (members || []).filter((m) => isKid(m, todayKey));
  const shared = (members || []).filter(hasDays);
  if (!kids.length && !shared.length) return "";
  const week = weekAhead(todayKey);
  const lines = [`THE FAMILY: ${familyLine(members, todayKey, presence, week)}.`];
  if (shared.length) {
    lines.push("PORTIONS EACH DAY (cook for this many — fewer when someone's away): " +
      week.map((d) => { const away = shared.filter((m) => !presence(m.id, d.key)).map((m) => m.name); return `${d.day} ${servingsOn(servings, members, presence, d.key)}${away.length ? ` (${away.join(", ")} away)` : ""}`; }).join(", ") + ".");
  }
  const little = kids.filter((m) => isLittle(m, todayKey));
  if (little.length) lines.push(LITTLE_ONES_RULES);
  if (kids.length) {
    lines.push(`FOR THE CHILDREN: family meals should suit everyone. Give each meal a "kids" part with a short tip for each child who'll be home that day and needs one — e.g. {"${kids[0].name}":"set some aside before the salt and mash it"} — how to serve it for their age (mash, soft fingers, cut small, mild). Leave a child out of a meal when it's fine as it is.`);
    const babies = kids.filter((m) => stageOf(m, todayKey) === "baby");
    if (babies.length) lines.push(`${babies.map((m) => m.name).join(" and ")} also gets their own simple ideas each day: add a "Baby" part to the JSON after "Sun", shaped {"Mon":{"${babies[0].name}":"first foods / finger food / snack for today"}, …} — one line per day: simple, age-right first foods (and if the pantry has baby food like pouches or melties, use them as snacks).`);
  }
  return lines.join("\n");
}
// The same family facts for the meal assistant (no JSON instructions).
export function assistantFamilyText(members, todayKey, presence) {
  if (!(members || []).some((m) => isKid(m, todayKey) || hasDays(m))) return (members || []).map((m) => m.name).join(", ");
  const line = familyLine(members, todayKey, presence, weekAhead(todayKey));
  return (members || []).some((m) => isLittle(m, todayKey)) ? `${line}\n${LITTLE_ONES_RULES}` : line;
}

// The next 7 days as { key, day: "Mon", label: "Sat 5 Dec" } — the plan's weekdays from today.
export function weekAhead(todayKey) {
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(todayKey, i);
    const d = new Date(key + "T12:00:00Z");
    return { key, day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()], label: d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "") };
  });
}

/* ---- is the approved plan still right about who's home? (v1.24.0) ---- */
// At "Use this plan": who (with set days) is away on each plan day → { Mon: { key, away: [names] } }.
export function plannedAway(members, presence, todayKey) {
  const shared = (members || []).filter(hasDays);
  return Object.fromEntries(weekAhead(todayKey).map((d) => [d.day, { key: d.key, away: shared.filter((m) => !presence(m.id, d.key)).map((m) => m.name).sort() }]));
}
// The plan days (today on) where that's changed since: [{ day, key, before, after, more: true if more people home now }]
export function planChanges(planned, members, presence, todayKey) {
  if (!planned || typeof planned !== "object") return [];
  const shared = (members || []).filter(hasDays);
  const out = [];
  for (const [day, p] of Object.entries(planned)) {
    if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.key) || p.key < todayKey) continue;
    const before = (p.away || []).slice().sort();
    const after = shared.filter((m) => !presence(m.id, p.key)).map((m) => m.name).sort();
    if (before.join("|") !== after.join("|")) out.push({ day, key: p.key, before, after, more: after.length < before.length });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
}
// "Alex's days have changed" / "Alex's and Sam's days have changed"
export function changesLine(changes) {
  const names = [...new Set(changes.flatMap((c) => [...c.before, ...c.after]))];
  return names.length ? `${names.map((n) => `${n}'s`).join(" and ")} days have changed since this week was planned` : "";
}

