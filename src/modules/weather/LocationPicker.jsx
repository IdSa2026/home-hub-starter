// Home Hub — src/modules/weather/LocationPicker.jsx
// Pick where the weather is for: search a town, suburb or postcode, or use this device's position.
// Used in Settings → Weather & location and on the Weather page ("Change").
import React, { useState } from "react";
import { C } from "../../ui/theme.js";
import { chipStyle } from "../../ui/atoms.jsx";
import { locationPatch, placeResults, placeSearchUrl } from "../../core/weather.js";

const inputS = { fontFamily: "inherit", fontSize: 15, padding: "10px 14px", borderRadius: 14, border: `1px solid ${C.line}`, background: C.soft, color: C.ink, minHeight: 44, boxSizing: "border-box" };

export function LocationPicker({ settings, onPick, notify, onDone }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);
  const [msg, setMsg] = useState("");

  const pick = (place) => {
    const patch = locationPatch(place);
    if (!patch) { setMsg("That place didn't have a usable position — try another."); return; }
    onPick(patch);
    setResults(null); setQ(""); setMsg("");
    if (notify) notify(`Weather is now for ${patch.weatherLabel}`, C.sky);
    if (onDone) onDone();
  };

  const search = async (e) => {
    if (e) e.preventDefault();
    if (q.trim().length < 2) { setMsg("Type at least two letters of a town, suburb or postcode."); return; }
    setBusy(true); setMsg("");
    try {
      const r = await fetch(placeSearchUrl(q));
      const list = placeResults(await r.json());
      setResults(list);
      if (!list.length) setMsg(`No places found for "${q.trim()}". Check the spelling, or try a nearby town or the postcode.`);
    } catch {
      setResults(null); setMsg("Couldn't search just now — check the internet and try again.");
    }
    setBusy(false);
  };

  const here = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { setMsg("This device can't share its location — search instead."); return; }
    setBusy(true); setMsg("");
    navigator.geolocation.getCurrentPosition(
      (pos) => { setBusy(false); pick({ name: "Home", lat: pos.coords.latitude, lon: pos.coords.longitude }); },
      () => { setBusy(false); setMsg("Couldn't get this device's location. Allow location for Home Hub when asked, or search instead."); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }} data-testid="location-picker">
      <div style={{ fontSize: 14, color: C.ink }}>
        Weather is for <b style={{ fontWeight: 600 }}>{settings.weatherLabel || "—"}</b>
        <span style={{ color: C.sub }}> · {Number(settings.weatherLat).toFixed(3)}, {Number(settings.weatherLon).toFixed(3)}</span>
      </div>
      <form onSubmit={search} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Town, suburb or postcode" aria-label="Search for a place"
          style={{ ...inputS, flex: 1, minWidth: 180 }} />
        <button type="submit" disabled={busy} style={chipStyle(true)}>{busy ? "Searching…" : "Search"}</button>
        <button type="button" onClick={here} disabled={busy} style={chipStyle(false)}>📍 Use this device's location</button>
      </form>
      {msg && <div style={{ fontSize: 13.5, color: C.blushDeep }} role="status">{msg}</div>}
      {results && results.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }} data-testid="place-results">
          {results.map((p) => (
            <button key={p.id} onClick={() => pick(p)} data-testid="place-result"
              style={{ textAlign: "left", border: "none", background: C.soft, borderRadius: 14, padding: "10px 14px", cursor: "pointer", fontFamily: "inherit", minHeight: 44 }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: C.ink }}>{p.name}</div>
              <div style={{ fontSize: 12.5, color: C.sub }}>{p.detail}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
