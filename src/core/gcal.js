// Home Hub — src/core/gcal.js
// Google Calendar ⇄ Home Hub events. Pure logic (no network): used by the backend's sync and tested
// in tests/regression.test.mjs.
//   • Google events are mirrored into the shared "events" list, one Home Hub event per day they cover,
//     each marked source "google" with a `google` note saying where it lives (account, calendar, id).
//   • Changes made in Home Hub go back to Google first (worker/google.js), then into the list.
import { addDaysKey } from "./dates.js";
import { normalizeRepeat, toRRule } from "./repeat.js";

const DAY_MS = 86400_000;
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
const isTime = (t) => /^\d{2}:\d{2}$/.test(String(t || ""));

// Short, stable tag for a calendar id (calendar ids are long email-like strings).
export function calTag(calendarId) {
  let h = 2166136261;
  for (const ch of String(calendarId)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
}

// An RFC 3339 time from Google ("2026-12-05T13:30:00+10:00" or "…Z") → the date and time in timeZone.
export function zoned(iso, timeZone) {
  const local = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(String(iso || "")); // no offset: already the calendar's own time
  if (local) return { date: local[1], time: local[2] };
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  let parts;
  try {
    parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  } catch { return zoned(iso, "UTC"); }
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}


// One Google event → Home Hub events (none if cancelled; several for a multi-day all-day event).
// ctx: { accountId, calendarId, memberIds (array; [] = whole family) or memberId ("" = family), timeZone,
//        timesOnly + label: show just "Work" (or whatever) with the times — no title or place }
export function fromGoogle(g, ctx) {
  if (!g || !g.id || g.status === "cancelled" || !g.start) return [];
  const google = { acc: ctx.accountId, cal: ctx.calendarId, id: g.id, etag: g.etag || "", rec: !!g.recurringEventId, ...(g.recurringEventId ? { master: String(g.recurringEventId) } : {}) };
  const who = Array.isArray(ctx.memberIds) ? [...ctx.memberIds] : ctx.memberId ? [ctx.memberId] : [];
  const base = {
    title: ctx.timesOnly ? String(ctx.label || "Busy") : String(g.summary || "Busy").trim().slice(0, 200) || "Busy",
    location: ctx.timesOnly ? "" : String(g.location || "").trim().slice(0, 200),
    memberIds: who,
    source: "google",
  };
  if (ctx.timesOnly) google.timesOnly = true;
  const idOf = (n) => `g-${calTag(ctx.calendarId)}-${g.id}${n ? `-${n}` : ""}`;
  if (g.start.date) { // all day; Google's end date is the day after the last day
    if (!isDate(g.start.date)) return [];
    const last = isDate(g.end && g.end.date) ? addDaysKey(g.end.date, -1) : g.start.date;
    // One event, however many days (1.19.6). Before, each day was its own copy, and editing one
    // of them would have cut the event down to that single day in Google.
    return [{ ...base, id: idOf(0), date: g.start.date, ...(last > g.start.date ? { endDate: last } : {}), time: null, endTime: null, google: { ...google, day: 0 } }];
  }
  const s = zoned(g.start.dateTime, g.start.timeZone || ctx.timeZone);
  if (!s) return [];
  const e = g.end && g.end.dateTime ? zoned(g.end.dateTime, g.end.timeZone || ctx.timeZone) : null;
  if (e && e.date > s.date) { // runs past midnight into later days
    const overnight = e.date === addDaysKey(s.date, 1) && e.time === "00:00"; // ends at midnight = same day
    if (!overnight) return [{ ...base, id: idOf(0), date: s.date, endDate: e.date, time: s.time, endTime: e.time, google: { ...google, day: 0 } }];
  }
  const endTime = e && e.date === s.date && e.time > s.time ? e.time : null;
  return [{ ...base, id: idOf(0), date: s.date, time: s.time, endTime, google: { ...google, day: 0 } }];
}

// A Home Hub event → the fields Google needs (create or update). A repeating one (1.29.0) carries its rule.
export function toGoogle(ev, timeZone) {
  const out = { summary: String(ev.title || "").trim() || "Event", location: String(ev.location || "").trim() };
  const rep = normalizeRepeat(ev.repeat, ev.date);
  if (rep) out.recurrence = [toRRule(rep, ev.date, isTime(ev.time))];
  const last = isDate(ev.endDate) && ev.endDate > ev.date ? ev.endDate : ev.date;
  if (!isTime(ev.time)) {
    out.start = { date: ev.date };
    out.end = { date: addDaysKey(last, 1) };
    return out;
  }
  out.start = { dateTime: `${ev.date}T${ev.time}:00`, timeZone };
  if (last > ev.date) { // several days: ends on the last day at its end time (or the start time)
    out.end = { dateTime: `${last}T${isTime(ev.endTime) ? ev.endTime : ev.time}:00`, timeZone };
  } else if (isTime(ev.endTime) && ev.endTime > ev.time) {
    out.end = { dateTime: `${ev.date}T${ev.endTime}:00`, timeZone };
  } else { // an hour, even past midnight
    const t = Date.parse(`${ev.date}T${ev.time}:00Z`) + 3600_000;
    const iso = new Date(t).toISOString();
    out.end = { dateTime: `${iso.slice(0, 10)}T${iso.slice(11, 16)}:00`, timeZone };
  }
  return out;
}

const sameGoogle = (e, acc, cal) => e && e.google && e.google.acc === acc && (cal === undefined || e.google.cal === cal);
const fingerprint = (list) => JSON.stringify(list.map(({ id, title, date, endDate, time, endTime, location, memberIds, google }) =>
  [id, title, date, endDate || null, time || null, endTime || null, location || "", memberIds || [], google && google.etag]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));

// Put one calendar's fresh Google events into the list, in place of what was there for it.
// Returns { events, changed }.
export function mirrorCalendar(events, accountId, calendarId, fresh) {
  const list = Array.isArray(events) ? events : [];
  const before = list.filter((e) => sameGoogle(e, accountId, calendarId));
  if (fingerprint(before) === fingerprint(fresh)) return { events: list, changed: false };
  return { events: [...list.filter((e) => !sameGoogle(e, accountId, calendarId)), ...fresh], changed: true };
}

// Take a whole account's (or one hidden calendar's) events out of the list.
export function dropGoogle(events, accountId, calendarId) {
  const list = Array.isArray(events) ? events : [];
  const out = list.filter((e) => !sameGoogle(e, accountId, calendarId));
  return { events: out, changed: out.length !== list.length };
}

// After a change in Google: swap every Home Hub copy of that Google event for the new ones.
export function replaceGoogleEvent(events, google, fresh) {
  const list = (Array.isArray(events) ? events : []).filter((e) => !(e.google && e.google.acc === google.acc && e.google.cal === google.cal && e.google.id === google.id));
  return [...list, ...fresh];
}

// The dates to fetch: a month back, six months ahead.
export function syncWindow(todayKey) {
  return { timeMin: `${addDaysKey(todayKey, -31)}T00:00:00Z`, timeMax: `${addDaysKey(todayKey, 183)}T00:00:00Z` };
}

// Whose events a Google calendar holds: its own choice in Settings if set (one person, several, or []
// for the whole family); else the family calendar is everyone's; else the account's person.
export function calendarWho(account, cal, family) {
  if (cal && Array.isArray(cal.who)) return [...cal.who];
  if (family && family.acc === account.id && family.cal === (cal && cal.id)) return [];
  return account.memberId ? [account.memberId] : [];
}

// Where a NEW Home Hub event should go in Google, if anywhere:
//   for one person → a shown, writable calendar that's just theirs (e.g. Gemma's "Mia" calendar),
//                    else their own account's "new events go to" calendar;
//   for the whole family → the family calendar chosen in Settings.
// accounts: [{ id, memberId, writeTo, calendars? }]; family: { acc, cal } | null
export function targetFor(ev, accounts, family) {
  const list = Array.isArray(accounts) ? accounts : [];
  const ids = (ev && ev.memberIds) || [];
  if (!ids.length) return family && list.some((a) => a.id === family.acc) ? { acc: family.acc, cal: family.cal } : null;
  for (const id of ids) {
    for (const a of list) {
      const c = (a.calendars || []).find((x) => x.show && x.writable && !x.timesOnly && Array.isArray(x.who) && x.who.length === 1 && x.who[0] === id);
      if (c) return { acc: a.id, cal: c.id };
    }
    const a = list.find((x) => x.memberId === id && x.writeTo);
    if (a) return { acc: a.id, cal: a.writeTo };
  }
  return null;
}

// Google's calendar list → what Home Hub keeps (and shows in Settings). Keeps earlier choices.
export function readCalendarList(items, previous = []) {
  const prev = Object.fromEntries((previous || []).map((c) => [c.id, c]));
  return (Array.isArray(items) ? items : [])
    .filter((c) => c && c.id && !c.deleted)
    .map((c) => ({
      id: c.id,
      name: String(c.summaryOverride || c.summary || c.id).slice(0, 80),
      colour: c.backgroundColor || "#1E74DA",
      primary: !!c.primary,
      writable: c.accessRole === "owner" || c.accessRole === "writer",
      show: prev[c.id] ? !!prev[c.id].show : !!c.primary,
      timeZone: c.timeZone || "",
      ...(prev[c.id] && Array.isArray(prev[c.id].who) ? { who: prev[c.id].who } : {}),
      ...(prev[c.id] && prev[c.id].timesOnly ? { timesOnly: true, label: prev[c.id].label || "Busy" } : {}),
    }))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
}

export const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.readonly"];
export { DAY_MS };
