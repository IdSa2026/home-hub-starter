// Home Hub — src/modules/NightClock.jsx
// Night mode (1.31.0): a dim, warm clock on black instead of the photo screensaver, so the hub doesn't
// light up the room. Shows what's first tomorrow. Tap anywhere to wake; it comes back after the standby time,
// and the hub wakes by itself when the night ends.
import { useEffect } from "react";
import { nightDrift } from "../core/screensaver.js";

const AMBER = "#C98A4B";

export function NightClock({ now, weather, next, onDismiss }) {
  // Full screen where the browser allows it (harmless if not).
  useEffect(() => {
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
    el.dataset.night = "1";
    return () => { delete el.dataset.night; };
  }, []);
  const d = nightDrift(now);
  const time = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const nextLine = next && next.ev
    ? `${next.when === "today" ? "Today" : "Tomorrow"} ${next.ev.time} · ${next.ev.title}`
    : "Nothing booked for tomorrow";
  return (
    <div onClick={onDismiss} data-testid="night-clock" role="button" aria-label="Night clock — tap to wake"
      style={{ position: "fixed", inset: 0, zIndex: 200, background: "#000", cursor: "pointer", overflow: "hidden",
        display: "flex", alignItems: "center", justifyContent: "center", color: AMBER }}>
      <div style={{ textAlign: "center", opacity: 0.55, transform: `translate(${d.x}vw, ${d.y}vh)`, transition: "transform 4s ease", padding: 20 }}>
        <div data-testid="night-time" style={{ fontSize: "clamp(64px, 16vw, 180px)", fontWeight: 300, fontVariantNumeric: "tabular-nums", lineHeight: 1, letterSpacing: "-0.02em" }}>{time}</div>
        <div style={{ fontSize: "clamp(16px, 2.6vw, 26px)", marginTop: 10 }}>
          {now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
          {weather && weather.ok ? ` · ${weather.temp}°` : ""}
        </div>
        <div data-testid="night-next" style={{ fontSize: "clamp(14px, 2.1vw, 21px)", marginTop: 18, opacity: 0.8 }}>{nextLine}</div>
      </div>
      <div style={{ position: "absolute", bottom: 14, left: 0, right: 0, textAlign: "center", fontSize: 12, opacity: 0.3 }}>Tap to wake</div>
    </div>
  );
}
