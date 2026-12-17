// Home Hub — src/core/repeat.js
// v1.29.0 — repeating events. Pure — no React, no browser.
// An event may carry  repeat: { freq: "daily"|"weekly"|"monthly"|"yearly", every: 1–30, days?: [0–6] (weekly;
// 0 = Sunday), until?: "YYYY-MM-DD" }  and  skip: ["YYYY-MM-DD", …]  (occurrences deleted or changed on
// their own — a changed one is saved as its own event). The event's own date is the first occurrence.
const isKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(String(k || ""));
const ms = (k) => Date.parse(k + "T12:00:00Z");
const dayDiff = (a, b) => Math.round((ms(b) - ms(a)) / 86_400_000);
const dow = (k) => new Date(ms(k)).getUTCDay();
const ymd = (k) => k.split("-").map(Number);
const addDays = (k, n) => new Date(ms(k) + n * 86_400_000).toISOString().slice(0, 10);
const FREQS = ["daily", "weekly", "monthly", "yearly"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const RR_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export function normalizeRepeat(r, startKey) {
  if (!r || typeof r !== "object" || !FREQS.includes(r.freq)) return null;
  const out = { freq: r.freq, every: Math.max(1, Math.min(30, Math.round(Number(r.every) || 1))) };
  if (r.freq === "weekly") {
    const days = [...new Set((Array.isArray(r.days) ? r.days : []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
    out.days = days.length ? days : isKey(startKey) ? [dow(startKey)] : [1];
  }
  if (isKey(r.until) && (!isKey(startKey) || r.until >= startKey)) out.until = r.until;
  return out;
}
export const isRepeating = (ev) => !!(ev && normalizeRepeat(ev.repeat, ev.date));

// Does a repeating event START on dateKey?
export function startsOn(ev, dateKey) {
  const r = normalizeRepeat(ev && ev.repeat, ev && ev.date);
  if (!r || !isKey(dateKey) || dateKey < ev.date || (r.until && dateKey > r.until)) return false;
  if (Array.isArray(ev.skip) && ev.skip.includes(dateKey)) return false;
  const [sy, sm, sd] = ymd(ev.date), [y, m, d] = ymd(dateKey);
  if (r.freq === "daily") return dayDiff(ev.date, dateKey) % r.every === 0;
  if (r.freq === "weekly") {
    if (!r.days.includes(dow(dateKey))) return false;
    const mon = (k) => addDays(k, -((dow(k) + 6) % 7));             // weeks start on Monday
    return (dayDiff(mon(ev.date), mon(dateKey)) / 7) % r.every === 0;
  }
  if (r.freq === "monthly") return d === sd && ((y - sy) * 12 + (m - sm)) % r.every === 0;
  return m === sm && d === sd && (y - sy) % r.every === 0;      // yearly (29 Feb only in leap years)
}
// For an event over several days: the start of the occurrence that covers dateKey, or null.
export function occurrenceFor(ev, dateKey) {
  if (!isRepeating(ev)) return null;
  const span = isKey(ev.endDate) && ev.endDate > ev.date ? dayDiff(ev.date, ev.endDate) : 0;
  for (let back = 0; back <= Math.min(span, 60); back++) {
    const s = addDays(dateKey, -back);
    if (startsOn(ev, s)) return s;
  }
  return null;
}
// The event as it falls on one occurrence: its dates moved there, the series kept in .series.
export function atOccurrence(ev, start) {
  const span = isKey(ev.endDate) && ev.endDate > ev.date ? dayDiff(ev.date, ev.endDate) : 0;
  const out = { ...ev, date: start, occ: start, series: ev };
  if (span) out.endDate = addDays(start, span); else delete out.endDate;
  return out;
}
// The next n starts from fromKey (for the form's "next: …" line and the Home agenda).
export function nextStarts(ev, fromKey, n = 3, horizonDays = 800) {
  const out = [];
  if (!isRepeating(ev)) return out;
  let k = fromKey > ev.date ? fromKey : ev.date;
  for (let i = 0; i < horizonDays && out.length < n; i++, k = addDays(k, 1)) if (startsOn(ev, k)) out.push(k);
  return out;
}

// "Every week on Mon, Wed · until 20 Dec 2026"
const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
const longDate = (k) => new Date(ms(k)).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export function repeatLabel(repeat, startKey) {
  const r = normalizeRepeat(repeat, startKey);
  if (!r) return "Doesn't repeat";
  const n = r.every;
  let s;
  if (r.freq === "daily") s = n === 1 ? "Every day" : `Every ${n} days`;
  else if (r.freq === "weekly") {
    const wk = r.days.join() === "1,2,3,4,5" ? null : r.days.map((d) => DAY_NAMES[d]).join(", ");
    s = n === 1 ? (wk ? `Every week on ${wk}` : "Every weekday (Mon–Fri)") : n === 2 ? `Every 2 weeks on ${wk || "Mon–Fri"}` : `Every ${n} weeks on ${wk || "Mon–Fri"}`;
  } else if (r.freq === "monthly") s = `${n === 1 ? "Every month" : `Every ${n} months`}${isKey(startKey) ? ` on the ${ord(ymd(startKey)[2])}` : ""}`;
  else s = `${n === 1 ? "Every year" : `Every ${n} years`}${isKey(startKey) ? ` on ${new Date(ms(startKey)).toLocaleDateString("en-AU", { day: "numeric", month: "long", timeZone: "UTC" })}` : ""}`;
  return r.until ? `${s} · until ${longDate(r.until)}` : s;
}

// The form's quick choices → a repeat.
export function presetRepeat(choice, startKey) {
  const d = isKey(startKey) ? dow(startKey) : 1;
  switch (choice) {
    case "daily": return { freq: "daily", every: 1 };
    case "weekdays": return { freq: "weekly", every: 1, days: [1, 2, 3, 4, 5] };
    case "weekly": return { freq: "weekly", every: 1, days: [d] };
    case "fortnightly": return { freq: "weekly", every: 2, days: [d] };
    case "monthly": return { freq: "monthly", every: 1 };
    case "yearly": return { freq: "yearly", every: 1 };
    default: return null;
  }
}
export function presetOf(repeat, startKey) {
  const r = normalizeRepeat(repeat, startKey);
  if (!r) return "none";
  for (const p of ["daily", "weekdays", "weekly", "fortnightly", "monthly", "yearly"]) {
    const x = normalizeRepeat(presetRepeat(p, startKey), startKey);
    if (x.freq === r.freq && x.every === r.every && JSON.stringify(x.days || null) === JSON.stringify(r.days || null)) return p;
  }
  return "custom";
}

// ---- the standard repeat rule (Google Calendar, .ics files) ----
// timed: the event has a start time (Google wants UNTIL as a UTC date-time then).
export function toRRule(repeat, startKey, timed) {
  const r = normalizeRepeat(repeat, startKey);
  if (!r) return null;
  const parts = [`FREQ=${r.freq.toUpperCase()}`];
  if (r.every > 1) parts.push(`INTERVAL=${r.every}`);
  if (r.freq === "weekly") parts.push(`BYDAY=${r.days.map((d) => RR_DAYS[d]).join(",")}`);
  if (r.until) parts.push(`UNTIL=${r.until.replace(/-/g, "")}${timed ? "T235959Z" : ""}`);
  return `RRULE:${parts.join(";")}`;
}
// "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=…" → a repeat Home Hub can show (null for ones it can't, e.g. COUNT
// or "2nd Tuesday" rules — those still come through Google one occurrence at a time).
export function fromRRule(rule, startKey) {
  const body = String(rule || "").replace(/^RRULE:/i, "");
  const p = Object.fromEntries(body.split(";").map((x) => x.split("=")).filter((x) => x.length === 2).map(([k, v]) => [k.toUpperCase(), v]));
  const freq = String(p.FREQ || "").toLowerCase();
  if (!FREQS.includes(freq) || p.COUNT || p.BYSETPOS || (p.BYDAY && freq !== "weekly") || p.BYMONTHDAY) return null;
  const out = { freq, every: Number(p.INTERVAL) || 1 };
  if (freq === "weekly" && p.BYDAY) out.days = p.BYDAY.split(",").map((x) => RR_DAYS.indexOf(x.replace(/^[+-]?\d+/, ""))).filter((x) => x >= 0);
  const u = /^(\d{4})(\d{2})(\d{2})/.exec(p.UNTIL || "");
  if (u) out.until = `${u[1]}-${u[2]}-${u[3]}`;
  return normalizeRepeat(out, startKey);
}
