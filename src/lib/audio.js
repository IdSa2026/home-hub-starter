// Home Hub — src/lib/audio.js
// Plumbing: storage, AI requests, sound, starter data.

// A looping alarm that rings until stopped. Returns a stop() function.
export function startAlarm() {
  let ctx;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  catch { return () => {}; }
  let stopped = false;
  const ring = (at) => {
    [0, 0.3].forEach((off) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = off ? 1046 : 880; o.type = "sine";
      g.gain.setValueAtTime(0.001, at + off);
      g.gain.exponentialRampToValueAtTime(0.3, at + off + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, at + off + 0.25);
      o.start(at + off); o.stop(at + off + 0.27);
    });
  };
  const loop = () => {
    if (stopped) return;
    ring(ctx.currentTime + 0.02);
    setTimeout(loop, 1200);
  };
  loop();
  return () => { stopped = true; try { ctx.close(); } catch {} };
}

export function beep() {
  const stop = startAlarm();
  setTimeout(stop, 900); // single short chime for non-timer events
}
