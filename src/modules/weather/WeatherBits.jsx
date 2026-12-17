// Home Hub — src/modules/weather/WeatherBits.jsx
// Small weather pieces shared by the home-screen card and the Weather page.
import React from "react";
import { C, SHADOW } from "../../ui/theme.js";
import { weatherAlerts } from "../../core/weather.js";

const ALERT_TINT = { rain: C.sky, wind: C.lilac, heat: C.peach, uv: C.butter };

export function WeatherAlerts({ day, unit }) {
  const list = weatherAlerts(day, unit);
  if (!list.length) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }} data-testid="weather-alerts">
      {list.map((a) => (
        <span key={a.kind} style={{ background: ALERT_TINT[a.kind] || C.soft, color: C.ink, borderRadius: 999, padding: "6px 14px", fontSize: 13.5, fontWeight: 500 }}>
          {a.text}
        </span>
      ))}
    </div>
  );
}

// A scrollable strip of hours: time, icon, temperature, chance of rain.
export function HourStrip({ hours, count = 24, testid = "weather-hours" }) {
  return (
    <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }} data-testid={testid}>
      {hours.slice(0, count).map((h) => (
        <div key={h.time} data-testid="weather-hour" title={h.desc}
          style={{ minWidth: 64, flexShrink: 0, textAlign: "center", background: h.label === "Now" ? C.sky : C.soft, borderRadius: 18, padding: "10px 6px" }}>
          <div style={{ fontSize: 12.5, color: C.sub, fontWeight: 500 }}>{h.label}</div>
          <div style={{ fontSize: 24, lineHeight: 1.4 }} aria-hidden="true">{h.icon}</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: C.ink }}>{h.temp}°</div>
          <div style={{ fontSize: 12, color: h.rainPct >= 50 ? C.blueDeep : C.sub, fontWeight: h.rainPct >= 50 ? 600 : 400 }}>
            {h.rainPct == null ? "" : `💧${h.rainPct}%`}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Stat({ label, value }) {
  return (
    <div style={{ background: C.soft, borderRadius: 16, padding: "8px 14px", minWidth: 92 }}>
      <div style={{ fontSize: 12, color: C.sub }}>{label}</div>
      <div style={{ fontSize: 15.5, fontWeight: 600, color: C.ink }}>{value}</div>
    </div>
  );
}

export const weatherCardStyle = { background: C.card, borderRadius: 28, padding: 20, boxShadow: SHADOW };
