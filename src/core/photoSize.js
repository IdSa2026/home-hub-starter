// Home Hub — src/core/photoSize.js
// Size a photo down to fit within maxSide × maxSide, keeping its shape. Never enlarges.
export function fitWithin(width, height, maxSide) {
  const w = Math.max(1, Math.round(width || 0)), h = Math.max(1, Math.round(height || 0));
  const scale = Math.min(1, maxSide / Math.max(w, h));
  if (scale === 1) return { width: w, height: h, scaled: false };
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scaled: true };
}
