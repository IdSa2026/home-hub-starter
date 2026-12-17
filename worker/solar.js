// Home Hub — worker/solar.js
// Reads the solar system from Victron's VRM portal with Nathan's VRM access token (secret VRM_TOKEN).
//   live     — latest readings (VRM "diagnostics"), cached 25 s so many screens don't each ask VRM
//   history  — battery % over 24 h and energy per day for 7 days (VRM "stats"), cached 5 min
//   test     — step-by-step connection check for Settings, so a set-up problem is easy to spot
//   cron     — every 5 minutes: generator reminders to phones (see core/solar.js generatorStep)
import { generatorStep, readDiagnostics, readSeries, dailyEnergy, solarSettings } from "../src/core/solar.js";
import { deleteKv, getCollections, getKv, putKv } from "./db.js";
import { sendToTopic } from "./push.js";

const LIVE_MS = 25_000, HISTORY_MS = 5 * 60_000;
const base = (env) => (env.VRM_API_BASE || "https://vrmapi.victronenergy.com/v2").replace(/\/$/, "");

class VrmError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

async function vrm(env, path) {
  let res;
  try {
    res = await fetch(base(env) + path, { headers: { "X-Authorization": `Token ${env.VRM_TOKEN}`, accept: "application/json" } });
  } catch {
    throw new VrmError("vrm_unreachable", "Couldn't reach the VRM portal");
  }
  if (res.status === 401) throw new VrmError("vrm_token", "VRM didn't accept the access token");
  if (res.status === 403) throw new VrmError("vrm_forbidden", "The VRM token can't see that installation");
  if (res.status === 429) throw new VrmError("vrm_busy", "VRM asked us to slow down — try again in a minute");
  if (!res.ok) throw new VrmError("vrm_error", `VRM answered ${res.status}`);
  return res.json();
}

async function householdSettings(db) {
  const s = (await getCollections(db, ["settings"])).settings;
  return (s && s.value) || {};
}

// The installation: from Settings, or found from the token (first installation on the account).
async function site(env, db, cfg) {
  if (cfg.siteId) return { id: String(cfg.siteId).trim(), name: null };
  const saved = await getKv(db, "vrm:site");
  if (saved) return saved.value;
  const me = await vrm(env, "/users/me");
  const idUser = me && me.user && me.user.id;
  if (!idUser) throw new VrmError("vrm_user", "Couldn't find the VRM user for this token");
  const inst = await vrm(env, `/users/${idUser}/installations`);
  const first = inst && Array.isArray(inst.records) && inst.records[0];
  if (!first) throw new VrmError("vrm_no_site", "This VRM account has no installations yet");
  const found = { id: String(first.idSite), name: first.name || null };
  await putKv(db, "vrm:site", found);
  return found;
}

export async function solarLive(env, db, { fresh = false, now = Date.now() } = {}) {
  if (!env.VRM_TOKEN) return { configured: false };
  // the alert phase is always read fresh (the 5-minute job may have just changed it)
  const withAlert = async (v) => { const a = await getKv(db, "solar:alert"); return v.ok ? { ...v, alert: a && a.value ? a.value.phase : "ok" } : v; };
  const cached = await getKv(db, "solar:live");
  if (!fresh && cached && now - cached.updatedAt < LIVE_MS) return withAlert(cached.value);
  const settings = await householdSettings(db);
  const cfg = solarSettings(settings);
  let out;
  try {
    const st = await site(env, db, cfg);
    const d = await vrm(env, `/installations/${encodeURIComponent(st.id)}/diagnostics?count=1000`);
    out = { configured: true, ok: true, site: st, state: readDiagnostics(d.records, now), checkedAt: now };
  } catch (e) {
    out = { configured: true, ok: false, error: e.code || "error", message: e.message, checkedAt: now };
  }
  await putKv(db, "solar:live", out, now);
  return withAlert(out);
}

export async function solarHistory(env, db, { now = Date.now() } = {}) {
  if (!env.VRM_TOKEN) return { configured: false };
  const cached = await getKv(db, "solar:history");
  if (cached && now - cached.updatedAt < HISTORY_MS) return cached.value;
  const cfg = solarSettings(await householdSettings(db));
  const end = Math.floor(now / 1000);
  let out;
  try {
    const st = await site(env, db, cfg);
    const id = encodeURIComponent(st.id);
    const [soc, kwh] = await Promise.all([
      vrm(env, `/installations/${id}/stats?type=custom&attributeCodes[]=bs&interval=15mins&start=${end - 86400}&end=${end}`),
      vrm(env, `/installations/${id}/stats?type=kwh&interval=days&start=${end - 7 * 86400}&end=${end}`),
    ]);
    out = { configured: true, ok: true, soc24h: readSeries(soc, "bs"), days: dailyEnergy(kwh) };
  } catch (e) {
    out = { configured: true, ok: false, error: e.code || "error", message: e.message };
  }
  await putKv(db, "solar:history", out, now);
  return out;
}

// For Settings → Solar → Test connection.
export async function solarTest(env, db) {
  const steps = [];
  const step = (name, ok, detail) => steps.push({ name, ok, detail });
  if (!env.VRM_TOKEN) { step("VRM access token", false, "Not set yet — DEPLOY.md, solar step"); return { steps }; }
  step("VRM access token", true, "Set");
  const cfg = solarSettings(await householdSettings(db));
  let st;
  try {
    if (!cfg.siteId) await deleteKv(db, "vrm:site"); // look the installation up afresh
    st = await site(env, db, cfg);
    step("Installation", true, st.name ? `${st.name} (${st.id})` : `Site ${st.id}`);
  } catch (e) { step("Installation", false, e.message); return { steps }; }
  try {
    const d = await vrm(env, `/installations/${encodeURIComponent(st.id)}/diagnostics?count=1000`);
    const s = readDiagnostics(d.records);
    step("Readings", (d.records || []).length > 0, `${(d.records || []).length} values from the Cerbo GX`);
    const label = { soc: "Battery %", solar: "Solar power", house: "House use", generator: "Generator (AC in)", battery: "Battery power", yield: "Solar today" };
    for (const [k, name] of Object.entries(label)) step(name, s.found[k], s.found[k] ? "Found" : "Not found — tell Claude which device shows it in VRM");
    const age = s.updatedAt ? Math.round((Date.now() - s.updatedAt) / 60000) : null;
    step("Up to date", !s.stale, age === null ? "No time on the readings" : `Last reading ${age} min ago${age > 2 ? " — set the Cerbo's VRM log interval to 1 minute" : ""}`);
  } catch (e) { step("Readings", false, e.message); }
  await deleteKv(db, "solar:live");
  await deleteKv(db, "solar:history");
  return { steps };
}

// Every 5 minutes (wrangler.jsonc "triggers"): generator reminders.
export async function solarCron(env, db, now = Date.now()) {
  if (!env.VRM_TOKEN) return { skipped: "not configured" };
  const live = await solarLive(env, db, { fresh: true, now });
  const settings = await householdSettings(db);
  const prev = await getKv(db, "solar:alert");
  const { next, notify } = generatorStep(prev && prev.value, live.ok ? live.state : null, settings.solar);
  await putKv(db, "solar:alert", next, now);
  let sent = null;
  if (notify) sent = await sendToTopic(env, db, "solar", { title: notify.title, body: notify.body, tag: notify.tag, url: "/?go=solar" });
  return { phase: next.phase, notify: notify ? notify.kind : null, sent };
}
