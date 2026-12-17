// Home Hub — worker/ecoflow.js
// Reads the EcoFlow DELTA Pro 3 through EcoFlow's official developer API, with Nathan's access key and
// secret key (secrets ECOFLOW_ACCESS_KEY / ECOFLOW_SECRET_KEY). Every request is signed (HMAC-SHA256).
//   live    — latest readings, cached 25 s
//   cron    — every 5 minutes: a reading is added to the daily energy log (EcoFlow keeps no history for us)
//   test    — step-by-step connection check for Settings
// EcoFlow keeps accounts per region; Australia uses the global server. If that refuses (error 8513,
// seen with Starlink), the other regions are tried and the one that works is remembered.
import { addEnergySample, energyDays, readEcoflow, signString } from "../src/core/ecoflow.js";
import { deleteKv, getCollections, getKv, putKv } from "./db.js";

const HOSTS = ["https://api.ecoflow.com", "https://api-a.ecoflow.com", "https://api-e.ecoflow.com"];
const LIVE_MS = 25_000;
export const ecoflowConfigured = (env) => !!(env.ECOFLOW_ACCESS_KEY && env.ECOFLOW_SECRET_KEY);

class EfError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function call(env, host, path, params = {}) {
  const nonce = String(100000 + Math.floor(Math.random() * 900000));
  const timestamp = String(Date.now());
  const sign = await hmacHex(env.ECOFLOW_SECRET_KEY, signString(params, env.ECOFLOW_ACCESS_KEY, nonce, timestamp));
  const q = new URLSearchParams(params).toString();
  let res;
  try {
    res = await fetch(`${host}${path}${q ? "?" + q : ""}`, { headers: { accessKey: env.ECOFLOW_ACCESS_KEY, nonce, timestamp, sign } });
  } catch { throw new EfError("ef_unreachable", "Couldn't reach EcoFlow"); }
  const body = await res.json().catch(() => null);
  if (!body) throw new EfError("ef_error", `EcoFlow answered ${res.status}`);
  if (String(body.code) === "0") return body.data;
  const code = String(body.code);
  if (code === "8513") throw new EfError("ef_region", "Wrong EcoFlow region for this account");
  if (["8521", "8522", "8524", "8525"].includes(code) || res.status === 401) throw new EfError("ef_keys", "EcoFlow didn't accept the access key / secret key");
  if (code === "1006") throw new EfError("ef_not_yours", "That EcoFlow serial number isn't on this account");
  throw new EfError("ef_error", `EcoFlow said: ${body.message || code}`);
}

// The server that works for this account (tried in order, remembered once found).
async function host(env, db, fresh = false) {
  const hosts = env.ECOFLOW_API_BASE ? env.ECOFLOW_API_BASE.split(",").map((h) => h.trim().replace(/\/$/, "")) : HOSTS; // tests use pretend servers
  if (!fresh) { const saved = await getKv(db, "ecoflow:host"); if (saved) return saved.value; }
  let last = null;
  for (const h of hosts) {
    try { await call(env, h, "/iot-open/sign/device/list"); await putKv(db, "ecoflow:host", h); return h; }
    catch (e) { last = e; if (e.code !== "ef_region" && e.code !== "ef_keys" && e.code !== "ef_unreachable") throw e; }
  }
  throw last || new EfError("ef_error", "No EcoFlow region answered");
}

async function solarCfg(db) {
  const s = (await getCollections(db, ["settings"])).settings;
  return (s && s.value && s.value.solar) || {};
}

// The power station: the serial number from Settings, or the first DELTA Pro 3 (else first device) on the account.
async function device(env, db, h, cfg) {
  const list = (await call(env, h, "/iot-open/sign/device/list")) || [];
  const wanted = String(cfg.ecoflowSn || "").trim().toUpperCase();
  const pick = wanted ? list.find((d) => String(d.sn).toUpperCase() === wanted)
    : list.find((d) => /delta\s*pro\s*3/i.test(`${d.productName || ""} ${d.deviceName || ""}`)) || list.find((d) => d.online) || list[0];
  if (!pick) throw new EfError(wanted ? "ef_not_yours" : "ef_no_device", wanted ? "That serial number isn't on this EcoFlow account" : "No EcoFlow devices on this account yet");
  return { sn: pick.sn, name: pick.deviceName || pick.productName || "EcoFlow", product: pick.productName || null, online: pick.online !== 0 && pick.online !== false };
}

export async function ecoflowLive(env, db, { fresh = false, now = Date.now() } = {}) {
  if (!ecoflowConfigured(env)) return { configured: false };
  const cached = await getKv(db, "ecoflow:live");
  if (!fresh && cached && now - cached.updatedAt < LIVE_MS) return withHistory(db, cached.value, now);
  let out;
  try {
    const h = await host(env, db);
    const cfg = await solarCfg(db);
    let dev = await getKv(db, "ecoflow:device");
    dev = dev && (!cfg.ecoflowSn || dev.value.sn === cfg.ecoflowSn) ? dev.value : await device(env, db, h, cfg);
    await putKv(db, "ecoflow:device", dev);
    const data = await call(env, h, "/iot-open/sign/device/quota/all", { sn: dev.sn });
    out = { configured: true, ok: true, device: dev, state: readEcoflow(data, now), checkedAt: now };
  } catch (e) {
    if (e.code === "ef_region") await deleteKv(db, "ecoflow:host");
    out = { configured: true, ok: false, error: e.code || "error", message: e.message, checkedAt: now };
  }
  await putKv(db, "ecoflow:live", out, now);
  return withHistory(db, out, now);
}

async function withHistory(db, live, now) {
  const log = await getKv(db, "ecoflow:energy");
  return { ...live, days: energyDays(log && log.value, 7, now) };
}

// Every 5 minutes (from index.js runScheduled): add a reading to the daily energy log.
export async function ecoflowCron(env, db, now = Date.now()) {
  if (!ecoflowConfigured(env)) return { skipped: "not configured" };
  const live = await ecoflowLive(env, db, { fresh: true, now });
  if (!live.ok) return { error: live.error };
  const log = await getKv(db, "ecoflow:energy");
  const next = addEnergySample(log && log.value, { t: now, inW: live.state.inW, outW: live.state.outW });
  await putKv(db, "ecoflow:energy", next, now);
  return { soc: live.state.soc };
}

// Settings → Solar → Test EcoFlow connection.
export async function ecoflowTest(env, db) {
  const steps = [];
  const step = (name, ok, detail) => steps.push({ name, ok, detail });
  if (!ecoflowConfigured(env)) { step("EcoFlow keys", false, "Not set yet — DEPLOY.md, EcoFlow step"); return { steps }; }
  step("EcoFlow keys", true, "Set");
  let h;
  try {
    await deleteKv(db, "ecoflow:host");
    h = await host(env, db, true);
    step("EcoFlow server", true, h.replace("https://", ""));
  } catch (e) { step("EcoFlow server", false, e.message); return { steps }; }
  let dev;
  try {
    await deleteKv(db, "ecoflow:device");
    dev = await device(env, db, h, await solarCfg(db));
    step("Power station", dev.online, `${dev.name}${dev.product ? ` (${dev.product})` : ""} · ${dev.sn}${dev.online ? "" : " — offline: check it's on Wi-Fi in the EcoFlow app"}`);
  } catch (e) { step("Power station", false, e.message); return { steps }; }
  try {
    const s = readEcoflow(await call(env, h, "/iot-open/sign/device/quota/all", { sn: dev.sn }));
    const label = { soc: "Battery %", in: "Power in", out: "Power out", solar: "Solar in", timeLeft: "Time left" };
    for (const [k, name] of Object.entries(label)) step(name, s.found[k], s.found[k] ? "Found" : "Not found — tell Claude what the EcoFlow app shows");
  } catch (e) { step("Readings", false, e.message); }
  await deleteKv(db, "ecoflow:live");
  return { steps };
}
