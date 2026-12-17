// Home Hub — src/core/chores.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
import { addDaysKey, weekdayIndex } from "./dates.js";

// ---- tasks (called "chores" in code since v1.2) ----
export const CHORE_SECTIONS = ["Morning", "Afternoon", "Evening", "Chores"];

// Repeat options. Days are Monday = 0 … Sunday = 6.
export const REPEAT_PRESETS = [
  { id: "daily", label: "Every day", repeat: { type: "daily" } },
  { id: "weekdays", label: "Weekdays", repeat: { type: "weekly", days: [0, 1, 2, 3, 4] } },
  { id: "weekends", label: "Weekends", repeat: { type: "weekly", days: [5, 6] } },
  { id: "custom", label: "Choose days", repeat: { type: "weekly", days: [] } },
  { id: "once", label: "One day only", repeat: { type: "once", date: null } },
];

// Is this task due on the given day? Tasks with no repeat are daily (pre-1.5 behaviour).
export function isDueOn(chore, dateKey) {
  const r = chore.repeat;
  if (!r || r.type === "daily") return true;
  if (r.type === "weekly") return Array.isArray(r.days) && r.days.includes(weekdayIndex(dateKey));
  if (r.type === "once") return r.date === dateKey;
  return true;
}

export function repeatLabel(repeat) {
  if (!repeat || repeat.type === "daily") return "Every day";
  if (repeat.type === "once") return repeat.date ? `Only ${repeat.date}` : "One day only";
  const days = [...(repeat.days || [])].sort();
  if (days.join() === "0,1,2,3,4") return "Weekdays";
  if (days.join() === "5,6") return "Weekends";
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return days.length ? days.map((d) => names[d]).join(", ") : "No days chosen";
}

// Completion is keyed by day, so tasks reset automatically each date.
export function choreKey(dateKey, memberId, choreId) {
  return `${dateKey}|${memberId}|${choreId}`;
}

// A task applies to a member if assignedTo is "all", missing, or includes them.
export function choresForMember(chores, memberId) {
  return chores.filter(
    (c) => !c.assignedTo || c.assignedTo === "all" || (Array.isArray(c.assignedTo) && c.assignedTo.includes(memberId))
  );
}

// ---- "Not done" → moved to another day / time (1.35.0) ----
// Saved on the task itself as moves: [{ member, from, to, time, section }] — for that one person, that one day.
// On the new day the task shows as its own copy (id "<task>@<from day>", so it can be ticked separately even if
// the task is also due that day), at the new time; on the old day it shows as moved, and doesn't count.
const movesOf = (c) => (Array.isArray(c && c.moves) ? c.moves : []);
export const sectionForTime = (time) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(time || ""));
  if (!m) return "";
  const h = Number(m[1]);
  return h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
};
export const movedAway = (chore, memberId, dateKey) => movesOf(chore).find((m) => m.member === memberId && m.from === dateKey) || null;
export function movedHere(chores, memberId, dateKey) {
  const out = [];
  for (const c of chores || []) for (const m of movesOf(c)) {
    if (m.member !== memberId || m.to !== dateKey) continue;
    out.push({ ...c, id: `${c.id}@${m.from}`, baseId: c.id, movedFrom: m.from, dueTime: m.time || "", section: m.section || sectionForTime(m.time) || c.section || "Chores", moves: undefined });
  }
  return out;
}
// Tasks moved away from this day (for showing "moved to Thu 4:30 pm").
export function movedAwayFrom(chores, memberId, dateKey) {
  const out = [];
  for (const c of choresForMember(chores || [], memberId)) { const m = movedAway(c, memberId, dateKey); if (m) out.push({ chore: c, move: m }); }
  return out;
}
// Move one person's task from a day to another day (and optional "HH:MM"). Moving a moved copy again keeps its
// original day. Old moves (more than 60 days ago) are tidied away.
export function moveChore(chore, { member, from, to, time = "" }, todayKey) {
  const keepFrom = todayKey ? addDaysKey(todayKey, -60) : "";
  const moves = movesOf(chore).filter((m) => !(m.member === member && m.from === from) && (!keepFrom || m.to >= keepFrom));
  const t = /^\d{1,2}:\d{2}$/.test(String(time || "")) ? time : "";
  return { ...chore, moves: [...moves, { member, from, to, time: t, section: sectionForTime(t) }] };
}
export const unmoveChore = (chore, member, from) => ({ ...chore, moves: movesOf(chore).filter((m) => !(m.member === member && m.from === from)) });

// Tasks for a member that are due on a given day (moved-away ones out, moved-here ones in).
export function choresDueFor(chores, memberId, dateKey) {
  return [
    ...choresForMember(chores, memberId).filter((c) => isDueOn(c, dateKey) && !movedAway(c, memberId, dateKey)),
    ...movedHere(chores, memberId, dateKey),
  ];
}

// Tasks in one section; when dateKey is given, only those due that day.
export function choresInSection(chores, memberId, section, dateKey) {
  const list = dateKey ? choresDueFor(chores, memberId, dateKey) : choresForMember(chores, memberId);
  return list
    .filter((c) => (c.section || "Chores") === section)
    .sort((a, b) => (a.dueTime || "").localeCompare(b.dueTime || "") || (a.order ?? 0) - (b.order ?? 0));
}

// Stars a completion is worth. Since 1.5 the stored value IS the stars earned
// (locked in at tick time); older saves stored `true`, which falls back to the task's value.
export function completionStars(value, chore) {
  if (typeof value === "number") return value;
  return value ? (chore && chore.stars) || 0 : 0;
}

export function memberChoreProgress(chores, completions, memberId, dateKey) {
  const list = choresDueFor(chores, memberId, dateKey);
  let done = 0;
  for (const c of list) if (completions[choreKey(dateKey, memberId, c.id)]) done++;
  return { done, total: list.length };
}

export function memberStars(chores, completions, memberId, dateKey) {
  const byId = Object.fromEntries(chores.map((c) => [c.id, c]));
  let stars = 0;
  const prefix = `${dateKey}|${memberId}|`;
  for (const [k, v] of Object.entries(completions)) {
    if (k.startsWith(prefix)) stars += completionStars(v, byId[k.slice(prefix.length)]);
  }
  return stars;
}

// Keep the last `keepDays` days of completions (default 60) — enough for streaks and
// the weekly leaderboard, while keeping storage bounded. keepDays = 0 keeps only today.
export function pruneCompletions(completions, todayKey, keepDays = 60) {
  const oldest = addDaysKey(todayKey, -keepDays);
  const out = {};
  for (const k of Object.keys(completions)) {
    const day = k.slice(0, 10);
    if (day >= oldest && day <= todayKey) out[k] = completions[k];
  }
  return out;
}
