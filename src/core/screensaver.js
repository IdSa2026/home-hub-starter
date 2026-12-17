// Home Hub — src/core/screensaver.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.

// ---- photo rotation / screensaver ----
export function nextIndex(current, length) {
  if (!length || length < 1) return 0;
  return (current + 1) % length;
}

export function isIdle(lastActivityMs, nowMs, timeoutMinutes) {
  if (!timeoutMinutes || timeoutMinutes <= 0) return false;
  return nowMs - lastActivityMs >= timeoutMinutes * 60 * 1000;
}

// ---- the slideshow (1.21.0) ----
// A fresh random order each time round, never starting with the photo just shown (so no repeat at the join).
export function shuffleOrder(n, avoidFirst = -1, rand = Math.random) {
  const order = Array.from({ length: Math.max(0, n) }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  if (order.length > 1 && order[0] === avoidFirst) [order[0], order[1]] = [order[1], order[0]];
  return order;
}
export function startShow(n, rand = Math.random) {
  return { order: shuffleOrder(n, -1, rand), pos: 0, count: 1 };
}
// The next photo: on through this round's order, reshuffled at the end. count = photos shown so far.
export function advanceShow(s, n, rand = Math.random) {
  if (!n) return { order: [], pos: 0, count: s.count };
  if (s.order.length !== n) return { order: shuffleOrder(n, current(s), rand), pos: 0, count: s.count + 1 };   // photos added or removed
  if (s.pos + 1 < s.order.length) return { ...s, pos: s.pos + 1, count: s.count + 1 };
  return { order: shuffleOrder(n, current(s), rand), pos: 0, count: s.count + 1 };
}
export const current = (s) => (s && s.order.length ? s.order[s.pos] : -1);
// After every 10th photo the screensaver shows the Home view for a minute.
export const HOME_EVERY = 10, HOME_SECONDS = 60;
export const homeDue = (count, every = HOME_EVERY) => count > 0 && count % every === 0;

// Fill the screen when the photo is the same shape as the screen; otherwise show the whole photo
// over a soft, blurred copy of itself (so portrait photos on a landscape tablet keep their heads).
export function photoFit(photoW, photoH, screenW, screenH) {
  if (!photoW || !photoH || !screenW || !screenH) return "cover";
  const p = photoW / photoH, s = screenW / screenH;
  return (p > 1) === (s > 1) && Math.abs(Math.log(p / s)) < 0.45 ? "cover" : "contain";
}

// ---- night mode (1.31.0) ----
// Between "from" and "to" (which can run past midnight) the resting screen is a dim clock instead of photos,
// and in the morning the hub wakes by itself.
export const NIGHT_DEFAULTS = { nightMode: true, nightFrom: "21:00", nightTo: "06:00" };
const mins = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
  return m ? (Number(m[1]) % 24) * 60 + Number(m[2]) : null;
};
export function isNight(date, settings = {}) {
  const s = { ...NIGHT_DEFAULTS, ...settings };
  if (!s.nightMode) return false;
  const from = mins(s.nightFrom), to = mins(s.nightTo);
  if (from == null || to == null || from === to) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  return from < to ? now >= from && now < to : now >= from || now < to;
}
// How long the hub sits untouched before resting: the standby setting, but at night always (5 min if "Never").
export const restMinutes = (settings = {}, night = false) => (night ? settings.standbyMinutes || 5 : settings.standbyMinutes);
// The first thing on tomorrow (or later today, before the night ends), for the night clock.
export function nightNext(events, date, eventsForDate, toDateKey) {
  const next = new Date(date); next.setDate(next.getDate() + 1);
  const today = toDateKey(date), tomorrow = toDateKey(next), nowHm = date.toTimeString().slice(0, 5);
  const timed = (key) => eventsForDate(events, key).filter((e) => e.time && !e.span);
  const later = timed(today).filter((e) => e.time > nowHm);
  if (later.length && date.getHours() < 12) return { when: "today", ev: later[0] };
  const t = timed(tomorrow);
  return t.length ? { when: "tomorrow", ev: t[0] } : null;
}
// The clock creeps a little each minute so nothing sits on one spot of the screen all night.
export function nightDrift(date) {
  const m = date.getHours() * 60 + date.getMinutes();
  return { x: ((m * 7) % 21) - 10, y: ((m * 11) % 17) - 8 };   // percent of the screen, small
}
