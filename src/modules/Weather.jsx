// Home Hub — src/modules/Weather.jsx
// The Weather page: right now, Windy's live animated map (wind, rain, radar, temperature, clouds),
// the next 24 hours and 7 days. Numbers from Open-Meteo; the map is Windy's free embed.
import React, { useState } from "react";
import { C } from "../ui/theme.js";
import { chipStyle } from "../ui/atoms.jsx";
import { WINDY_LAYERS, windyEmbedUrl, windyLink } from "../core/weather.js";
import { HourStrip, Stat, WeatherAlerts, weatherCardStyle } from "./weather/WeatherBits.jsx";
import { LocationPicker } from "./weather/LocationPicker.jsx";

function Now({ weather, place, unit, onChange }) {
  const today = weather.days[0] || {};
  return (
    <section style={{ ...weatherCardStyle, display: "flex", flexDirection: "column", gap: 14 }} data-testid="weather-now">
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ fontSize: 60, lineHeight: 1 }} aria-hidden="true">{weather.icon}</span>
        <div>
          <div style={{ fontSize: 14, color: C.sub, fontWeight: 500, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span>📍 {place} · now</span>
            {onChange && <button onClick={onChange} data-testid="weather-change-place"
              style={{ border: "none", background: "none", color: C.blueDeep, fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: "inherit", padding: "6px 4px", minHeight: 32 }}>Change</button>}
          </div>
          <div style={{ fontSize: 44, fontWeight: 600, color: C.ink, lineHeight: 1.1 }}>{weather.temp}°</div>
          <div style={{ fontSize: 15, color: C.ink }}>{weather.label} · feels like {weather.feels}°</div>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Stat label="Today" value={`${today.hi}° / ${today.lo}°`} />
        <Stat label="Rain" value={`${today.rainPct ?? 0}%${today.rainMm ? ` · ${today.rainMm} mm` : ""}`} />
        <Stat label="Wind" value={`${weather.dir} ${weather.wind} km/h`} />
        <Stat label="Gusts" value={`${weather.gust ?? "—"} km/h`} />
        <Stat label="Humidity" value={`${weather.humidity ?? "—"}%`} />
        <Stat label="UV" value={today.uv ?? "—"} />
        {today.solar && <Stat label="Solar" value={today.solar} />}
        {today.sunrise && <Stat label="Sun" value={`${today.sunrise} – ${today.sunset}`} />}
      </div>
      <WeatherAlerts day={today} unit={unit} />
    </section>
  );
}

function WindyMap({ lat, lon, unit, portrait }) {
  const [layer, setLayer] = useState("wind");
  return (
    <section style={{ ...weatherCardStyle, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }} aria-label="Map layer">
        {WINDY_LAYERS.map((l) => (
          <button key={l.id} onClick={() => setLayer(l.id)} style={chipStyle(layer === l.id)} aria-pressed={layer === l.id}>{l.label}</button>
        ))}
        <a href={windyLink({ lat, lon })} target="_blank" rel="noopener noreferrer"
          style={{ marginLeft: "auto", color: C.blueDeep, fontWeight: 600, fontSize: 14, textDecoration: "none", padding: "8px 4px" }}>Open in Windy ↗</a>
      </div>
      <iframe key={layer} title="Windy weather map" data-testid="windy-map" src={windyEmbedUrl({ lat, lon, layer, unit })}
        style={{ width: "100%", height: portrait ? 360 : 500, border: 0, borderRadius: 20, background: C.soft }} loading="lazy" allowFullScreen />
    </section>
  );
}

function Days({ days, portrait }) {
  const lo = Math.min(...days.map((d) => d.lo ?? 0)), hi = Math.max(...days.map((d) => d.hi ?? 0));
  const span = Math.max(1, hi - lo);
  return (
    <section style={weatherCardStyle} data-testid="weather-days">
      <h2 style={{ margin: "0 0 10px", fontSize: 18, fontWeight: 600, color: C.ink }}>Next 7 days</h2>
      {days.map((d, i) => (
        <div key={d.key} data-testid="weather-day" style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: i ? `1px solid ${C.line}` : "none" }}>
          <div style={{ width: portrait ? 74 : 86, flexShrink: 0, fontWeight: 600, color: C.ink, fontSize: portrait ? 14 : 15 }}>{d.label}</div>
          <span style={{ fontSize: 26, width: 32, textAlign: "center" }} title={d.desc} aria-hidden="true">{d.icon}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14.5, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.desc}</div>
            <div style={{ fontSize: 12.5, color: C.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              💧{d.rainPct ?? 0}%{d.rainMm ? ` · ${d.rainMm} mm` : ""} · {d.dir} {d.wind} km/h{d.uv != null ? ` · UV ${d.uv}` : ""}{d.solar ? ` · Solar ${d.solar.toLowerCase()}` : ""}
            </div>
          </div>
          {portrait ? (
            <div style={{ flexShrink: 0, textAlign: "right", fontSize: 14 }}><b style={{ fontWeight: 600, color: C.ink }}>{d.hi}°</b> <span style={{ color: C.sub }}>{d.lo}°</span></div>
          ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 8, width: 170, flexShrink: 0 }}>
            <span style={{ width: 30, textAlign: "right", color: C.sub, fontSize: 14 }}>{d.lo}°</span>
            <span style={{ flex: 1, height: 8, borderRadius: 4, background: C.soft, position: "relative" }} aria-hidden="true">
              <span style={{ position: "absolute", top: 0, bottom: 0, borderRadius: 4, background: `linear-gradient(90deg, ${C.blue}, ${C.yellow})`,
                left: `${((d.lo - lo) / span) * 100}%`, width: `${Math.max(6, ((d.hi - d.lo) / span) * 100)}%` }} />
            </span>
            <span style={{ width: 30, fontWeight: 600, color: C.ink, fontSize: 14 }}>{d.hi}°</span>
          </div>
          )}
        </div>
      ))}
    </section>
  );
}

export function WeatherModule({ weather, settings, refreshWeather, portrait, goSettings, onPickLocation, notify }) {
  const [picking, setPicking] = useState(false);
  const picker = onPickLocation && (
    <section style={weatherCardStyle}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: C.ink, flex: 1 }}>Where's the weather for?</h2>
        {weather && weather.ok && <button onClick={() => setPicking(false)} style={chipStyle(false)}>Close</button>}
      </div>
      <LocationPicker settings={settings} onPick={onPickLocation} notify={notify} onDone={() => setPicking(false)} />
    </section>
  );
  const place = settings.weatherLabel || "Home";
  const unit = settings.tempUnit;
  const map = <WindyMap lat={settings.weatherLat} lon={settings.weatherLon} unit={unit} portrait={portrait} />;
  if (!weather || !weather.ok) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <section style={{ ...weatherCardStyle, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }} data-testid="weather-unavailable">
          <span style={{ flex: 1, minWidth: 200, color: C.ink, fontSize: 15 }}>The forecast isn't available right now — check your internet, or the location in Settings.</span>
          <button onClick={refreshWeather} style={chipStyle(true)}>Try again</button>
        </section>
        {picker}
        {map}
      </div>
    );
  }
  const hours = (
    <section style={weatherCardStyle}>
      <h2 style={{ margin: "0 0 10px", fontSize: 18, fontWeight: 600, color: C.ink }}>Next 24 hours</h2>
      <HourStrip hours={weather.hours} count={24} />
    </section>
  );
  const updated = weather.updated ? new Date(weather.updated).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {portrait ? <>{picking && picker}<Now weather={weather} place={place} unit={unit} onChange={onPickLocation ? () => setPicking((v) => !v) : null} />{map}{hours}</> : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 1fr)", gap: 14, alignItems: "start" }}>
          {map}
          <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>{picking && picker}<Now weather={weather} place={place} unit={unit} onChange={onPickLocation ? () => setPicking((v) => !v) : null} />{hours}</div>
        </div>
      )}
      <Days days={weather.days} portrait={portrait} />
      <div style={{ fontSize: 12.5, color: C.sub, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <span>Forecast: Open-Meteo · Map: Windy.com{updated ? ` · Updated ${updated}` : ""}</span>
        <button onClick={refreshWeather} style={{ ...chipStyle(false), minHeight: 34, padding: "4px 12px", fontSize: 12.5 }}>Refresh</button>
      </div>
    </div>
  );
}
