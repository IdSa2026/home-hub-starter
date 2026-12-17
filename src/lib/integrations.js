// Home Hub — src/lib/integrations.js
// Where the Solar and Smart home pages get their data.
//   Online: Home Hub's backend (worker/integrations.js) — VRM and Philips Hue, with keys kept on the server.
//   Folder copy, or before set-up: clearly-labelled SAMPLE data that behaves like the real thing
//   (the sun rises and sets, the battery fills and drains; light taps work on screen).
import { applyLocally, buildHome } from "../core/hue.js";
import { SOLAR_DEFAULTS } from "../core/solar.js";

async function api(path, init = {}) {
  const res = await fetch(path, { cache: "no-store", ...init, headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers || {}) } });
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) { const e = new Error((data && data.message) || `Request failed (${res.status})`); e.status = res.status; e.code = data && data.error; throw e; }
  return data;
}

/* ---------------- solar ---------------- */
// A sunny Brisbane-ish day for a 32 kWh battery and ~7 kW of panels.
export function sampleSolar(now = new Date(), settings = SOLAR_DEFAULTS) {
  const h = now.getHours() + now.getMinutes() / 60;
  const sun = Math.max(0, Math.sin(((h - 5.5) / 13.5) * Math.PI));          // 5:30 → 19:00
  const solarW = Math.round(6200 * Math.pow(sun, 1.3));
  const evening = h >= 17 && h < 21.5 ? 900 : 0, morning = h >= 6.5 && h < 8 ? 600 : 0;
  const loadW = Math.round((h >= 7 && h < 22 ? 300 : 160) + evening + morning + (h >= 11 && h < 12 ? 2400 : 0)); // dishwasher at 11
  // battery: lowest ~6am, full by mid-afternoon
  // continuous over the day: 72% at midnight → 45% at 6am → full at 3pm → 72% again by midnight
  const soc = Math.round(Math.min(100, h < 6 ? 72 - h * 4.5 : h < 15 ? 45 + (h - 6) * (55 / 9) : 100 - (h - 15) * (28 / 9)) * 10) / 10;
  const batteryW = soc >= 99.5 && solarW > loadW ? 0 : solarW - loadW;
  return {
    sample: true, configured: true, ok: true, alert: soc <= settings.startGenAt ? "low" : "ok",
    site: { id: "sample", name: "Sample system" },
    state: {
      soc, batteryW, solarW: soc >= 99.5 ? Math.min(solarW, loadW + 200) : solarW, loadW, genW: 0, genOn: false,
      yieldTodayKWh: Math.round(Math.max(0, 38 * (1 - Math.cos(Math.min(1, Math.max(0, (h - 5.5) / 13.5)) * Math.PI)) / 2) * 10) / 10,
      chargeState: solarW > 50 ? (soc >= 99.5 ? "Float" : "Bulk") : "Off", inverterState: "Inverting",
      timeToGoH: null, updatedAt: now.getTime() - 40_000, stale: false,
      found: { soc: true, solar: true, house: true, generator: true, battery: true, yield: true },
    },
  };
}
export function sampleSolarHistory(now = Date.now()) {
  const soc24h = [];
  for (let t = now - 86400_000; t <= now; t += 15 * 60_000) soc24h.push([t, sampleSolar(new Date(t)).state.soc]);
  const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const cloudy = [0, 0.15, 0.6, 0.1, 0, 0.35, 0.05][i];
    return { day: day0.getTime() - (6 - i) * 86400_000, solarKWh: Math.round(38 * (1 - cloudy) * 10) / 10, usedKWh: [11.2, 12.8, 10.4, 13.1, 11.9, 12.2, 9.6][i], genKWh: i === 2 ? 6 : 0 };
  });
  return { sample: true, configured: true, ok: true, soc24h, days };
}

export const solarApi = {
  live: () => api("/api/solar"),
  history: () => api("/api/solar/history"),
  test: () => api("/api/solar/test", { method: "POST" }),
  status: () => api("/api/integrations"),
};

/* ---------------- Philips Hue ---------------- */
const sid = (n) => `5a3e0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function sampleResources() {
  const rooms = [
    ["Kitchen", "kitchen", [["Pendants", true, 85, { x: 0.46, y: 0.41 }], ["Bench strip", true, 60, null]], ["Bright", "Cooking", "Dimmed"]],
    ["Lounge", "living_room", [["Floor lamp", false, 40, { x: 0.5, y: 0.41 }], ["TV strip", false, 70, { x: 0.17, y: 0.1 }], ["Ceiling", false, 100, null]], ["Relax", "Movie", "Read"]],
    ["Main bedroom", "bedroom", [["Bedside left", false, 30, { x: 0.52, y: 0.41 }], ["Bedside right", false, 30, { x: 0.52, y: 0.41 }]], ["Nightlight", "Wake up"]],
    ["Kids' room", "kids_bedroom", [["Ceiling", false, 100, null], ["Star lamp", true, 20, { x: 0.3, y: 0.15 }]], ["Bedtime", "Play"]],
    ["Outside", "terrace", [["Deck", false, 100, null], ["Path lights", false, 100, null]], ["Evening"]],
  ];
  const data = [];
  let n = 1;
  const homeGroup = sid(999);
  rooms.forEach(([name, arch, lights, scenes]) => {
    const roomId = sid(n++), groupId = sid(n++), children = [];
    lights.forEach(([lname, on, bri, xy]) => {
      const dev = sid(n++), light = sid(n++);
      children.push({ rid: dev, rtype: "device" });
      data.push({ id: dev, type: "device", metadata: { name: lname }, services: [{ rid: light, rtype: "light" }] });
      data.push({ id: light, type: "light", owner: { rid: dev }, metadata: { name: lname }, on: { on }, dimming: { brightness: bri }, ...(xy ? { color: { xy } } : {}) });
    });
    const anyOn = lights.some((l) => l[1]);
    data.push({ id: roomId, type: "room", metadata: { name, archetype: arch }, children, services: [{ rid: groupId, rtype: "grouped_light" }] });
    data.push({ id: groupId, type: "grouped_light", on: { on: anyOn }, dimming: { brightness: anyOn ? Math.max(...lights.filter((l) => l[1]).map((l) => l[2])) : 0 } });
    scenes.forEach((sc) => data.push({ id: sid(n++), type: "scene", metadata: { name: sc }, group: { rid: roomId, rtype: "room" }, status: { active: "inactive" } }));
  });
  data.push({ id: homeGroup, type: "grouped_light", on: { on: true } });
  data.push({ id: sid(998), type: "bridge_home", services: [{ rid: homeGroup, rtype: "grouped_light" }] });
  return { data };
}
let sampleHome = null;
export const sampleHue = {
  home: () => { if (!sampleHome) sampleHome = buildHome(sampleResources()); return { sample: true, configured: true, connected: true, ok: true, home: sampleHome }; },
  command: (cmd) => { sampleHome = applyLocally(sampleHue.home().home, cmd); return { ok: true }; },
};

export const hueApi = {
  home: () => api("/api/hue/home"),
  command: (cmd) => api("/api/hue/command", { method: "POST", body: JSON.stringify(cmd) }),
  connect: () => api("/api/hue/connect", { method: "POST" }),
  disconnect: () => api("/api/hue/disconnect", { method: "POST" }),
};

/* ---------------- EcoFlow DELTA Pro 3 ---------------- */
// Sample: the 4 kWh EcoFlow on its own small solar array, topping up by day and running a few loads at night.
export function sampleEcoflow(now = new Date()) {
  const h = now.getHours() + now.getMinutes() / 60;
  const sun = Math.max(0, Math.sin(((h - 6) / 12.5) * Math.PI));
  const solarW = Math.round(1250 * Math.pow(sun, 1.3));
  const outW = h >= 17 && h < 23 ? 320 : 140;
  const soc = Math.round(Math.min(100, h < 7 ? 64 - h * 3 : h < 15 ? 43 + (h - 7) * 7 : 99 - (h - 15) * 3.9) * 10) / 10;
  const inW = soc >= 99.5 ? outW : solarW;
  const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(day0.getTime() - (6 - i) * 86_400_000);
    return { day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, inKWh: [5.1, 4.6, 2.2, 5.3, 4.9, 3.8, 3.1][i], outKWh: [4.2, 4.4, 4.1, 4.6, 4.3, 4.0, 2.4][i] };
  });
  return {
    sample: true, configured: true, ok: true, device: { name: "DELTA Pro 3", product: "DELTA Pro 3", online: true },
    state: {
      soc, inW, outW, solarW, acInW: 0, charging: inW - outW > 20, draining: inW - outW < -20,
      hoursToEmpty: inW - outW < -20 ? Math.round(((soc / 100) * 4096 / (outW - inW)) * 10) / 10 : null,
      hoursToFull: inW - outW > 20 ? Math.round((((100 - soc) / 100) * 4096 / (inW - outW)) * 10) / 10 : null,
      health: 99, updatedAt: now.getTime() - 30_000, found: { soc: true, in: true, out: true, solar: true, timeLeft: true },
    },
    days,
  };
}
export const ecoflowApi = {
  live: () => api("/api/ecoflow"),
  test: () => api("/api/ecoflow/test", { method: "POST" }),
};
