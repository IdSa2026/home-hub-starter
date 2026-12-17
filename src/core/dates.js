// Home Hub — src/core/dates.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.

export function toDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

// ---- week view ----
// Monday-start week containing `date`, as 7 Date objects at local midnight.
export function startOfWeek(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  d.setDate(d.getDate() - dow);
  return d;
}
// Seven days starting from `date` — the calendar's week view starts with today on the left (1.27.0).
export function daysFrom(date, n = 7) {
  return Array.from({ length: n }, (_, i) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + i));
}
export function weekDates(date) {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

// ---- date-key arithmetic (keys are "YYYY-MM-DD", local time) ----
export function keyToDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDaysKey(dateKey, n) {
  const d = keyToDate(dateKey);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}
// Monday = 0 … Sunday = 6
export function weekdayIndex(dateKey) {
  return (keyToDate(dateKey).getDay() + 6) % 7;
}
export function weekStartKey(dateKey) {
  return addDaysKey(dateKey, -weekdayIndex(dateKey));
}

// The top bar's hello: morning until noon, afternoon until 5 pm, then evening.
export function greeting(hour) {
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}
