// Home Hub — src/core/icsfeed.js
// Calendar links (an .ics address — e.g. a calendar published from Outlook): read the file, expand
// repeating events into the dates Home Hub shows, put times into the household's time zone.
// Pure logic (no network); the backend fetches the file (worker/feeds.js). Tested in tests/regression.test.mjs.
import { addDaysKey } from "./dates.js";
import { calTag, zoned } from "./gcal.js";

const pad = (n) => String(n).padStart(2, "0");
const MAX_PER_EVENT = 400;

// Outlook writes Windows time-zone names. The Australian ones (and UTC) → IANA names.
const WINDOWS_TZ = {
  "e. australia standard time": "Australia/Brisbane",
  "aus eastern standard time": "Australia/Sydney",
  "cen. australia standard time": "Australia/Adelaide",
  "aus central standard time": "Australia/Darwin",
  "w. australia standard time": "Australia/Perth",
  "tasmania standard time": "Australia/Hobart",
  "lord howe standard time": "Australia/Lord_Howe",
  "new zealand standard time": "Pacific/Auckland",
  "utc": "UTC", "gmt standard time": "Europe/London",
};
export function ianaZone(tzid, fallback) {
  const raw = String(tzid || "").replace(/^"|"$/g, "").trim();
  if (!raw) return fallback;
  const w = WINDOWS_TZ[raw.toLowerCase()];
  if (w) return w;
  try { new Intl.DateTimeFormat("en", { timeZone: raw }); return raw; } catch { return fallback; }
}

// Wall-clock time in one zone → the same moment's date and time in another zone.
function offsetMinutes(utcMs, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - utcMs) / 60000;
}
export function convertWall(date, time, fromTz, toTz) {
  if (!time || fromTz === toTz) return { date, time };
  const [y, m, d] = date.split("-").map(Number), [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let utc = guess - offsetMinutes(guess, fromTz) * 60000;
  utc = guess - offsetMinutes(utc, fromTz) * 60000; // second pass settles daylight-saving edges
  return zoned(new Date(utc).toISOString(), toTz);
}

// One ICS date-time value (with its parameters) → { date, time|null } in the household zone.
function readTime(params, val, homeTz) {
  const m = String(val).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4] || /VALUE=DATE(?!-)/i.test(params)) return { date, time: null };
  const time = `${m[4]}:${m[5]}`;
  if (m[7]) return zoned(`${date}T${time}:${m[6] || "00"}Z`, homeTz);
  const tzid = (/TZID=([^;:]+)/i.exec(params) || [])[1];
  return convertWall(date, time, ianaZone(tzid, homeTz), homeTz);
}

const unescape = (v) => String(v).replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

// The file → raw events: { uid, title, location, start, end, rrule, exdates[], recurrenceId, cancelled }
export function readIcs(text, homeTz) {
  const lines = String(text || "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const out = [];
  let cur = null, depth = 0;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = { exdates: [] }; depth = 0; continue; }
    if (!cur) continue;
    if (/^BEGIN:/.test(line)) { depth++; continue; }       // VALARM etc. inside an event
    if (/^END:/.test(line) && line !== "END:VEVENT") { depth--; continue; }
    if (line === "END:VEVENT") { if (cur.start) out.push(cur); cur = null; continue; }
    if (depth > 0) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const head = line.slice(0, i), val = line.slice(i + 1);
    const key = head.split(";")[0].toUpperCase(), params = head.slice(key.length);
    if (key === "UID") cur.uid = val.trim();
    else if (key === "SUMMARY") cur.title = unescape(val);
    else if (key === "LOCATION") cur.location = unescape(val);
    else if (key === "STATUS") cur.cancelled = /CANCELLED/i.test(val);
    else if (key === "RRULE") cur.rrule = val.trim();
    else if (key === "DTSTART") { cur.start = readTime(params, val, homeTz); cur.startRaw = { params, val }; }
    else if (key === "DTEND") cur.end = readTime(params, val, homeTz);
    else if (key === "DURATION") cur.duration = val.trim();
    else if (key === "EXDATE") for (const v of val.split(",")) { const t = readTime(params, v, homeTz); if (t) cur.exdates.push(t.date); }
    else if (key === "RECURRENCE-ID") { const t = readTime(params, val, homeTz); if (t) cur.recurrenceId = t.date; }
  }
  return out;
}

const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const dowOf = (key) => new Date(key + "T12:00:00Z").getUTCDay();
const ymd = (key) => key.split("-").map(Number);
const monthDays = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

function parseRule(rule) {
  const r = Object.fromEntries(String(rule).split(";").map((p) => p.split("=")).filter((p) => p.length === 2).map(([k, v]) => [k.toUpperCase(), v]));
  return {
    freq: r.FREQ, interval: Math.max(1, Number(r.INTERVAL) || 1), count: r.COUNT ? Number(r.COUNT) : null,
    until: r.UNTIL ? `${r.UNTIL.slice(0, 4)}-${r.UNTIL.slice(4, 6)}-${r.UNTIL.slice(6, 8)}` : null,
    byday: r.BYDAY ? r.BYDAY.split(",").map((d) => { const m = /^([+-]?\d+)?([A-Z]{2})$/.exec(d.trim()); return m ? { n: m[1] ? Number(m[1]) : 0, dow: DAYS[m[2]] } : null; }).filter(Boolean) : [],
    bymonthday: r.BYMONTHDAY ? r.BYMONTHDAY.split(",").map(Number) : [],
  };
}

// The nth weekday of a month (n<0 counts from the end) → "YYYY-MM-DD" or null.
function nthWeekday(y, m, dow, n) {
  const days = monthDays(y, m);
  const list = [];
  for (let d = 1; d <= days; d++) if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === dow) list.push(d);
  const d = n > 0 ? list[n - 1] : list[list.length + n];
  return d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

// Dates a repeating event falls on (first one included), up to `last` and the rule's own end.
export function expandDates(startKey, rule, last) {
  const r = parseRule(rule);
  const end = r.until && r.until < last ? r.until : last;
  const out = [];
  const take = (k) => { if (k >= startKey && k <= end && (r.count === null || out.length < r.count)) out.push(k); };
  const done = () => out.length >= MAX_PER_EVENT || (r.count !== null && out.length >= r.count);
  if (r.freq === "DAILY") {
    for (let k = startKey; k <= end && !done(); k = addDaysKey(k, r.interval)) take(k);
  } else if (r.freq === "WEEKLY") {
    const fromMon = (dow) => (dow + 6) % 7; // weeks start on Monday (the ICS default)
    const days = (r.byday.length ? r.byday.map((b) => b.dow) : [dowOf(startKey)]).map(fromMon).sort((x, y) => x - y);
    let weekStart = addDaysKey(startKey, -fromMon(dowOf(startKey)));
    for (let guard = 0; weekStart <= end && !done() && guard < 2000; guard++, weekStart = addDaysKey(weekStart, 7 * r.interval)) {
      for (const d of days) { if (done()) break; take(addDaysKey(weekStart, d)); }
    }
  } else if (r.freq === "MONTHLY") {
    let [y, m] = ymd(startKey);
    const startDay = ymd(startKey)[2];
    for (let guard = 0; `${y}-${pad(m)}-01` <= end && !done() && guard < 600; guard++) {
      const keys = r.byday.length ? r.byday.map((b) => nthWeekday(y, m, b.dow, b.n || 1)).filter(Boolean)
        : (r.bymonthday.length ? r.bymonthday : [startDay]).map((d) => (d > 0 && d <= monthDays(y, m) ? `${y}-${pad(m)}-${pad(d)}` : d < 0 ? `${y}-${pad(m)}-${pad(monthDays(y, m) + d + 1)}` : null)).filter(Boolean);
      for (const k of keys.sort()) { if (done()) break; take(k); }
      m += r.interval; while (m > 12) { m -= 12; y++; }
    }
  } else if (r.freq === "YEARLY") {
    let [y] = ymd(startKey);
    const [, sm, sd] = ymd(startKey);
    for (let guard = 0; `${y}-01-01` <= end && !done() && guard < 200; guard++, y += r.interval) {
      if (sd <= monthDays(y, sm)) take(`${y}-${pad(sm)}-${pad(sd)}`);
    }
  } else take(startKey);
  return out;
}

// A calendar link's file → Home Hub events for the window, as one feed's events.
// feed: { id, label, memberIds, timesOnly } ; range: { from, to } as "YYYY-MM-DD"
export function feedEvents(text, feed, homeTz, range) {
  const raw = readIcs(text, homeTz);
  const overrides = new Map(); // uid|date → replacement (or cancellation)
  for (const e of raw) if (e.uid && e.recurrenceId) overrides.set(`${e.uid}|${e.recurrenceId}`, e);
  const tag = calTag(feed.id);
  const out = [];
  const shape = (e, date, n) => {
    const time = e.start.time || null;
    const sameDayEnd = e.end && e.end.date === e.start.date && e.end.time && time && e.end.time > time ? e.end.time : null;
    return {
      id: `l-${tag}-${calTag(e.uid || e.title + e.start.date)}-${date}${n ? `-${n}` : ""}`,
      title: feed.timesOnly ? (feed.label || "Busy") : (e.title || feed.label || "Busy"),
      location: feed.timesOnly ? "" : (e.location || ""),
      date, time, endTime: sameDayEnd,
      memberIds: Array.isArray(feed.memberIds) ? [...feed.memberIds] : [],
      source: "link", link: { feed: feed.id, uid: e.uid || "" },
    };
  };
  for (const e of raw) {
    if (e.recurrenceId || e.cancelled || !e.start) continue;
    const dates = e.rrule ? expandDates(e.start.date, e.rrule, range.to) : [e.start.date];
    for (const date of dates) {
      if (date < range.from || date > range.to || e.exdates.includes(date)) continue;
      const o = overrides.get(`${e.uid}|${date}`);
      if (o) { if (!o.cancelled && o.start && o.start.date >= range.from && o.start.date <= range.to) out.push(shape(o, o.start.date, 0)); continue; }
      const span = !e.start.time && e.end && e.end.date > e.start.date ? Math.round((Date.parse(e.end.date) - Date.parse(e.start.date)) / 86400000) : 1;
      for (let n = 0; n < Math.min(span, 14); n++) out.push(shape(e, addDaysKey(date, n), n)); // all-day over several days: one per day
    }
  }
  return out;
}

// Swap one feed's events in the shared list. Returns { events, changed }.
export function mirrorFeed(events, feedId, fresh) {
  const list = Array.isArray(events) ? events : [];
  const mine = (e) => e && e.link && e.link.feed === feedId;
  const key = (l) => JSON.stringify(l.map((e) => [e.id, e.title, e.date, e.time, e.endTime, e.location, e.memberIds]).sort());
  if (key(list.filter(mine)) === key(fresh)) return { events: list, changed: false };
  return { events: [...list.filter((e) => !mine(e)), ...fresh], changed: true };
}

// What a device may see of a link: the host only, never the private part of the address.
export function maskLink(url) {
  try { const u = new URL(url); return `${u.host}/…${u.pathname.slice(-6)}`; } catch { return "(link)"; }
}

// Accept http(s) and webcal links; webcal is the same thing over https.
export function cleanLink(url) {
  const s = String(url || "").trim().replace(/^webcals?:\/\//i, "https://");
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.toString() : null; } catch { return null; }
}
