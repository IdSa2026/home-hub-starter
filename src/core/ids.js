// Home Hub — src/core/ids.js
// IDs for new things (to-dos, events, recipes, shopping items…). They must never clash, even when two
// devices add something in the same millisecond — the sync merge matches items by ID, so a clash
// would make two different items look like one item edited twice (found by the two-device test, 1.9.0).
let seq = 0;
function randomPart() {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === "function") {
    const a = c.getRandomValues(new Uint32Array(2));
    return a[0].toString(36) + a[1].toString(36).slice(0, 3);
  }
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 5);
}
export function newId(prefix = "") {
  return prefix + Date.now().toString(36) + "-" + randomPart() + (seq++).toString(36);
}
