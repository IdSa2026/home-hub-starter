// Home Hub — src/core/timers.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.

// ---- saved timers ----
// A saved timer remembers its name and length: { id, label, seconds }. Before 1.10.2 only the name was
// saved (a plain string); those still work (seconds: null → tapping fills in the name).
// The id comes from the name, so the same timer saved on two devices merges into one when synced.
const presetId = (label) => "preset:" + label.toLowerCase();
export function normalizePresets(presets) {
  return (Array.isArray(presets) ? presets : [])
    .map((p) => (typeof p === "string" ? { label: p.trim(), seconds: null } : p && typeof p.label === "string" ? { label: p.label.trim(), seconds: Number.isFinite(p.seconds) && p.seconds > 0 ? p.seconds : null } : null))
    .filter((p) => p && p.label)
    .map((p) => ({ id: presetId(p.label), label: p.label, seconds: p.seconds }));
}
// Save (or update) a timer: deduped by name ignoring case, newest first, at most 12.
export function upsertPreset(presets, name, seconds = null) {
  const clean = (name || "").trim();
  const list = normalizePresets(presets);
  if (!clean) return list;
  const rest = list.filter((p) => p.label.toLowerCase() !== clean.toLowerCase());
  const secs = Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : null;
  return [{ id: presetId(clean), label: clean, seconds: secs }, ...rest].slice(0, 12);
}
export function removePreset(presets, id) {
  return normalizePresets(presets).filter((p) => p.id !== id);
}
// 300 → "5m", 90 → "1:30", 3600 → "60m"
export function presetLength(seconds) {
  if (!seconds) return "";
  return seconds % 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : `${seconds / 60}m`;
}
