// Home Hub — worker/backups.js
// v1.30.0 — automatic backups of the household (every shared collection) into the R2 bucket, under
// "backups/". Nightly from 2 am (the 5-minute job checks), on demand, and before every restore.
// Kept 30 days. Sign-in tokens and keys are never in a backup (they live in the kv table / secrets).
// Photos are already in R2, so a backup lists them but doesn't copy them.
import { BACKUP_KIND } from "../src/core/backup.js";
import { SHARED_COLLECTIONS } from "../src/core/sync.js";
import { APP_VERSION } from "../src/core/version.js";
import { getCollections, getKv, putCollection, putKv } from "./db.js";
import { feedsStatus } from "./feeds.js";
import { googleStatus } from "./google.js";
import { hueStatus } from "./hue.js";
import { xeroStatus } from "./xero.js";

const PREFIX = "backups/";
export const KEEP_DAYS = 30;
const ZONE = "Australia/Brisbane";
const zonedNow = (now) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
  .formatToParts(new Date(now)).map((p) => [p.type, p.value]));
export const backupsConfigured = (env) => !!(env && env.PHOTOS);

// "backups/2026-12-06T16-05-00Z-nightly.json" ↔ { at, reason }
export function backupKey(now, reason) {
  return `${PREFIX}${new Date(now).toISOString().slice(0, 19).replace(/:/g, "-")}Z-${reason}.json`;
}
export function parseBackupKey(key) {
  const m = /^backups\/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z-([a-z-]+)\.json$/.exec(String(key || ""));
  return m ? { key, at: Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`), reason: m[5] } : null;
}

export async function makeServerBackup(env, db, { reason = "manual", by = "Home Hub", now = Date.now() } = {}) {
  if (!backupsConfigured(env)) throw Object.assign(new Error("Backups need the photo storage (R2) — see DEPLOY.md"), { code: "no_storage" });
  const cols = await getCollections(db, SHARED_COLLECTIONS);
  const household = {};
  for (const c of SHARED_COLLECTIONS) if (cols[c]) household[c] = cols[c].value;
  const body = JSON.stringify({ kind: BACKUP_KIND, appVersion: APP_VERSION, savedAt: new Date(now).toISOString(), reason, by, household });
  const key = backupKey(now, reason);
  await env.PHOTOS.put(key, body, { httpMetadata: { contentType: "application/json" }, customMetadata: { reason, by } });
  const last = { key, at: now, reason, size: body.length };
  await putKv(db, "backup:last", last, now);
  return last;
}

export async function listBackups(env) {
  if (!backupsConfigured(env)) return [];
  const out = [];
  let cursor;
  for (let n = 0; n < 10; n++) {
    const page = await env.PHOTOS.list({ prefix: PREFIX, cursor });
    for (const o of page.objects || []) { const p = parseBackupKey(o.key); if (p) out.push({ ...p, size: o.size }); }
    if (!page.truncated) break;
    cursor = page.cursor;
  }
  return out.sort((a, b) => b.at - a.at);
}

// Every 5 minutes: once a day, from 2 am Brisbane time, take the nightly backup and tidy away old ones.
export async function backupCron(env, db, now = Date.now()) {
  if (!backupsConfigured(env)) return { configured: false };
  const z = zonedNow(now), today = `${z.year}-${z.month}-${z.day}`;
  const last = await getKv(db, "backup:nightly");
  if ((last && last.value === today) || Number(z.hour) < 2) return { skipped: true };
  const made = await makeServerBackup(env, db, { reason: "nightly", now });
  await putKv(db, "backup:nightly", today, now);
  const old = (await listBackups(env)).filter((b) => now - b.at > KEEP_DAYS * 86_400_000);
  for (const b of old) await env.PHOTOS.delete(b.key);
  return { made: made.key, removed: old.length };
}

export async function readServerBackup(env, key) {
  if (!parseBackupKey(key) || !backupsConfigured(env)) return null;
  const obj = await env.PHOTOS.get(key);
  return obj ? obj.text() : null;
}

// Put a backup's household back. A "before-restore" backup is taken first, so a restore can be undone.
export async function restoreServerBackup(env, db, key, email, now = Date.now()) {
  const text = await readServerBackup(env, key);
  if (!text) throw Object.assign(new Error("That backup isn't there any more"), { code: "not_found" });
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  const household = data && data.kind === BACKUP_KIND && data.household;
  if (!household || typeof household !== "object") throw Object.assign(new Error("That backup can't be read"), { code: "damaged" });
  const safety = await makeServerBackup(env, db, { reason: "before-restore", by: email, now });
  const current = await getCollections(db, SHARED_COLLECTIONS);
  const restored = [];
  for (const c of SHARED_COLLECTIONS) {
    if (household[c] === undefined) continue;
    for (let tries = 0; tries < 3; tries++) {
      const base = (current[c] && current[c].version) || 0;
      const r = await putCollection(db, c, base, household[c], email);
      if (r.ok) { restored.push(c); break; }
      current[c] = r.current;                                       // someone saved meanwhile: write over the newest
    }
  }
  return { restored, safety: safety.key, savedAt: data.savedAt || null };
}

// ---- API: /api/status (everyone), /api/backups… (parents; restore also needs the parent PIN) ----
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function statusFacts(env, db, now = Date.now()) {
  const kv = async (k) => { const r = await getKv(db, k); return r ? r.value : null; };
  const [cron, last, g, feeds, solar, ecoflow, hue, list, xero] = await Promise.all([
    kv("cron:last"), kv("backup:last"), googleStatus(env, db), feedsStatus(db), kv("solar:live"), kv("ecoflow:live"), hueStatus(env, db), listBackups(env).catch(() => []), xeroStatus(env, db),
  ]);
  return {
    now, version: APP_VERSION, cron: cron || null,
    backups: { configured: backupsConfigured(env), last: last || (list[0] ? { at: list[0].at, reason: list[0].reason } : null), count: list.length },
    google: (g.accounts || []).map((a) => ({ email: a.email, lastSync: a.lastSync, error: a.error })),
    feeds: (feeds.feeds || []).map((f) => ({ name: f.name, lastSync: f.lastSync, error: f.error })),
    solar: env.VRM_TOKEN ? { configured: true, ok: solar ? solar.ok : undefined, error: solar && solar.error, checkedAt: solar && solar.checkedAt } : { configured: false },
    ecoflow: env.ECOFLOW_ACCESS_KEY ? { configured: true, ok: ecoflow ? ecoflow.ok : undefined, error: ecoflow && ecoflow.error, checkedAt: ecoflow && ecoflow.checkedAt } : { configured: false },
    hue: { configured: !!hue.configured, connected: !!hue.connected },
    xero: { configured: xero.configured, connected: xero.connected, lastSync: xero.lastSync, error: xero.error },
    ai: { configured: !!env.ANTHROPIC_API_KEY },
  };
}

export async function backupRoutes(request, env, url, person, isParent, checkPinToken) {
  const { pathname } = url, method = request.method, db = env.DB;
  if (pathname === "/api/status" && method === "GET") return json(await statusFacts(env, db));
  if (!pathname.startsWith("/api/backups")) return null;
  if (!isParent) return json({ error: "parents_only" }, 403);
  if (pathname === "/api/backups" && method === "GET") return json({ configured: backupsConfigured(env), keepDays: KEEP_DAYS, backups: await listBackups(env) });
  if (pathname === "/api/backups" && method === "POST") {
    try { return json({ made: await makeServerBackup(env, db, { reason: "manual", by: person.email }), backups: await listBackups(env) }); }
    catch (e) { return json({ error: e.code || "error", message: e.message }, 503); }
  }
  const m = pathname.match(/^\/api\/backups\/(.+?)(\/restore)?$/);
  let key = null;
  try { key = m && decodeURIComponent(m[1]); } catch { key = null; }
  if (m && !parseBackupKey(key)) return json({ error: "not_found" }, 404);            // only real backup names, nothing else in storage
  if (m && !m[2] && method === "GET") {
    const text = await readServerBackup(env, key);
    if (!text) return json({ error: "not_found" }, 404);
    const name = `home-hub-${key.slice(8)}`;
    return new Response(text, { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
  }
  if (m && m[2] && method === "POST") {
    if (!(await checkPinToken(request.headers.get("X-Parent-Token"), person.email))) return json({ error: "pin_required" }, 401);
    try { return json(await restoreServerBackup(env, db, key, person.email)); }
    catch (e) { return json({ error: e.code || "error", message: e.message }, e.code === "not_found" ? 404 : 400); }
  }
  return null;
}
