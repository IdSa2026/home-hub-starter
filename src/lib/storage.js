// Home Hub — src/lib/storage.js
// Plumbing: where the household's data is kept.
//
// Today: this browser's local storage, under the "homehub:" prefix.
// v2.0 swaps this file for the shared online store — the rest of the app
// only calls loadState / saveState / readSetting / writeSetting, so nothing else changes.

export const PREFIX = "homehub:";
export const LEGACY_PREFIX = "hearth:"; // app was called Hearth before v1.3.1
export const STORE_KEY = "homehub-state-v1";
export const LEGACY_STORE_KEY = "hearth-state-v1"; // pre-1.3.1 name; read once so existing data carries over

function ls() {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}

// One-time carry-over from Hearth: copy hearth:* keys to homehub:* unless already present.
// Covers the saved household data and a saved AI key.
export function migrateLegacyKeys(store = ls()) {
  if (!store) return 0;
  let copied = 0;
  try {
    const keys = [];
    for (let i = 0; i < store.length; i++) keys.push(store.key(i));
    for (const k of keys) {
      if (k && k.startsWith(LEGACY_PREFIX)) {
        const nk = PREFIX + k.slice(LEGACY_PREFIX.length);
        if (store.getItem(nk) === null) { store.setItem(nk, store.getItem(k)); copied++; }
      }
    }
  } catch { /* storage blocked — start fresh */ }
  return copied;
}

export async function loadState() {
  const store = ls();
  if (!store) return null;
  migrateLegacyKeys(store);
  for (const key of [STORE_KEY, LEGACY_STORE_KEY]) {
    try {
      const raw = store.getItem(PREFIX + key);
      if (raw) return JSON.parse(raw);
    } catch { /* unreadable — try the next one */ }
  }
  return null;
}

export async function saveState(state) {
  const store = ls();
  if (!store) return;
  try { store.setItem(PREFIX + STORE_KEY, JSON.stringify(state)); }
  catch (e) { console.error("save failed", e); }
}

// Small device-level settings that live outside the household state (e.g. the AI key).
export function readSetting(name) {
  try { return ls()?.getItem(PREFIX + name) || ""; } catch { return ""; }
}
export function writeSetting(name, value) {
  try {
    if (value) ls()?.setItem(PREFIX + name, value);
    else ls()?.removeItem(PREFIX + name);
  } catch { /* ignore */ }
}
