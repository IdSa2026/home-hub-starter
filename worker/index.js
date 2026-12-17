// Home Hub — worker/index.js
// The online backend (Cloudflare Worker). Serves the app and a small JSON API under /api.
// Every /api call (except /api/health) needs a signed-in family member (see auth.js).
import { sanitizeAiRequest } from "../src/core/aiConfig.js";
import { checkPin } from "../src/core/pin.js";
import { SHARED_COLLECTIONS } from "../src/core/sync.js";
import { APP_VERSION } from "../src/core/version.js";
import { checkParentToken, identify, makeParentToken, sessionSecret } from "./auth.js";
import { integrations } from "./integrations.js";
import { solarCron } from "./solar.js";
import { ecoflowCron } from "./ecoflow.js";
import { googleCron } from "./google.js";
import { xeroBusiness, xeroCron } from "./xero.js";
import { feedsCron } from "./feeds.js";
import { birdClip } from "./birds.js";
import { backupCron, backupRoutes } from "./backups.js";
import {
  countParents, countPeople, ensureSchema, getCollections, getPerson, getVersions, isEmptyHousehold,
  listPeople, putCollection, putKv, removePerson, upsertPerson,
} from "./db.js";

// Children can tick tasks, ask for rewards, use lists and the calendar — but not change these.
export const PARENT_ONLY_COLLECTIONS = ["settings", "members", "chores", "rewards", "familyGoal"];
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const fail = (status, error, extra = {}) => json({ error, ...extra }, status);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
    try {
      return await api(request, env, url, ctx);
    } catch (e) {
      console.error(e);
      return fail(500, "server_error");
    }
  },
  // Every 5 minutes (wrangler.jsonc "triggers"): check the battery, send generator reminders, sync Google calendars.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runScheduled(env));
  },
};

export async function runScheduled(env) {
  await ensureSchema(env.DB);
  const out = {};
  try { Object.assign(out, await solarCron(env, env.DB)); } catch (e) { console.error("solar cron", e); out.error = String(e); }
  try { out.ecoflow = await ecoflowCron(env, env.DB); } catch (e) { console.error("ecoflow cron", e); out.ecoflow = { error: String(e) }; }
  try { out.google = await googleCron(env, env.DB); } catch (e) { console.error("google cron", e); out.google = { error: String(e) }; }
  try { out.xero = await xeroCron(env, env.DB); } catch (e) { console.error("xero cron", e); out.xero = { error: String(e) }; }
  try { out.feeds = await feedsCron(env, env.DB); } catch (e) { console.error("feeds cron", e); out.feeds = { error: String(e) }; }
  try { out.backup = await backupCron(env, env.DB); } catch (e) { console.error("backup cron", e); out.backup = { error: String(e) }; }
  try { await putKv(env.DB, "cron:last", { at: Date.now() }); } catch (e) { console.error("cron heartbeat", e); }
  return out;
}

async function api(request, env, url, ctx) {
  const { pathname } = url, method = request.method;
  if (pathname === "/api/health") return json({ ok: true, version: APP_VERSION });

  const who = await identify(request, env, ctx);
  // No sign-in at all reaching us means Cloudflare Access isn't switched on yet: say so, so a new household
  // knows to lock it (1.38.0). With Access on, signed-out visitors never get this far.
  if (!who) return fail(401, request.headers.get("Cf-Access-Jwt-Assertion") || (ctx && ctx.access) ? "not_signed_in" : "not_locked");
  await ensureSchema(env.DB);
  if (!env.SESSION_SECRET) env = { ...env, SESSION_SECRET: await sessionSecret(env) };

  // First person ever to sign in becomes the household's first parent — only the owner's email, when one is set.
  let person = await getPerson(env.DB, who.email);
  const owner = String(env.OWNER_EMAIL || "").trim().toLowerCase();
  if (!person && (!owner || owner === who.email) && (await countPeople(env.DB)) === 0) {
    await upsertPerson(env.DB, { email: who.email, memberId: null, role: "parent" }, who.email);
    person = await getPerson(env.DB, who.email);
  }
  if (!person) return fail(403, "not_invited", { email: who.email });
  const isParent = person.role === "parent";

  if (pathname === "/api/me" && method === "GET") {
    return json({ email: person.email, role: person.role, memberId: person.memberId, emptyHousehold: await isEmptyHousehold(env.DB), version: APP_VERSION });
  }

  // ---- household data ----
  if (pathname === "/api/versions" && method === "GET") return json({ versions: await getVersions(env.DB) });
  if (pathname === "/api/collections" && method === "GET") {
    const names = (url.searchParams.get("names") || "").split(",").filter((n) => SHARED_COLLECTIONS.includes(n));
    return json({ collections: await getCollections(env.DB, names) });
  }
  const m = pathname.match(/^\/api\/collections\/([a-zA-Z]+)$/);
  if (m && method === "PUT") {
    const name = m[1];
    if (!SHARED_COLLECTIONS.includes(name)) return fail(404, "unknown_collection");
    if (!isParent && PARENT_ONLY_COLLECTIONS.includes(name)) return fail(403, "parents_only");
    const body = await request.json().catch(() => null);
    if (!body || typeof body.baseVersion !== "number") return fail(400, "bad_request");
    if (JSON.stringify(body.value ?? null).length > 2_000_000) return fail(413, "too_large");
    const r = await putCollection(env.DB, name, body.baseVersion, body.value, person.email);
    return r.ok ? json({ version: r.version }) : json({ error: "conflict", current: r.current }, 409);
  }

  // First upload of a tablet's existing data — only into an empty household, by a parent.
  if (pathname === "/api/import" && method === "POST") {
    if (!isParent) return fail(403, "parents_only");
    if (!(await isEmptyHousehold(env.DB))) return fail(409, "household_not_empty");
    const body = await request.json().catch(() => null);
    if (!body || typeof body.state !== "object") return fail(400, "bad_request");
    const versions = {};
    for (const name of SHARED_COLLECTIONS) {
      if (body.state[name] === undefined) continue;
      const r = await putCollection(env.DB, name, 0, body.state[name], person.email);
      if (r.ok) versions[name] = r.version;
    }
    return json({ versions });
  }

  // ---- family logins (parents manage) ----
  if (pathname === "/api/people") {
    if (!isParent) return fail(403, "parents_only");
    if (method === "GET") return json({ people: await listPeople(env.DB) });
    if (method === "PUT") {
      const b = await request.json().catch(() => null);
      const email = String((b && b.email) || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["parent", "child"].includes(b.role)) return fail(400, "bad_request");
      const existing = await getPerson(env.DB, email);
      if (existing && existing.role === "parent" && b.role === "child" && (await countParents(env.DB)) <= 1) return fail(409, "last_parent");
      await upsertPerson(env.DB, { email, memberId: b.memberId || null, role: b.role }, person.email);
      return json({ people: await listPeople(env.DB) });
    }
  }
  const pm = pathname.match(/^\/api\/people\/(.+)$/);
  if (pm && method === "DELETE") {
    if (!isParent) return fail(403, "parents_only");
    const email = decodeURIComponent(pm[1]).toLowerCase();
    const target = await getPerson(env.DB, email);
    if (target && target.role === "parent" && (await countParents(env.DB)) <= 1) return fail(409, "last_parent");
    await removePerson(env.DB, email);
    return json({ people: await listPeople(env.DB) });
  }

  // ---- parent PIN check on the server (needed for business figures) ----
  if (pathname === "/api/parent/verify" && method === "POST") {
    if (!isParent) return fail(403, "parents_only");
    const lock = await env.DB.prepare("SELECT fails, until FROM throttle WHERE key = ?").bind("pin:" + person.email).first();
    if (lock && lock.until > Date.now()) return fail(429, "too_many_attempts", { retryInSeconds: Math.ceil((lock.until - Date.now()) / 1000) });
    const b = await request.json().catch(() => ({}));
    const settings = (await getCollections(env.DB, ["settings"])).settings;
    const hash = settings && settings.value && settings.value.parentPinHash;
    if (!checkPin(String(b.pin || ""), hash)) {
      const fails = ((lock && lock.fails) || 0) + 1;
      await env.DB.prepare("INSERT INTO throttle (key, fails, until) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET fails = excluded.fails, until = excluded.until")
        .bind("pin:" + person.email, fails >= 5 ? 0 : fails, fails >= 5 ? Date.now() + 5 * 60_000 : 0).run();
      return fail(403, "wrong_pin");
    }
    await env.DB.prepare("DELETE FROM throttle WHERE key = ?").bind("pin:" + person.email).run();
    return json({ token: await makeParentToken(env.SESSION_SECRET, person.email) });
  }
  if (pathname === "/api/business" && method === "GET") {
    if (!isParent) return fail(403, "parents_only");
    if (!(await checkParentToken(env.SESSION_SECRET, request.headers.get("X-Parent-Token"), person.email))) return fail(401, "pin_required");
    return json(await xeroBusiness(env, env.DB, url.searchParams.get("refresh") === "1")); // live Xero (1.33.0)
  }

  // ---- photos ----
  if (pathname === "/api/photos" && method === "POST") {
    const type = request.headers.get("content-type") || "";
    if (!/^image\/(jpeg|png|webp|gif|heic)$/.test(type)) return fail(415, "not_an_image");
    const data = await request.arrayBuffer();
    if (data.byteLength > MAX_PHOTO_BYTES) return fail(413, "too_large");
    const id = crypto.randomUUID();
    await env.PHOTOS.put(id, data, { httpMetadata: { contentType: type }, customMetadata: { by: person.email } });
    return json({ id, url: `/api/photos/${id}` });
  }
  const ph = pathname.match(/^\/api\/photos\/([0-9a-f-]{36})$/);
  if (ph && method === "GET") {
    const obj = await env.PHOTOS.get(ph[1]);
    if (!obj) return fail(404, "not_found");
    return new Response(obj.body, { headers: { "content-type": obj.httpMetadata.contentType || "image/jpeg", "cache-control": "private, max-age=31536000, immutable" } });
  }
  if (ph && method === "DELETE") {
    await env.PHOTOS.delete(ph[1]);
    return json({ ok: true });
  }

  // ---- the hourly bird chime's recordings (1.37.0) ----
  const bd = pathname.match(/^\/api\/birds\/([a-z]+)$/);
  if (bd && method === "GET") return birdClip(env, bd[1]);

  // ---- solar, smart home, alerts ----
  const local = !!env.DEV_AUTH_EMAIL && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  const extra = await integrations(request, env, url, person, isParent, local);
  if (extra) return extra;
  // ---- status of every connection, and the automatic backups (1.30.0) ----
  const bk = await backupRoutes(request, env, url, person, isParent, (token, email) => checkParentToken(env.SESSION_SECRET, token, email));
  if (bk) return bk;
  // local test set-up only: run the 5-minute job now
  if (pathname === "/api/dev/cron" && method === "POST" && local) return json(await runScheduled(env));

  // ---- AI relay: the key stays here, never on a device ----
  if (pathname === "/api/ai" && method === "POST") {
    if (!env.ANTHROPIC_API_KEY) return fail(503, "ai_not_configured");
    let body;
    try { body = sanitizeAiRequest(await request.json()); } catch (e) { return fail(400, "bad_request", { detail: e.message }); }
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify(body),
    });
    return new Response(res.body, { status: res.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }

  return fail(404, "not_found");
}
