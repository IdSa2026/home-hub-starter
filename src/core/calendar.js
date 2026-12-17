// Home Hub — src/core/calendar.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
//
// Event: { id, title, date "YYYY-MM-DD", time "HH:MM"|null (null = all day), endTime "HH:MM"|null,
//          endDate "YYYY-MM-DD" (optional, the LAST day of a multi-day event, since 1.19.6),
//          location, source: "local"|"ics"|"google"|"outlook"|"icloud", memberIds: [] }
// memberIds empty (or missing) = a family event that belongs to everyone.
// repeat / skip (since 1.29.0): a repeating event — see core/repeat.js. Each day it falls on gets a copy
// with its dates moved there (.occ = that occurrence's start, .base.series = the saved event).
import { atOccurrence, fromRRule, isRepeating, occurrenceFor } from "./repeat.js";

const pad = (n) => String(n).padStart(2, "0");

// Parse an ICS date/time value. "…Z" values are UTC and are converted to local time;
// TZID / floating values are taken as written. Returns { date, time|null }.
export function parseIcsDateTime(val) {
  const m = String(val).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null };
  if (m[7]) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}

// Minimal ICS parser: unfolds continuation lines, extracts VEVENTs (start, end, title, place).
export function parseICS(text, memberIds = []) {
  const unfolded = String(text).replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);
  const out = [];
  let cur = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") {
      if (cur && cur.title && cur.date) out.push(cur);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).split(";")[0].toUpperCase();
    const val = line.slice(i + 1).trim();
    if (key === "SUMMARY") cur.title = val.replace(/\\,/g, ",").replace(/\\n/g, " ");
    else if (key === "UID") cur.uid = val;
    else if (key === "LOCATION") cur.location = val.replace(/\\,/g, ",");
    else if (key === "DTSTART") { const p = parseIcsDateTime(val); if (p) { cur.date = p.date; cur.time = p.time; } }
    else if (key === "DTEND") { const p = parseIcsDateTime(val); if (p) { cur.endDate = p.date; cur.endTime = p.time; } }
    else if (key === "RRULE") cur.rrule = val;
  }
  return out.map((e, idx) => ({
    id: "ics-" + (e.uid || "row" + idx),
    title: e.title,
    date: e.date,
    time: e.time || null,
    endTime: e.time && e.endTime && e.endDate === e.date ? e.endTime : null,
    location: e.location || "",
    source: "ics",
    memberIds: [...memberIds],
    ...(e.rrule && fromRRule(e.rrule, e.date) ? { repeat: fromRRule(e.rrule, e.date) } : {}), // a repeating event keeps repeating (1.29.0)
  }));
}

// Events that start within [now, now + leadMs] and have not fired yet. A repeating event's occurrences
// (today's and tomorrow's) each fire once: their id is "<id>@<date>" (alertId).
export const alertId = (ev) => (ev.occ ? `${ev.id}@${ev.occ}` : ev.id);
export function dueAlerts(events, nowMs, leadMs, firedIds) {
  const due = [];
  const d = new Date(nowMs), pad2 = (n) => String(n).padStart(2, "0");
  const today = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const t2 = new Date(nowMs + 86_400_000), tomorrow = `${t2.getFullYear()}-${pad2(t2.getMonth() + 1)}-${pad2(t2.getDate())}`;
  const list = [...events.filter((e) => !isRepeating(e)),
    ...events.filter(isRepeating).flatMap((e) => [today, tomorrow].map((k) => { const s = occurrenceFor(e, k); return s === k ? atOccurrence(e, s) : null; }).filter(Boolean))];
  for (const ev of list) {
    if (!ev.time || firedIds.includes(alertId(ev))) continue;
    const start = new Date(`${ev.date}T${ev.time}:00`).getTime();
    if (Number.isNaN(start)) continue;
    const delta = start - nowMs;
    if (delta <= leadMs && delta > -60000) due.push(ev);
  }
  return due;
}

// ---- multi-day events (1.19.6) ----
const isKey = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
export function lastDay(ev) {
  return ev && isKey(ev.endDate) && ev.endDate > ev.date ? ev.endDate : ev && ev.date;
}
export const isMultiDay = (ev) => lastDay(ev) !== (ev && ev.date);
export function isOnDay(ev, dateKey) {
  if (!ev) return false;
  if (isRepeating(ev)) return !!occurrenceFor(ev, dateKey);
  return ev.date <= dateKey && dateKey <= lastDay(ev);
}
const keyMs = (k) => Date.parse(k + "T12:00:00Z");
const shortDay = (k) => new Date(keyMs(k)).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");

// One event as it looks on one day of its span: the times that apply that day (first day from its start
// time, last day until its end time, days between all day), with the real event kept in .base for editing.
export function onDay(ev, dateKey) {
  if (isRepeating(ev)) {                    // this occurrence, as its own event (edits know the series via .base.series)
    const occ = atOccurrence(ev, occurrenceFor(ev, dateKey));
    return isMultiDay(occ) ? oneDayOf(occ, dateKey) : { ...occ, base: occ };
  }
  return oneDayOf(ev, dateKey);
}
function oneDayOf(ev, dateKey) {
  if (!isMultiDay(ev)) return ev;
  const first = dateKey === ev.date, last = dateKey === lastDay(ev);
  const total = Math.round((keyMs(lastDay(ev)) - keyMs(ev.date)) / 86_400_000) + 1;
  const n = Math.round((keyMs(dateKey) - keyMs(ev.date)) / 86_400_000) + 1;
  const time = ev.time && first ? ev.time : ev.time && last && ev.endTime ? "00:00" : null;
  const endTime = ev.time && first ? null : ev.time && last && ev.endTime ? ev.endTime : null;
  return { ...ev, time, endTime, base: ev, span: { day: n, of: total, first, last } };
}
// The event as saved, for editing (a day's view carries the original in .base).
export const baseEvent = (ev) => (ev && ev.base ? ev.base : ev);

export function eventsForDate(events, dateKey) {
  return events
    .filter((e) => isOnDay(e, dateKey))
    .map((e) => onDay(e, dateKey))
    .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99")); // all-day events last
}
// ---- family members ----
export function isFamilyEvent(ev) {
  return !ev.memberIds || ev.memberIds.length === 0;
}
// A person's calendar = their own events + family events. memberId null = everyone's.
export function eventsForMember(events, memberId) {
  if (!memberId) return events;
  return events.filter((e) => isFamilyEvent(e) || e.memberIds.includes(memberId));
}

// ---- day timeline ----
export function toMinutes(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
// Default length when an event has no (valid) end time.
export const DEFAULT_EVENT_MINUTES = 60;

// Lay out one day's timed events for a timeline. Overlapping events sit side by side.
// Returns [{ ev, start, end, col, cols }] in minutes from midnight; all-day events are skipped.
export function layoutDay(events) {
  const timed = events
    .filter((e) => e.time)
    .map((ev) => {
      const start = toMinutes(ev.time);
      let end = toMinutes(ev.endTime);
      if (ev.span && ev.span.first) end = 24 * 60;                // the first day of a multi-day event runs to midnight
      else if (end === null || end <= start) end = start + DEFAULT_EVENT_MINUTES;
      return { ev, start, end };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let cluster = [], clusterEnd = -1;
  const flush = () => {
    const colsEnd = []; // end minute of last event in each column
    for (const item of cluster) {
      let c = colsEnd.findIndex((end) => end <= item.start);
      if (c === -1) { c = colsEnd.length; colsEnd.push(item.end); } else colsEnd[c] = item.end;
      item.col = c;
    }
    for (const item of cluster) out.push({ ...item, cols: colsEnd.length });
    cluster = []; clusterEnd = -1;
  };
  for (const item of timed) {
    if (cluster.length && item.start >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  if (cluster.length) flush();
  return out;
}

export function formatTimeRange(ev) {
  if (ev && ev.span) { // one day of a multi-day event
    const b = ev.base, end = shortDay(lastDay(b));
    if (ev.span.first) return b.time ? `${b.time} → ${end}` : `All day → ${end}`;
    if (ev.span.last) return b.time && b.endTime ? `until ${b.endTime}` : `Last day`;
    return `All day · day ${ev.span.day} of ${ev.span.of}`;
  }
  if (ev && isMultiDay(ev)) { // the whole event
    const from = `${shortDay(ev.date)}${ev.time ? " " + ev.time : ""}`, to = `${shortDay(lastDay(ev))}${ev.time && ev.endTime ? " " + ev.endTime : ""}`;
    return `${from} – ${to}`;
  }
  if (!ev.time) return "All day";
  return ev.endTime ? `${ev.time}–${ev.endTime}` : ev.time;
}

// The form's dates → what's saved: an end date only when it's after the start (otherwise none).
export function withEndDate(ev, endDate) {
  const out = { ...ev };
  if (isKey(endDate) && endDate > ev.date) out.endDate = endDate; else delete out.endDate;
  if (out.time && out.endDate) { if (!out.endTime) out.endTime = out.time; }                        // ends at the same time on the last day
  else if (out.time && out.endTime && out.endTime <= out.time) out.endTime = null;                    // a one-day event can't end before it starts
  return out;
}
