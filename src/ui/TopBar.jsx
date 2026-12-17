// Home Hub — src/ui/TopBar.jsx
// The top of every page: the time, a greeting and the date, then the live pills (generator, sync,
// running timer, parent mode), the weather and the family's cartoons.
import { formatClock, greeting } from "../core/dates.js";
import { C, SHADOW } from "./theme.js";
import { MemberAvatar } from "./atoms.jsx";

const pill = (bg, fg) => ({
  border: "none", cursor: "pointer", fontFamily: "inherit", background: bg, color: fg, borderRadius: 999,
  padding: "10px 16px", fontWeight: 600, fontSize: 13.5, whiteSpace: "nowrap", boxShadow: SHADOW, minHeight: 40,
});

export function TopBar({ now, portrait, phone, weather, weatherLabel, genBanner, syncPill, runningTimer, alarming, parent, canScreensaver, members, onGo, onScreensaver }) {
  const time = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const date = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  if (phone) { // one tidy line under the notch: time and date, then the live pills and the weather (1.20.0)
    const short = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    const small = { ...pill(C.card, C.ink), padding: "6px 12px", minHeight: 34, fontSize: 12.5 };
    return (
      <header data-testid="phone-top" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "calc(8px + env(safe-area-inset-top)) 14px 2px", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, flex: 1, minWidth: 0 }}>
          <span style={{ fontSize: 22, fontWeight: 600, color: C.ink, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }} data-testid="clock">{time}</span>
          <span style={{ fontSize: 13, color: C.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{short}</span>
        </div>
        {syncPill}
        {weather.ok && (
          <button onClick={() => onGo("weather")} data-testid="top-weather" aria-label={`Weather: ${weather.temp}° ${weather.label}. Open the forecast`} style={{ ...small, display: "flex", alignItems: "center", gap: 5 }}>
            <span style={{ fontSize: 17 }} aria-hidden="true">{weather.icon}</span><b style={{ fontWeight: 600, fontSize: 15 }}>{weather.temp}°</b>
          </button>
        )}
        {(genBanner || runningTimer || parent.unlocked) && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", width: "100%" }}>
            {genBanner && <button onClick={() => onGo("solar")} data-testid="top-generator-banner" style={{ ...small, background: genBanner.level === "start" ? C.blush : C.mint, color: genBanner.level === "start" ? C.blushDeep : C.mintDeep }}>{genBanner.text}</button>}
            {runningTimer && <button onClick={() => onGo("timers")} style={{ ...small, background: alarming ? C.blush : C.butter, color: alarming ? C.blushDeep : C.butterDeep }}>◷ {runningTimer.label} · {formatClock(runningTimer.remaining)}</button>}
            {parent.unlocked && <button onClick={parent.lock} title="Lock parent mode" style={{ ...small, background: C.ink, color: "#FFFFFF" }}>Parent · Lock</button>}
          </div>
        )}
      </header>
    );
  }
  return (
    <header style={{
      display: "flex", alignItems: "center", gap: portrait ? 10 : 16, flexWrap: portrait ? "wrap" : "nowrap",
      padding: portrait ? "calc(12px + env(safe-area-inset-top)) 16px 4px" : "calc(18px + env(safe-area-inset-top)) 26px 4px", flexShrink: 0,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: portrait ? 26 : 32, fontWeight: 600, color: C.ink, fontVariantNumeric: "tabular-nums", lineHeight: 1 }} data-testid="clock">{time}</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: portrait ? 14 : 16, fontWeight: 600, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{greeting(now.getHours())}, everyone!</div>
          <div style={{ fontSize: 13.5, color: C.sub, whiteSpace: "nowrap" }}>{date}</div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
        {genBanner && (
          <button onClick={() => onGo("solar")} data-testid="top-generator-banner"
            style={pill(genBanner.level === "start" ? C.blush : C.mint, genBanner.level === "start" ? C.blushDeep : C.mintDeep)}>
            {genBanner.text}
          </button>
        )}
        {syncPill}
        {runningTimer && (
          <button onClick={() => onGo("timers")} style={pill(alarming ? C.blush : C.butter, alarming ? C.blushDeep : C.butterDeep)}>
            ◷ {runningTimer.label} · {formatClock(runningTimer.remaining)}
          </button>
        )}
        {parent.unlocked && (
          <button onClick={parent.lock} title="Lock parent mode" style={pill(C.ink, "#FFFFFF")}>Parent · Lock</button>
        )}
        {canScreensaver && !portrait && (
          <button onClick={onScreensaver} title="Start screensaver" style={pill(C.card, C.ink)}>Screensaver</button>
        )}
        {weather.ok && (
          <button onClick={() => onGo("weather")} data-testid="top-weather" aria-label={`Weather: ${weather.temp}° ${weather.label}. Open the forecast`}
            style={{ display: "flex", alignItems: "center", gap: 8, background: C.card, borderRadius: 20, boxShadow: SHADOW, padding: "6px 14px 6px 10px", border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
            <span style={{ fontSize: 22 }} aria-hidden="true">{weather.icon}</span>
            <div style={{ lineHeight: 1.15 }}>
              <div style={{ fontWeight: 600, fontSize: 17, color: C.ink }}>{weather.temp}°</div>
              {!portrait && <div style={{ fontSize: 12, color: C.sub }}>{weatherLabel}</div>}
            </div>
          </button>
        )}
        {!portrait && members.length > 0 && (
          <div style={{ display: "flex" }} aria-label="Family">
            {members.slice(0, 5).map((m, i) => (
              <span key={m.id} style={{ marginLeft: i ? -12 : 0, borderRadius: "50%", border: `3px solid ${C.bg}`, display: "block" }}>
                <MemberAvatar member={m} size={42} />
              </span>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
