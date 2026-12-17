// Home Hub — src/core/solar.js
// The off-grid solar system, read from Victron's VRM portal (via the Cerbo GX).
// Pure logic, shared by the app and the backend:
//   readDiagnostics  — VRM "diagnostics" records → { soc, solarW, loadW, genW, batteryW, … }
//   timeLeft         — hours until the generator level (or until full) at the current rate
//   applianceAdvice  — is now a good time for the dishwasher / washing machine / air-con?
//   generatorStep    — when to tell the family to start (and stop) the generator; it has no auto-start
//   readSeries / dailyEnergy — VRM "stats" history → chart data

export const SOLAR_DEFAULTS = {
  capacityKWh: 32,          // HAVEN 32 kWh
  startGenAt: 30,           // alert: start the generator at or below this %
  stopGenAt: 90,            // alert: generator can go off at or above this % (while it's running)
  runAppliancesAt: 80,      // "good time" needs at least this %
  appliances: "Dishwasher, washing machine, air-con",
  siteId: "",               // VRM installation id; found automatically when left empty
  ecoflowSn: "",            // EcoFlow serial number; the DELTA Pro 3 on the account is found automatically when empty
};
export const solarSettings = (settings) => ({ ...SOLAR_DEFAULTS, ...((settings && settings.solar) || {}) });

const STALE_MS = 30 * 60 * 1000;

// VRM data attributes (idDataAttribute), with codes and descriptions as fall-backs.
const FIELDS = {
  soc:        { ids: [51], codes: ["SOC"], desc: /^state of charge$/i, device: /battery/i },
  systemSoc:  { ids: [144], codes: ["SS"], desc: /^(system )?state of charge$/i, device: /vebus|ve\.bus|multi|system/i },
  battV:      { ids: [47], codes: ["V"], desc: /^voltage$/i, device: /battery/i },
  battA:      { ids: [49], codes: ["I"], desc: /^current$/i, device: /battery/i },
  timeToGo:   { ids: [52], codes: ["TTG"], desc: /time to go/i, device: /battery/i },
  pvDc:       { ids: [442], codes: ["Pdc"], desc: /^pv - dc-coupled$/i },
  solarW:     { ids: [107], codes: ["ScW"], desc: /^battery watts$/i, device: /solar/i, sum: true },
  yieldToday: { ids: [94], codes: ["YT"], desc: /^yield today$/i, device: /solar/i, sum: true },
  chargeState:{ ids: [85], codes: ["ScS"], desc: /^charge state$/i, device: /solar/i },
  acInW:      { ids: [17], codes: ["IP1"], desc: /^input power (1|l1)$/i, device: /vebus|ve\.bus|multi|inverter/i },
  acOutW:     { ids: [29], codes: ["OP1"], desc: /^output power (1|l1)$/i, device: /vebus|ve\.bus|multi|inverter/i },
  vebusState: { ids: [40], codes: ["S"], desc: /^ve\.bus state$/i, device: /vebus|ve\.bus|multi|inverter/i },
};

const num = (r) => {
  const v = typeof r.rawValue === "number" ? r.rawValue : parseFloat(r.rawValue);
  return Number.isFinite(v) ? v : null;
};

function pick(records, f) {
  const hits = records.filter((r) =>
    f.ids.includes(Number(r.idDataAttribute)) ||
    f.codes.includes(r.code) ||
    (f.desc.test(String(r.description || "")) && (!f.device || f.device.test(String(r.Device || "")))));
  if (!hits.length) return { value: null, found: false };
  if (f.sum) {
    // one value per device instance (several solar chargers add up)
    const byInstance = new Map();
    for (const r of hits) if (num(r) !== null && !byInstance.has(r.instance)) byInstance.set(r.instance, num(r));
    return byInstance.size ? { value: [...byInstance.values()].reduce((a, b) => a + b, 0), found: true } : { value: null, found: false };
  }
  const r = hits.find((x) => num(x) !== null) || hits[0];
  return { value: num(r), text: r.formattedValue, found: true };
}

export function readDiagnostics(records, nowMs = Date.now()) {
  const list = Array.isArray(records) ? records : [];
  const v = {};
  const found = {};
  for (const [k, f] of Object.entries(FIELDS)) { const p = pick(list, f); v[k] = p; found[k] = p.found; }
  const soc = v.soc.value ?? v.systemSoc.value;
  const batteryW = v.battV.value !== null && v.battA.value !== null ? Math.round(v.battV.value * v.battA.value) : null;
  const solarW = v.pvDc.value ?? v.solarW.value;
  const genW = v.acInW.value;
  const stamps = list.map((r) => Number(r.timestamp) * 1000).filter((t) => t > 0);
  const updatedAt = stamps.length ? Math.max(...stamps) : null;
  return {
    soc: soc === null ? null : Math.round(soc * 10) / 10,
    batteryW,
    batteryV: v.battV.value,
    solarW: solarW === null ? null : Math.round(solarW),
    loadW: v.acOutW.value === null ? null : Math.round(v.acOutW.value),
    genW: genW === null ? null : Math.round(genW),
    genOn: genW !== null && genW > 150,
    yieldTodayKWh: v.yieldToday.value === null ? null : Math.round(v.yieldToday.value * 100) / 100,
    chargeState: v.chargeState.text || null,
    inverterState: v.vebusState.text || null,
    timeToGoH: v.timeToGo.value,
    updatedAt,
    stale: updatedAt === null || nowMs - updatedAt > STALE_MS,
    found: {
      soc: found.soc || found.systemSoc, solar: found.pvDc || found.solarW, house: found.acOutW,
      generator: found.acInW, battery: found.battV && found.battA, yield: found.yieldToday,
    },
  };
}

// Hours until the generator level when draining, or until full when charging.
export function timeLeft(s, settings) {
  const cfg = solarSettings({ solar: settings });
  if (!s || s.soc === null) return null;
  const capWh = cfg.capacityKWh * 1000;
  // battery power if we have it, otherwise the balance of what's coming in and going out
  const net = s.batteryW ?? ((s.solarW || 0) + (s.genW || 0) - (s.loadW || 0));
  if (net <= -50) {
    const hours = ((s.soc - cfg.startGenAt) / 100) * capWh / -net;
    return { kind: "toGenerator", hours: Math.max(0, hours) };
  }
  if (net >= 50 && s.soc < 99.5) return { kind: "toFull", hours: ((100 - s.soc) / 100) * capWh / net };
  return { kind: "steady", hours: null };
}

export const formatWatts = (w) => (w === null || w === undefined ? "—" : Math.abs(w) >= 1000 ? `${(w / 1000).toFixed(1)} kW` : `${Math.round(w)} W`);

export const formatHours = (h) => {
  if (h === null || h === undefined) return "";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 10) { const whole = Math.floor(h); const mins = Math.round((h - whole) * 60); return mins ? `${whole} h ${mins} min` : `${whole} h`; }
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
};

// Is now a good time for big appliances? level: go | maybe | wait | unknown
export function applianceAdvice(s, settings, hour) {
  const cfg = solarSettings({ solar: settings });
  const what = cfg.appliances || "big appliances";
  if (!s || s.soc === null || s.stale) return { level: "unknown", title: "No up-to-date solar data", detail: "Check the Cerbo GX is online." };
  const surplus = (s.solarW || 0) - (s.loadW || 0);
  const daytime = hour >= 8 && hour < 16;
  if (s.genOn && s.soc < cfg.stopGenAt) {
    return { level: "go", title: "Generator's on — run them now", detail: `${what}: running them while the generator is on saves the battery.` };
  }
  if (s.soc >= cfg.runAppliancesAt && (surplus >= 1500 || (s.soc >= 97 && (s.solarW || 0) >= 500)) && (daytime || surplus >= 2500)) {
    return { level: "go", title: "Good time to run big appliances", detail: `Battery ${Math.round(s.soc)}% and plenty of sun. ${what}.` };
  }
  if (s.soc >= 60 && surplus >= 800 && hour >= 7 && hour < 17) {
    return { level: "maybe", title: "OK for one big appliance at a time", detail: `Some spare sun (${formatWatts(surplus)}). Run one, then the next.` };
  }
  const why = s.soc < cfg.startGenAt + 10 ? "the battery is getting low"
    : !daytime ? "there's no sun to top the battery back up"
    : "there isn't much spare sun right now";
  return { level: "wait", title: "Hold off on big appliances", detail: `Save the battery — ${why}.` };
}

// Generator reminders. prev/next: { phase: "ok" | "low" | "charging" | "full" | "nodata", remindedAt?: soc }
// Returns { next, notify: null | { kind, title, body, tag } }.
export function generatorStep(prev, s, settings) {
  const cfg = solarSettings({ solar: settings });
  const p = prev && prev.phase ? prev : { phase: "ok" };
  if (!s || s.soc === null || s.stale) {
    if (p.phase === "nodata") return { next: p, notify: null };
    // tell once when data stops arriving, but only if it had been working
    const notify = p.phase !== "ok" || (s && s.updatedAt)
      ? { kind: "nodata", title: "Solar data has stopped updating", body: "Home Hub hasn't heard from the Cerbo GX for 30 minutes. Check its internet connection.", tag: "solar-nodata" }
      : null;
    return { next: { phase: "nodata", before: p.phase === "nodata" ? p.before : p.phase }, notify };
  }
  const soc = Math.round(s.soc);
  const was = p.phase === "nodata" ? (p.before || "ok") : p.phase;

  if (s.genOn) {
    if (soc >= cfg.stopGenAt && was !== "full") {
      return { next: { phase: "full" }, notify: { kind: "stop", title: `Battery ${soc}% — the generator can go off`, body: "The battery is nearly full. Turn the generator off when it suits.", tag: "solar-generator" } };
    }
    return { next: { phase: was === "full" ? "full" : "charging" }, notify: null };
  }
  if (soc <= cfg.startGenAt) {
    if (was !== "low") {
      return {
        next: { phase: "low", remindedAt: soc },
        notify: { kind: "start", title: `Battery ${soc}% — start the generator`, body: `The battery has reached the generator level (${cfg.startGenAt}%). Start the generator to recharge it.`, tag: "solar-generator" },
      };
    }
    if (p.remindedAt !== undefined && soc <= p.remindedAt - 10) {
      return { next: { phase: "low", remindedAt: soc }, notify: { kind: "start", title: `Battery ${soc}% — generator still off`, body: "The battery keeps dropping. Start the generator soon.", tag: "solar-generator" } };
    }
    return { next: { ...p, phase: "low" }, notify: null };
  }
  // generator off and battery above the start level
  if (was === "low" && soc < cfg.startGenAt + 5) return { next: { ...p, phase: "low" }, notify: null }; // don't flap around the line
  return { next: { phase: "ok" }, notify: null };
}

// VRM stats → [[ms, value], …]. Accepts [ts, v] and [ts, mean, min, max] rows; ts in ms or s.
export function readSeries(stats, code) {
  const rows = stats && stats.records && stats.records[code];
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => Array.isArray(r) && r.length >= 2 && Number(r[0]) > 0 && Number.isFinite(Number(r[1])))
    .map((r) => { const t = Number(r[0]); return [t < 1e12 ? t * 1000 : t, Number(r[1])]; })
    .sort((a, b) => a[0] - b[0]);
}

// VRM "kwh" stats by day → [{ day: ms, solarKWh, usedKWh, genKWh }]
// Codes: P = solar, B = battery, G = grid/generator (AC in); second letter: c = to consumers, b = to battery, g = to grid.
export function dailyEnergy(stats) {
  const sum = (codes) => {
    const out = new Map();
    for (const c of codes) for (const [t, v] of readSeries(stats, c)) out.set(t, (out.get(t) || 0) + v);
    return out;
  };
  const solar = sum(["Pc", "Pb", "Pg"]);
  const used = sum(["Pc", "Bc", "Gc"]);
  const gen = sum(["Gc", "Gb"]);
  const days = [...new Set([...solar.keys(), ...used.keys(), ...gen.keys()])].sort((a, b) => a - b);
  const r2 = (x) => Math.round((x || 0) * 10) / 10;
  return days.map((day) => ({ day, solarKWh: r2(solar.get(day)), usedKWh: r2(used.get(day)), genKWh: r2(gen.get(day)) }));
}

// The banner shown on every page when the generator needs attention.
// `solar` is settings.solar (the levels set in Settings → Solar).
export function generatorBanner(live, solar) {
  if (!live || !live.ok || !live.state || live.state.soc === null || live.notConnected) return null;
  const cfg = solarSettings({ solar });
  const soc = Math.round(live.state.soc);
  if (live.alert === "low" || (!live.state.genOn && soc <= cfg.startGenAt && live.alert !== "nodata")) {
    return { level: "start", text: `🔋 Battery ${soc}% — start the generator` };
  }
  if (live.state.genOn && (live.alert === "full" || soc >= cfg.stopGenAt)) {
    return { level: "stop", text: `✓ Battery ${soc}% — the generator can go off` };
  }
  return null;
}

/* ---- when to run the big jobs (v1.24.0) ---- */
// The sunniest stretch of `len` hours in the forecast (weather.hours: the next 24, each with `sun` W/m²).
// → { start, end, startLabel, endLabel, avg, now: starts this hour, tomorrow } or null.
const h12 = (t) => { const h = Number(String(t).slice(11, 13)); return `${h % 12 || 12}${h < 12 ? "am" : "pm"}`; };
// Prefers now, then later today, over a slightly sunnier tomorrow: a good-enough window sooner beats waiting.
export function sunniestWindow(hours, len = 3) {
  const list = (hours || []).filter((h) => h && typeof h.sun === "number");
  if (list.length < len) return null;
  const day0 = String(list[0].time).slice(0, 10);
  let top = null, today = null;
  const wins = [];
  for (let i = 0; i + len <= list.length; i++) {
    const w = { i, sum: list.slice(i, i + len).reduce((n, h) => n + h.sun, 0) };
    wins.push(w);
    if (!top || w.sum > top.sum) top = w;
    if (String(list[i].time).slice(0, 10) === day0 && (!today || w.sum > today.sum)) today = w;
  }
  if (!top || top.sum <= 0) return null;
  let best = top;
  if (wins[0].sum >= Math.max(450 * len, 0.7 * top.sum)) best = wins[0];
  else if (today && today.sum >= 0.8 * top.sum) best = today;
  const first = list[best.i], last = list[best.i + len - 1];
  const endT = String(last.time).slice(0, 11) + String(Number(String(last.time).slice(11, 13)) + 1).padStart(2, "0");
  return {
    start: first.time, end: last.time, startLabel: h12(first.time), endLabel: Number(endT.slice(11, 13)) >= 24 ? "midnight" : h12(endT),
    avg: Math.round(best.sum / len), now: best.i === 0, tomorrow: String(first.time).slice(0, 10) !== String(list[0].time).slice(0, 10),
  };
}
// One line for Home and the task board: { level: go|later|poor|wait|unknown, title, detail, window }
// Uses the battery when it's connected (applianceAdvice), and the sun forecast either way.
export function jobTiming({ weather, live, settings, hour }) {
  const cfg = solarSettings({ solar: settings });
  const s = live && live.state && !live.sample && !live.notConnected ? live.state : null;
  const w = weather && weather.ok ? sunniestWindow(weather.hours, 3) : null;
  const when = w ? `${w.tomorrow ? "tomorrow " : ""}${w.startLabel}–${w.endLabel}` : "";
  if (s && s.soc !== null && s.soc !== undefined) {
    const adv = applianceAdvice(s, settings, hour);
    if (adv.level === "go") return { level: "go", title: adv.title, detail: adv.detail, window: w };
    if (s.soc < cfg.startGenAt + 10) return { level: "wait", title: "Hold off on big jobs", detail: `Battery ${Math.round(s.soc)}% — save it${w && w.avg >= 300 ? `; the best sun is ${when}` : ""}.`, window: w };
  }
  if (!w) return { level: "unknown", title: "Big jobs", detail: "The sun forecast isn't available right now.", window: null };
  if (w.avg < 200) return { level: "poor", title: "Not much sun coming", detail: `Run one big job at a time${s ? "" : ", or while the generator's on"}. Best: ${when}.`, window: w };
  if (w.now) return { level: "go", title: "Good time for big jobs now", detail: `Sunny until about ${w.endLabel}. ${cfg.appliances}.`, window: w };
  return { level: "later", title: `Best time for big jobs: ${when}`, detail: `The sunniest hours${w.tomorrow ? " are tomorrow" : " today"} — run the ${cfg.appliances.toLowerCase()} then.`, window: w };
}
// Tasks that use a lot of power (shown with the sunny window on the task board).
export const isPowerJob = (title) => /wash|laundry|dishwasher|dryer|vacuum|iron/i.test(String(title || ""));

