// Home Hub — src/core/pin.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
//
// The parent PIN keeps kids out of settings, task editing, reward approvals and
// the business dashboard. It's a household lock, not bank-grade security: the PIN
// is stored as a salted hash so it isn't readable as plain digits in storage.

export const PIN_LENGTH = 4;
export const PARENT_UNLOCK_MINUTES = 5;

// FNV-1a 32-bit, applied twice with different salts → 16 hex chars.
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
export function hashPin(pin) {
  const p = String(pin);
  return fnv1a("homehub:pin:" + p) + fnv1a(p + ":homehub:parent");
}
export function isValidPin(pin) {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(String(pin));
}
export function checkPin(pin, storedHash) {
  return !!storedHash && isValidPin(pin) && hashPin(pin) === storedHash;
}
export function isUnlocked(parentUntilMs, nowMs) {
  return !!parentUntilMs && nowMs < parentUntilMs;
}
export function unlockUntil(nowMs) {
  return nowMs + PARENT_UNLOCK_MINUTES * 60 * 1000;
}
