// Home Hub — src/core/weather.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
// Forecast numbers come from Open-Meteo (no key; it picks the best model for the spot).
// The animated map is Windy's free embed (no key).

// ---- weather ----
// Maps WMO weather codes (Open-Meteo) to a compact icon + label.
export function weatherLook(code) {
  const c = Number(code);
  if (c === 0) return { icon: "☀", label: "Clear" };
  if (c === 1 || c === 2) return { icon: "⛅", label: "Partly cloudy" };
  if (c === 3) return { icon: "☁", label: "Cloudy" };
  if (c >= 45 && c <= 48) return { icon: "🌫", label: "Fog" };
  if (c >= 51 && c <= 57) return { icon: "🌦", label: "Drizzle" };
  if (c >= 61 && c <= 67) return { icon: "🌧", label: "Rain" };
  if (c >= 71 && c <= 77) return { icon: "🌨", label: "Snow" };
  if (c >= 80 && c <= 82) return { icon: "🌧", label: "Showers" };
  if (c >= 85 && c <= 86) return { icon: "🌨", label: "Snow showers" };
  if (c >= 95 && c <= 99) return { icon: "⛈", label: "Storm" };
  return { icon: "◍", label: "—" };
}

// 16-point compass name for a wind direction in degrees ("where it blows FROM").
const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export function compass(deg) {
  const d = Number(deg);
  if (!Number.isFinite(d)) return "";
  return POINTS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
}

// One request gets everything the top bar, the home card and the Weather page need.
export function forecastUrl({ lat, lon, unit = "celsius" }) {
  const cur = "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m";
  const hourly = "temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,shortwave_radiation";
  const daily = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max,sunrise,sunset,shortwave_radiation_sum";
  return "https://api.open-meteo.com/v1/forecast"
    + `?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}`
    + `&current=${cur}&hourly=${hourly}&daily=${daily}`
    + `&temperature_unit=${unit === "fahrenheit" ? "fahrenheit" : "celsius"}&wind_speed_unit=kmh&timezone=auto&forecast_days=7`;
}

const round = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));
const at = (arr, i) => (Array.isArray(arr) ? arr[i] : undefined);

// "2026-12-05T13:00" → "1pm"
export function hourLabel(local) {
  const h = Number(String(local).slice(11, 13));
  if (!Number.isFinite(h)) return "";
  if (h === 0) return "12am";
  if (h === 12) return "12pm";
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

// "2026-12-05" with today "2026-12-05" → "Today"; next day "Tomorrow"; otherwise "Mon".
export function dayLabel(dateKey, todayKey) {
  const [y, m, d] = String(dateKey).split("-").map(Number);
  const [ty, tm, td] = String(todayKey).split("-").map(Number);
  const diff = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

// "04:45" → "4:45am"
export function clock12(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

// Daily sunshine energy (MJ/m²) → a plain solar outlook for an off-grid house.
export function solarOutlook(mj) {
  const v = Number(mj);
  if (mj == null || !Number.isFinite(v)) return null;
  if (v >= 20) return "Good";
  if (v >= 12) return "Fair";
  return "Poor";
}

// Open-Meteo response → { ok, place time, current, hours (next 24), days (7) }.
// Times stay as the location's own local strings, so there's no time-zone maths here.
export function parseForecast(json) {
  if (!json || !json.current || !json.hourly || !json.daily) return { ok: false };
  const cur = json.current;
  const look = weatherLook(cur.weather_code);
  const nowKey = String(cur.time || "").slice(0, 13); // "2026-12-05T11"
  const todayKey = String(cur.time || "").slice(0, 10);
  const H = json.hourly;
  const start = Math.max(0, (H.time || []).findIndex((t) => String(t).slice(0, 13) >= nowKey));
  const hours = [];
  for (let i = start; i < Math.min((H.time || []).length, start + 24); i++) {
    const hl = weatherLook(at(H.weather_code, i));
    hours.push({
      time: H.time[i], label: i === start ? "Now" : hourLabel(H.time[i]), icon: hl.icon, desc: hl.label,
      temp: round(at(H.temperature_2m, i)), rainPct: round(at(H.precipitation_probability, i)),
      rainMm: Number(at(H.precipitation, i)) || 0, wind: round(at(H.wind_speed_10m, i)),
      gust: round(at(H.wind_gusts_10m, i)), dir: compass(at(H.wind_direction_10m, i)),
      sun: round(at(H.shortwave_radiation, i)), // W/m² of sunshine that hour (for "good time to run big jobs")
    });
  }
  const D = json.daily;
  const days = (D.time || []).map((key, i) => {
    const dl = weatherLook(at(D.weather_code, i));
    return {
      key, label: dayLabel(key, todayKey), icon: dl.icon, desc: dl.label,
      hi: round(at(D.temperature_2m_max, i)), lo: round(at(D.temperature_2m_min, i)),
      rainPct: round(at(D.precipitation_probability_max, i)), rainMm: Math.round((Number(at(D.precipitation_sum, i)) || 0) * 10) / 10,
      wind: round(at(D.wind_speed_10m_max, i)), gust: round(at(D.wind_gusts_10m_max, i)), dir: compass(at(D.wind_direction_10m_dominant, i)),
      uv: round(at(D.uv_index_max, i)), sunrise: clock12(String(at(D.sunrise, i) || "").slice(11, 16)), sunset: clock12(String(at(D.sunset, i) || "").slice(11, 16)),
      solar: solarOutlook(at(D.shortwave_radiation_sum, i)),
    };
  });
  return {
    ok: true, time: cur.time, todayKey,
    temp: round(cur.temperature_2m), feels: round(cur.apparent_temperature), humidity: round(cur.relative_humidity_2m),
    icon: look.icon, label: look.label, wind: round(cur.wind_speed_10m), gust: round(cur.wind_gusts_10m), dir: compass(cur.wind_direction_10m),
    hours, days,
  };
}

// Plain-words heads-ups for today (shown on the home card and Weather page).
export function weatherAlerts(day, unit = "celsius") {
  if (!day) return [];
  const out = [];
  const hot = unit === "fahrenheit" ? 95 : 35;
  if (day.rainPct != null && day.rainPct >= 60) out.push({ kind: "rain", text: `Rain likely (${day.rainPct}%) — bring the washing in` });
  if (day.gust != null && day.gust >= 50) out.push({ kind: "wind", text: `Strong gusts to ${day.gust} km/h — tie down loose things` });
  if (day.hi != null && day.hi >= hot) out.push({ kind: "heat", text: `Hot day — up to ${day.hi}°` });
  if (day.uv != null && day.uv >= 8) out.push({ kind: "uv", text: `UV ${day.uv} — hats and sunscreen` });
  return out;
}

// ---- location picker (Open-Meteo place search, no key) ----
// A town, suburb or postcode → a short list of places to pick from.
export function placeSearchUrl(query) {
  return `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(String(query || "").trim())}&count=10&language=en&format=json`;
}

// Australian places first (it's an Australian family hub), then as Open-Meteo ranked them.
export function placeResults(json, max = 8) {
  const list = (json && Array.isArray(json.results) ? json.results : [])
    .filter((r) => Number.isFinite(Number(r.latitude)) && Number.isFinite(Number(r.longitude)) && r.name);
  const au = list.filter((r) => r.country_code === "AU"), rest = list.filter((r) => r.country_code !== "AU");
  return [...au, ...rest].slice(0, max).map((r) => ({
    id: r.id ?? `${r.latitude},${r.longitude}`,
    name: r.name,
    detail: [r.admin2, r.admin1, r.country].filter(Boolean).join(", "),
    lat: Number(r.latitude).toFixed(4),
    lon: Number(r.longitude).toFixed(4),
  }));
}

// The settings a picked place (or this device's own position) sets.
export function locationPatch({ name, lat, lon }) {
  const la = Number(lat), lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  return { weatherLabel: String(name || "Home").trim().slice(0, 40) || "Home", weatherLat: la.toFixed(4), weatherLon: lo.toFixed(4) };
}

// ---- Windy map (free embed, no key) ----
export const WINDY_LAYERS = [
  { id: "wind", label: "Wind" },
  { id: "rain", label: "Rain" },
  { id: "radar", label: "Radar" },
  { id: "temp", label: "Temperature" },
  { id: "clouds", label: "Clouds" },
];

export function windyEmbedUrl({ lat, lon, layer = "wind", unit = "celsius", zoom = 8 }) {
  const la = Number(lat), lo = Number(lon);
  const ov = WINDY_LAYERS.some((l) => l.id === layer) ? layer : "wind";
  const p = new URLSearchParams({
    lat: la.toFixed(3), lon: lo.toFixed(3), detailLat: la.toFixed(3), detailLon: lo.toFixed(3),
    zoom: String(zoom), level: "surface", overlay: ov, product: ov === "radar" ? "radar" : "ecmwf",
    menu: "", message: "true", marker: "true", calendar: "now", pressure: "", type: "map", location: "coordinates", detail: "",
    metricWind: "km/h", metricTemp: unit === "fahrenheit" ? "°F" : "°C", radarRange: "-1",
  });
  return `https://embed.windy.com/embed2.html?${p.toString()}`;
}

export function windyLink({ lat, lon, zoom = 9 }) {
  return `https://www.windy.com/?${Number(lat).toFixed(3)},${Number(lon).toFixed(3)},${zoom}`;
}
