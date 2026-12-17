// Home Hub — src/core/kids.js
// v1.24.0 — the children's extras, all in one shared collection "kids". Pure — no React, no browser.
//   foods:    the baby's first-foods chart — { [memberId]: { [foodId]: { dates, reaction?, name?, cat? } } } (firstFoods.js)
//   notes:    the chart's notes — { [memberId]: "…" }
//   handover: changeover-day checklist ticks — { "memberId|dateKey": ["Hat", "School bag"] }
//   reviewed: the day the Sunday "week ahead" was last done ("YYYY-MM-DD")
import { addDaysKey, weekdayIndex } from "./dates.js";
import { eventsForDate } from "./calendar.js";
import { hasDays, normalizeDays } from "./family.js";
import { normalizeFoods } from "./firstFoods.js";

const isKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(String(k || ""));
const clean = (v, n = 60) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const emptyKids = () => ({ foods: {}, notes: {}, handover: {}, reviewed: "" });

/* ---------------- first foods: the chart lives in core/firstFoods.js (v1.28.0) ---------------- */
export { ALLERGENS, SECTIONS, TRIES, allergenStatus, chart, chartSummary, firstFoodsText, foodId, logFood, notesOf, setNotes, setReaction, trackedBabies, undoFood } from "./firstFoods.js";

export function normalizeKids(raw) {
  const out = emptyKids();
  if (!raw || typeof raw !== "object") return out;
  for (const [mid, foods] of Object.entries(raw.foods || {})) {
    const f = normalizeFoods(foods);
    if (Object.keys(f).length) out.foods[mid] = f;
  }
  for (const [mid, text] of Object.entries(raw.notes || {})) if (String(text || "").trim()) out.notes[mid] = String(text).slice(0, 2000);
  for (const [k, v] of Object.entries(raw.handover || {})) {
    if (/^[^|]+\|\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v)) out.handover[k] = [...new Set(v.map((x) => clean(x, 40)).filter(Boolean))].slice(0, 30);
  }
  if (isKey(raw.reviewed)) out.reviewed = raw.reviewed;
  return out;
}

/* ---------------- changeover days ---------------- */
// A child in shared care arrives (home today, not yesterday) or leaves (home today, not tomorrow).
export function changeoverOn(member, presence, dateKey) {
  if (!hasDays(member)) return null;
  const today = presence(member.id, dateKey);
  if (!today) return null;
  if (!presence(member.id, addDaysKey(dateKey, 1))) return "leaving";
  if (!presence(member.id, addDaysKey(dateKey, -1))) return "arriving";
  return null;
}
export const checklistOf = (member) => (normalizeDays(member && member.days) || {}).checklist || [];

// Today's checklists: [{ member, kind: "leaving"|"arriving", items: [{ text, done }] }]
export function handoversOn(members, presence, dateKey, kids) {
  const k = normalizeKids(kids);
  return (members || []).flatMap((m) => {
    const kind = changeoverOn(m, presence, dateKey);
    const list = checklistOf(m);
    if (!kind || !list.length) return [];
    const ticked = k.handover[`${m.id}|${dateKey}`] || [];
    return [{ member: m, kind, items: list.map((text) => ({ text, done: ticked.includes(text) })) }];
  });
}
export function toggleHandover(kids, memberId, dateKey, text) {
  const k = normalizeKids(kids), key = `${memberId}|${dateKey}`;
  const cur = k.handover[key] || [];
  const next = cur.includes(text) ? cur.filter((x) => x !== text) : [...cur, text];
  const handover = Object.fromEntries(Object.entries({ ...k.handover, [key]: next }).filter(([kk, v]) => v.length && kk.split("|")[1] >= addDaysKey(dateKey, -14)));
  return { ...k, handover };
}

/* ---------------- the week ahead ---------------- */
// Sunday: the week from tomorrow. Any other day: from today.
export function weekAheadStart(todayKey) { return weekdayIndex(todayKey) === 6 ? addDaysKey(todayKey, 1) : todayKey; }
// Saturday or Sunday afternoon (from 3 pm), until it's been done that day.
export function weekAheadDue(todayKey, hour, kids) {
  const wd = weekdayIndex(todayKey);
  return (wd === 6 || wd === 5) && hour >= 15 && normalizeKids(kids).reviewed !== todayKey;
}
// Seven days: { key, label, events, away: [names], changeovers: [{ name, kind }] }
export function weekAheadDays(todayKey, events, members, presence) {
  const start = weekAheadStart(todayKey);
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(start, i);
    const d = new Date(key + "T12:00:00Z");
    const label = d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
    const shared = (members || []).filter(hasDays);
    return {
      key, label, events: eventsForDate(events || [], key),
      away: shared.filter((m) => !presence(m.id, key)).map((m) => m.name),
      changeovers: shared.map((m) => ({ name: m.name, kind: changeoverOn(m, presence, key) })).filter((c) => c.kind),
    };
  });
}
