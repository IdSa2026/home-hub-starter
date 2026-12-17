// Home Hub — src/core/ecoflow.js
// The EcoFlow DELTA Pro 3 (and older EcoFlow power stations), read through EcoFlow's official
// developer API ("IoT Open Platform"). Pure logic, shared by the app and the backend:
//   readEcoflow      — the device's "quota" values → { soc, inW, outW, solarW, acInW, hoursToEmpty, … }
//   signString       — the text EcoFlow's request signature is made from (the backend does the HMAC)
//   addEnergySample  — keep a running kWh in/out per day (EcoFlow's API has no history of its own)

// Newer models (DELTA Pro 3, DELTA 3 family) use flat names; older ones (DELTA Pro, DELTA 2 …) use dotted names.
const KEYS = {
  soc:     ["cmsBattSoc", "bmsBattSoc", "pd.soc", "bmsMaster.soc", "ems.lcdShowSoc"],
  inW:     ["powInSumW", "pd.wattsInSum", "inv.inputWatts"],
  outW:    ["powOutSumW", "pd.wattsOutSum", "inv.outputWatts"],
  solarW:  ["powGetPv", "pd.solarInputWatts", "mppt.inWatts"],          // single solar figure, if the model has one
  solarHL: ["powGetPvH", "powGetPvL", "powGetPv2"],                     // DELTA Pro 3: high- and low-voltage solar inputs
  acInW:   ["powGetAcIn", "pd.acInputWatts", "inv.inputWatts"],
  minsToEmpty: ["cmsDsgRemTime", "ems.dsgRemainTime", "pd.remainTime"],
  minsToFull:  ["cmsChgRemTime", "ems.chgRemainTime"],
  health:  ["cmsBattSoh", "bmsBattSoh", "bmsMaster.soh"],
};
const NO_TIME = 5999; // EcoFlow uses large numbers (5999, 15999 min) for "not draining" / "not charging"

const num = (v) => { const n = typeof v === "number" ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
function first(data, names) {
  for (const k of names) if (data[k] !== undefined && num(data[k]) !== null) return { value: num(data[k]), key: k };
  return { value: null, key: null };
}

export function readEcoflow(data, nowMs = Date.now()) {
  const d = data && typeof data === "object" ? data : {};
  const soc = first(d, KEYS.soc), inW = first(d, KEYS.inW), outW = first(d, KEYS.outW);
  let solar = first(d, KEYS.solarW);
  if (solar.value === null) {
    const parts = KEYS.solarHL.map((k) => num(d[k])).filter((v) => v !== null);
    if (parts.length) solar = { value: parts.reduce((a, b) => a + b, 0), key: "powGetPvH+L" };
  }
  const acIn = first(d, KEYS.acInW), empty = first(d, KEYS.minsToEmpty), full = first(d, KEYS.minsToFull), soh = first(d, KEYS.health);
  const round = (v) => (v === null ? null : Math.round(v));
  const inWatts = round(inW.value), outWatts = round(outW.value);
  const net = inWatts !== null && outWatts !== null ? inWatts - outWatts : null;
  const hours = (m) => (m.value === null || m.value <= 0 || m.value >= NO_TIME ? null : Math.round((m.value / 60) * 10) / 10);
  return {
    soc: soc.value === null ? null : Math.round(soc.value * 10) / 10,
    inW: inWatts,
    outW: outWatts,
    solarW: round(solar.value),
    acInW: round(acIn.value),
    charging: net !== null && net > 20,
    draining: net !== null && net < -20,
    hoursToEmpty: net !== null && net < -20 ? hours(empty) : null,
    hoursToFull: net !== null && net > 20 ? hours(full) : null,
    health: soh.value,
    updatedAt: nowMs,
    found: { soc: soc.value !== null, in: inW.value !== null, out: outW.value !== null, solar: solar.value !== null, timeLeft: empty.value !== null || full.value !== null },
  };
}

// EcoFlow request signature: the request's parameters (flattened, sorted by name) as k=v&…, then
// accessKey, nonce and timestamp. The backend signs this with HMAC-SHA256 using the secret key.
export function flattenParams(obj, prefix = "", out = {}) {
  if (Array.isArray(obj)) obj.forEach((v, i) => flattenParams(v, `${prefix}[${i}]`, out));
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) flattenParams(v, prefix ? `${prefix}.${k}` : k, out);
  else if (prefix) out[prefix] = obj;
  return out;
}
export function signString(params, accessKey, nonce, timestamp) {
  const flat = flattenParams(params || {});
  const body = Object.keys(flat).sort().map((k) => `${k}=${flat[k]}`).join("&");
  const auth = `accessKey=${accessKey}&nonce=${nonce}&timestamp=${timestamp}`;
  return body ? `${body}&${auth}` : auth;
}

// Daily energy, built from readings every few minutes: { "2026-12-04": { inWh, outWh }, …, last: { t, inW, outW } }.
// Gaps longer than 15 minutes (internet or device offline) aren't guessed at. Keeps 14 days.
const dayKey = (ms, tzOffsetMin) => { const d = new Date(ms + tzOffsetMin * 60_000); return d.toISOString().slice(0, 10); };
export function addEnergySample(log, sample, tzOffsetMin = 600) {
  const out = { days: { ...((log && log.days) || {}) }, last: sample };
  const prev = log && log.last;
  if (prev && sample.t > prev.t && sample.t - prev.t <= 15 * 60_000 && sample.inW !== null && sample.outW !== null && prev.inW !== null && prev.outW !== null) {
    const hours = (sample.t - prev.t) / 3_600_000;
    const key = dayKey(sample.t, tzOffsetMin);
    const day = out.days[key] || { inWh: 0, outWh: 0 };
    out.days[key] = {
      inWh: Math.round(day.inWh + ((prev.inW + sample.inW) / 2) * hours),
      outWh: Math.round(day.outWh + ((prev.outW + sample.outW) / 2) * hours),
    };
  }
  const keep = Object.keys(out.days).sort().slice(-14);
  out.days = Object.fromEntries(keep.map((k) => [k, out.days[k]]));
  return out;
}
export function energyDays(log, days = 7, nowMs = Date.now(), tzOffsetMin = 600) {
  const list = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = dayKey(nowMs - i * 86_400_000, tzOffsetMin);
    const d = (log && log.days && log.days[key]) || null;
    list.push({ day: key, inKWh: d ? Math.round(d.inWh / 100) / 10 : null, outKWh: d ? Math.round(d.outWh / 100) / 10 : null });
  }
  return list;
}
