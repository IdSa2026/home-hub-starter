// Home Hub — worker/integrations.js
// API routes for the Solar page (Victron VRM), the Smart home page (Philips Hue), Google Calendar and phone alerts.
// Everyone signed in can see the solar figures and switch lights; connecting/disconnecting and
// testing are for parents.
import { getPushSub, removePushSub, savePushSub } from "./db.js";
import { getVapid, sendPush, validSubscription } from "./push.js";
import { hueCallback, hueConfigured, hueConnectUrl, hueDisconnect, hueHome, hueSend, hueStatus } from "./hue.js";
import { solarHistory, solarLive, solarTest } from "./solar.js";
import { ecoflowConfigured, ecoflowLive, ecoflowTest } from "./ecoflow.js";
import { feedAdd, feedChange, feedRemove, feedsCron, feedsStatus } from "./feeds.js";
import { googleCallback, googleChoose, googleConfigured, googleConnectUrl, googleCron, googleDisconnect, googleEventOp, googleStatus } from "./google.js";
import { xeroCallback, xeroConfigured, xeroConnectUrl, xeroDisconnect, xeroStatus } from "./xero.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (status, error, extra = {}) => json({ error, ...extra }, status);
const TOPICS = ["solar"];

export async function integrations(request, env, url, person, isParent, local) {
  const { pathname } = url, method = request.method, db = env.DB;

  if (pathname === "/api/integrations" && method === "GET") {
    return json({ solar: { configured: !!env.VRM_TOKEN }, ecoflow: { configured: ecoflowConfigured(env) }, hue: await hueStatus(env, db), google: { configured: googleConfigured(env) }, push: { topics: TOPICS } });
  }

  // ---- solar ----
  if (pathname === "/api/solar" && method === "GET") return json(await solarLive(env, db));
  if (pathname === "/api/solar/history" && method === "GET") return json(await solarHistory(env, db));
  if (pathname === "/api/solar/test" && method === "POST") {
    if (!isParent) return fail(403, "parents_only");
    return json(await solarTest(env, db));
  }

  // ---- EcoFlow DELTA Pro 3 ----
  if (pathname === "/api/ecoflow" && method === "GET") return json(await ecoflowLive(env, db));
  if (pathname === "/api/ecoflow/test" && method === "POST") {
    if (!isParent) return fail(403, "parents_only");
    return json(await ecoflowTest(env, db));
  }

  // ---- Philips Hue ----
  if (pathname === "/api/hue/home" && method === "GET") return json(await hueHome(env, db));
  if (pathname === "/api/hue/command" && method === "POST") {
    const cmd = await request.json().catch(() => null);
    try { return json(await hueSend(env, db, cmd)); }
    catch (e) { return fail(e.code ? 502 : 400, e.code || "bad_command", { message: e.message }); }
  }
  if (pathname === "/api/hue/connect" && method === "POST") {
    if (!isParent) return fail(403, "parents_only");
    if (!hueConfigured(env)) return fail(503, "hue_not_configured");
    return json({ url: await hueConnectUrl(env, person.email) });
  }
  if (pathname === "/api/hue/callback" && method === "GET") {
    const go = (q) => new Response(null, { status: 302, headers: { location: `/?${q}` } });
    if (!isParent) return go("hue=error&reason=parents_only");
    if (url.searchParams.get("error")) return go("hue=error&reason=declined");
    try { await hueCallback(env, db, person.email, url); return go("hue=connected"); }
    catch (e) { return go(`hue=error&reason=${encodeURIComponent(e.code || "error")}`); }
  }
  if (pathname === "/api/hue/disconnect" && method === "POST") {
    if (!isParent) return fail(403, "parents_only");
    await hueDisconnect(db);
    return json({ ok: true });
  }

  // ---- Xero (parents only; read-only invoices and bills for the Business page — 1.33.0) ----
  if (pathname.startsWith("/api/xero")) {
    const go = (q) => new Response(null, { status: 302, headers: { location: `/?${q}` } });
    if (!isParent) return pathname === "/api/xero/callback" ? go("xero=error&reason=parents_only") : fail(403, "parents_only");
    if (pathname === "/api/xero" && method === "GET") return json(await xeroStatus(env, db));
    if (pathname === "/api/xero/connect" && method === "POST") {
      if (!xeroConfigured(env)) return fail(503, "xero_not_configured");
      return json({ url: await xeroConnectUrl(env, url, person.email) });
    }
    if (pathname === "/api/xero/callback" && method === "GET") {
      if (url.searchParams.get("error")) return go("xero=error&reason=declined");
      try { await xeroCallback(env, db, url, person); return go("xero=connected"); }
      catch (e) { return go(`xero=error&reason=${encodeURIComponent(e.code || "error")}`); }
    }
    if (pathname === "/api/xero" && method === "DELETE") return json(await xeroDisconnect(env, db));
    return fail(404, "not_found");
  }

  // ---- Google Calendar (each person connects their own; parents can connect for anyone) ----
  if (pathname === "/api/google" && method === "GET") return json(await googleStatus(env, db));
  if (pathname === "/api/google/connect" && method === "POST") {
    if (!googleConfigured(env)) return fail(503, "google_not_configured");
    const b = await request.json().catch(() => ({}));
    const memberId = isParent ? String((b && b.memberId) || "") : String(person.memberId || "");
    return json({ url: await googleConnectUrl(env, url, person.email, memberId) });
  }
  if (pathname === "/api/google/callback" && method === "GET") {
    const go = (q) => new Response(null, { status: 302, headers: { location: `/?${q}` } });
    if (url.searchParams.get("error")) return go("google=error&reason=declined");
    try { await googleCallback(env, db, url, person); return go("google=connected"); }
    catch (e) { return go(`google=error&reason=${encodeURIComponent(e.code || "error")}`); }
  }
  if (pathname === "/api/google/sync" && method === "POST") {
    const r = await googleCron(env, db, true);
    return json({ ...(await googleStatus(env, db)), synced: r.synced || [] });
  }
  if (pathname === "/api/google/events" && method === "POST") {
    const b = await request.json().catch(() => null);
    try { return json(await googleEventOp(env, db, b)); }
    catch (e) { return fail(e.code === "google_unreachable" || e.code === "google_busy" ? 502 : 400, e.code || "error", { message: e.message }); }
  }
  const ga = pathname.match(/^\/api\/google\/accounts\/(.+)$/);
  if (ga && (method === "PUT" || method === "DELETE")) {
    const id = decodeURIComponent(ga[1]);
    try {
      if (method === "DELETE") return json(await googleDisconnect(env, db, id, person, isParent));
      return json(await googleChoose(env, db, id, (await request.json().catch(() => ({}))) || {}, person, isParent));
    } catch (e) { return fail(e.code === "parents_only" ? 403 : 400, e.code || "error", { message: e.message }); }
  }

  // ---- calendar links (published .ics, e.g. a work Outlook calendar): parents add and change them ----
  if (pathname === "/api/feeds" && method === "GET") return json(await feedsStatus(db));
  if (pathname === "/api/feeds" && method === "POST") {
    if (!isParent) return fail(403, "parents_only");
    try { return json(await feedAdd(env, db, await request.json().catch(() => ({})), person)); }
    catch (e) { return fail(400, e.code || "error", { message: e.message }); }
  }
  if (pathname === "/api/feeds/sync" && method === "POST") { await feedsCron(env, db, true); return json(await feedsStatus(db)); }
  const fm = pathname.match(/^\/api\/feeds\/([a-z0-9]+)$/);
  if (fm && (method === "PUT" || method === "DELETE")) {
    if (!isParent) return fail(403, "parents_only");
    try { return json(method === "DELETE" ? await feedRemove(db, fm[1]) : await feedChange(env, db, fm[1], (await request.json().catch(() => ({}))) || {})); }
    catch (e) { return fail(400, e.code || "error", { message: e.message }); }
  }

  // ---- alerts on this device ----
  if (pathname === "/api/push/key" && method === "GET") return json({ publicKey: (await getVapid(env, db)).publicKey });
  if (pathname === "/api/push/subscribe" && method === "POST") {
    const b = await request.json().catch(() => null);
    if (!b || !validSubscription(b.subscription, local)) return fail(400, "bad_subscription");
    const topics = (Array.isArray(b.topics) ? b.topics : []).filter((t) => TOPICS.includes(t));
    if (!topics.length) { await removePushSub(db, b.subscription.endpoint); return json({ ok: true, topics: [] }); }
    await savePushSub(db, person.email, b.subscription, topics);
    return json({ ok: true, topics });
  }
  if (pathname === "/api/push/status" && method === "POST") {
    const b = await request.json().catch(() => null);
    const sub = b && typeof b.endpoint === "string" ? await getPushSub(db, b.endpoint) : null;
    return json({ topics: sub ? sub.topics : [] });
  }
  if (pathname === "/api/push/test" && method === "POST") {
    const b = await request.json().catch(() => null);
    const sub = b && typeof b.endpoint === "string" ? await getPushSub(db, b.endpoint) : null;
    if (!sub) return fail(404, "not_subscribed");
    const subject = env.OWNER_EMAIL ? `mailto:${env.OWNER_EMAIL}` : "mailto:homehub@example.com";
    const r = await sendPush(env, db, sub, { title: "Home Hub alerts are on", body: "This is how generator reminders will look.", tag: "test", url: "/?go=solar" }, subject);
    return r.status < 300 ? json({ ok: true }) : fail(502, "push_failed", { status: r.status });
  }
  return null;
}
