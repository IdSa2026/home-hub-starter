// Home Hub — src/core/sync.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
//
// How several devices share one household without overwriting each other.
// The household is split into COLLECTIONS (events, recipes, shopping, …). Each device remembers the
// last version it synced of each (the "base"). When a device's save collides with someone else's
// newer save, the two are combined with merge3(base, mine, theirs):
//   • records with an id (events, recipes, list items…) merge record by record
//   • maps (task ticks, meal-plan cells, settings) merge key by key
//   • lists of plain values (staples, timer names) merge as sets
//   • star counters add both devices' changes; best streak keeps the higher
//   • a true clash on the same field: the device saving now wins
//   • deleted on one device but edited on the other: the edit is kept (never lose data silently)

export const SHARED_COLLECTIONS = [
  "members", "events", "chores", "completions", "bank", "rewards", "redemptions", "familyGoal",
  "recipes", "mealPlan", "shopping", "todos", "timerPresets", "photos", "settings", "tastes", "pantry", "chat", "mealNotes", "kids",
];
// Settings that belong to one screen, not the whole family.
export const DEVICE_SETTINGS = ["orientation", "birdChime"]; // birdChime: the hourly chime is set per device (1.37.0)

export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isPrimArray = (v) => Array.isArray(v) && v.every((x) => x === null || typeof x !== "object");
const COUNTER = /^bank\.[^.]+\.(earned|tasksDone)$/;
const MAXED = /^bank\.[^.]+\.bestStreak$/;

export function merge3(base, mine, theirs, path = "") {
  if (deepEqual(mine, theirs)) return mine;
  if (deepEqual(mine, base)) return theirs;
  if (deepEqual(theirs, base)) return mine;
  // both changed
  if (typeof mine === "number" && typeof theirs === "number") {
    if (COUNTER.test(path)) return Math.max(0, theirs + (mine - (typeof base === "number" ? base : 0)));
    if (MAXED.test(path)) return Math.max(mine, theirs);
  }
  if (isObj(mine) && isObj(theirs)) return mergeObjects(isObj(base) ? base : {}, mine, theirs, path);
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [];
    const any = [...b, ...mine, ...theirs];
    if (any.length && any.every((x) => isObj(x) && x.id !== undefined)) return mergeById(b, mine, theirs, path);
    if (isPrimArray(mine) && isPrimArray(theirs) && isPrimArray(b)) return mergeSets(b, mine, theirs);
  }
  return mine; // genuine clash on a single value: the device saving now wins
}

function mergeObjects(base, mine, theirs, path) {
  const out = {};
  const keys = new Set([...Object.keys(theirs), ...Object.keys(mine), ...Object.keys(base)]);
  for (const k of keys) {
    const inB = k in base, inM = k in mine, inT = k in theirs;
    const p = path ? `${path}.${k}` : k;
    if (inM && inT) out[k] = merge3(base[k], mine[k], theirs[k], p);
    else if (inM && !inT) { if (!inB || !deepEqual(mine[k], base[k])) out[k] = mine[k]; }   // added by me, or I edited what they deleted
    else if (!inM && inT) { if (!inB || !deepEqual(theirs[k], base[k])) out[k] = theirs[k]; } // added by them, or they edited what I deleted
  }
  // keep their key order, then mine
  const ordered = {};
  for (const k of [...Object.keys(theirs), ...Object.keys(mine)]) if (k in out && !(k in ordered)) ordered[k] = out[k];
  return ordered;
}

function mergeById(base, mine, theirs, path) {
  const index = (arr) => new Map(arr.map((x) => [String(x.id), x]));
  const B = index(base), M = index(mine), T = index(theirs);
  const result = new Map();
  for (const [id, t] of T) {
    if (M.has(id)) result.set(id, merge3(B.get(id), M.get(id), t, `${path}[${id}]`));
    else if (!B.has(id) || !deepEqual(t, B.get(id))) result.set(id, t); // new from them, or they edited what I deleted
  }
  for (const [id, m] of M) {
    if (T.has(id)) continue;
    if (!B.has(id) || !deepEqual(m, B.get(id))) result.set(id, m);     // new from me, or I edited what they deleted
  }
  // order: their order, with my new records slotted in after the record they followed on my device
  const order = theirs.map((x) => String(x.id)).filter((id) => result.has(id));
  mine.forEach((x, i) => {
    const id = String(x.id);
    if (!result.has(id) || order.includes(id)) return;
    const prev = i > 0 ? String(mine[i - 1].id) : null;
    const at = prev ? order.indexOf(prev) : -1;
    if (prev && at >= 0) order.splice(at + 1, 0, id); else if (!prev) order.unshift(id); else order.push(id);
  });
  return order.map((id) => result.get(id));
}

function mergeSets(base, mine, theirs) {
  const out = theirs.filter((x) => !(base.includes(x) && !mine.includes(x)));
  for (const x of mine) if (!out.includes(x) && !(base.includes(x) && !theirs.includes(x))) out.push(x);
  return out;
}

// Which shared collections differ between the app's state and what was last synced.
export function changedCollections(state, base) {
  return SHARED_COLLECTIONS.filter((c) => !deepEqual(sharedValue(state, c), base[c] === undefined ? null : base[c]));
}

// The value of a collection as stored online (device-only settings stripped).
export function sharedValue(state, collection) {
  const v = state[collection];
  if (collection !== "settings" || !isObj(v)) return v === undefined ? null : v;
  const out = { ...v };
  for (const k of DEVICE_SETTINGS) delete out[k];
  return out;
}

// Put an online value back into the app's state, keeping this device's own settings.
export function withSharedValue(state, collection, value) {
  if (collection !== "settings") return { ...state, [collection]: value };
  const device = {};
  for (const k of DEVICE_SETTINGS) if (state.settings && k in state.settings) device[k] = state.settings[k];
  return { ...state, settings: { ...(value || {}), ...device } };
}

// An update arrives from another device. It was worked out against `from` (what this device had then),
// but the screen may have changed since. Apply it on top of whatever is there now, keeping both.
// `prev` is the app's full value for the collection (settings may include this device's own fields).
export function rebaseValue(collection, prev, from, to) {
  const holder = { [collection]: prev === undefined ? null : prev };
  const now = sharedValue(holder, collection);
  const shared = deepEqual(now, from) ? to : merge3(from, now, to, collection);
  return withSharedValue(holder, collection, shared)[collection];
}
