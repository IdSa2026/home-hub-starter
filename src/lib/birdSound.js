// Home Hub — src/lib/birdSound.js (1.37.0)
// Plays a bird call for the hourly chime: a few seconds, faded in and out, evened out so every bird is about
// as loud as the others, at the chime's volume. Recordings come from Home Hub online (/api/birds/<id>) and are
// kept on the device after the first time.
import { CLIP_SECONDS, clipUrl } from "../core/birdChime.js";

let ctx = null;
const decoded = new Map(); // id → AudioBuffer, for this session

function audio() {
  if (!ctx) {
    const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
  }
  return ctx;
}

async function load(ac, bird) {
  if (decoded.has(bird.id)) return decoded.get(bird.id);
  const res = await fetch(clipUrl(bird), { credentials: "same-origin" });
  if (!res.ok) throw new Error("clip " + res.status);
  const data = await res.arrayBuffer();
  const buf = await new Promise((ok, no) => { const p = ac.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); });
  decoded.set(bird.id, buf);
  return buf;
}

// Resolves true when the call played, false when it couldn't (no sound support, offline before the first
// download, or the browser blocked sound until the screen is touched).
export async function playBird(bird, volume = 0.7) {
  const ac = audio();
  if (!ac || !bird) return false;
  try {
    if (ac.state === "suspended") await ac.resume();
    const buf = await load(ac, bird);
    const len = Math.min(buf.duration, CLIP_SECONDS);
    const level = Math.max(0, Math.min(1, volume)) * (bird.gain || 1);
    const src = ac.createBufferSource(); src.buffer = buf;
    const g = ac.createGain();
    const limit = ac.createDynamicsCompressor(); // keeps the loud moments of boosted recordings from crackling
    limit.threshold.value = -6; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.2;
    src.connect(g); g.connect(limit); limit.connect(ac.destination);
    const t = ac.currentTime + 0.05, fadeIn = Math.min(0.3, len / 4), fadeOut = Math.min(1.2, len / 3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + fadeIn);
    g.gain.setValueAtTime(level, t + len - fadeOut);
    g.gain.linearRampToValueAtTime(0.0001, t + len);
    src.start(t, 0, len);
    return ac.state === "running";
  } catch {
    return false;
  }
}
