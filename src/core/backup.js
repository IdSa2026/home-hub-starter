// Home Hub — src/core/backup.js
// A backup file holds the whole household (photos included) as one JSON file.
// Used to keep a safe copy, and to move a tablet's data into Home Hub online
// (a web address can't read what a folder copy saved, so the file carries it across).
import { SHARED_COLLECTIONS } from "./sync.js";

export const BACKUP_KIND = "home-hub-backup";

export function makeBackup(state, appVersion, now = new Date()) {
  const household = {};
  for (const c of SHARED_COLLECTIONS) if (state[c] !== undefined) household[c] = state[c];
  if (household.settings) { household.settings = { ...household.settings }; delete household.settings.orientation; }
  return { kind: BACKUP_KIND, appVersion, savedAt: now.toISOString(), household };
}

export function backupFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `home-hub-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

// Returns { household, savedAt, counts } or throws a plain-words error.
export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("That file isn't a Home Hub backup (it couldn't be read)"); }
  if (!data || typeof data !== "object") throw new Error("That file isn't a Home Hub backup");
  // Also accept the raw saved state from older versions.
  const household = data.kind === BACKUP_KIND ? data.household : (data.events || data.recipes || data.members ? data : null);
  if (!household || typeof household !== "object") throw new Error("That file isn't a Home Hub backup");
  const out = {};
  for (const c of SHARED_COLLECTIONS) if (household[c] !== undefined) out[c] = household[c];
  if (!Object.keys(out).length) throw new Error("That backup is empty");
  for (const c of ["events", "recipes", "members", "chores", "todos", "photos", "rewards", "redemptions", "timerPresets"]) {
    if (out[c] !== undefined && !Array.isArray(out[c])) throw new Error(`That backup looks damaged (${c})`);
  }
  const len = (a) => (Array.isArray(a) ? a.length : 0);
  return {
    household: out,
    savedAt: data.savedAt || null,
    counts: { events: len(out.events), recipes: len(out.recipes), members: len(out.members), photos: len(out.photos), todos: len(out.todos) },
  };
}
