// Home Hub — worker/google.js
// Google Calendar, both ways.
//   • Each person connects their own Google account (Settings → Calendars). Google sends them back to
//     /api/google/callback; the sign-in tokens stay here on the server (kv "google:accounts"), never on a device.
//   • Every 5 minutes (and on "Sync now") the calendars they chose are copied into the shared events list.
//   • Adding, changing or deleting a Google event in Home Hub goes to Google first, then into the list.
// Needs GOOGLE_CLIENT_ID (var) and GOOGLE_CLIENT_SECRET (secret) from Google Cloud (DEPLOY.md).
import { GOOGLE_SCOPES, calendarWho, dropGoogle, fromGoogle, mirrorCalendar, readCalendarList, replaceGoogleEvent, syncWindow, toGoogle, zoned } from "../src/core/gcal.js";
import { addDaysKey } from "../src/core/dates.js";
import { checkSigned, makeSigned } from "./auth.js";
import { getCollections, getKv, putCollection, putKv } from "./db.js";

const AUTH_URL = (env) => env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = (env) => env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";
const API = (env) => (env.GOOGLE_API_BASE || "https://www.googleapis.com").replace(/\/$/, "");
const REVOKE_URL = (env) => env.GOOGLE_REVOKE_URL || "https://oauth2.googleapis.com/revoke";
const KEY = "google:accounts";
const SYNC_EVERY_MS = 4 * 60_000;

export const googleConfigured = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export class GoogleError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

const redirectUri = (env, url) => env.GOOGLE_REDIRECT_URI || `${url.origin}/api/google/callback`;
async function load(db) { const r = await getKv(db, KEY); return (r && r.value) || { accounts: {}, family: null }; }
const save = (db, store) => putKv(db, KEY, store);
const todayKeyIn = (tz) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "Australia/Brisbane" }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };

// What devices see: no tokens, ever.
export function publicView(store, env) {
  return {
    configured: googleConfigured(env),
    family: store.family || null,
    accounts: Object.values(store.accounts || {}).map((a) => ({
      id: a.id, email: a.email, memberId: a.memberId, calendars: a.calendars, writeTo: a.writeTo || null,
      connectedBy: a.connectedBy, lastSync: a.lastSync || null, error: a.error || null,
    })),
  };
}
export async function googleStatus(env, db) { return publicView(await load(db), env); }

// ---- signing in ----
export async function googleConnectUrl(env, url, email, memberId) {
  const signed = await makeSigned(env.SESSION_SECRET, `google:${memberId || ""}`, email, 15 * 60_000);
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(env, url), response_type: "code",
    scope: GOOGLE_SCOPES.join(" "), access_type: "offline", prompt: "consent select_account", include_granted_scopes: "true",
    state: `${encodeURIComponent(memberId || "")}~${signed}`,
  });
  return `${AUTH_URL(env)}?${q}`;
}

async function tokenRequest(env, params) {
  let res;
  try {
    res = await fetch(TOKEN_URL(env), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }).toString() });
  } catch { throw new GoogleError("google_unreachable", "Couldn't reach Google"); }
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.access_token) {
    if (t.error === "invalid_grant") throw new GoogleError("google_expired", "The Google sign-in has run out — connect again in Settings");
    throw new GoogleError("google_token", `Google sign-in failed (${t.error || res.status})`);
  }
  return t;
}

const emailFromIdToken = (idToken) => {
  try {
    const part = String(idToken).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return String(JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4))).email || "").toLowerCase();
  } catch { return ""; }
};

export async function googleCallback(env, db, url, person) {
  const code = url.searchParams.get("code"), state = String(url.searchParams.get("state") || "");
  const cut = state.indexOf("~");
  const memberId = cut > 0 ? decodeURIComponent(state.slice(0, cut)) : "";
  if (!code || cut < 0 || !(await checkSigned(env.SESSION_SECRET, `google:${memberId}`, state.slice(cut + 1), person.email))) {
    throw new GoogleError("google_state", "That Google sign-in link has expired — try Connect again");
  }
  const t = await tokenRequest(env, { grant_type: "authorization_code", code, redirect_uri: redirectUri(env, url) });
  if (!t.refresh_token) throw new GoogleError("google_no_refresh", "Google didn't allow ongoing access — try Connect again and tick every box");
  const email = emailFromIdToken(t.id_token) || `google-${Date.now()}`;
  const store = await load(db);
  const old = store.accounts[email];
  const account = {
    id: email, email, memberId, refresh: t.refresh_token, access: t.access_token, expiresAt: Date.now() + (Number(t.expires_in) || 3600) * 1000,
    calendars: old ? old.calendars : [], writeTo: old ? old.writeTo : null, connectedBy: person.email, connectedAt: Date.now(), lastSync: null, error: null,
  };
  store.accounts[email] = account;
  await save(db, store);
  await refreshCalendarList(env, db, email);
  try { await syncAccount(env, db, email); } catch { /* shows as an error on the account; Sync now retries */ }
  return account;
}

async function freshAccess(env, db, id, force = false) {
  const store = await load(db);
  const a = store.accounts[id];
  if (!a) throw new GoogleError("google_not_connected", "That Google account isn't connected");
  if (!force && a.access && a.expiresAt - Date.now() > 5 * 60_000) return a.access;
  try {
    const t = await tokenRequest(env, { grant_type: "refresh_token", refresh_token: a.refresh });
    a.access = t.access_token; a.expiresAt = Date.now() + (Number(t.expires_in) || 3600) * 1000;
    if (t.refresh_token) a.refresh = t.refresh_token;
    a.error = null;
  } catch (e) {
    a.error = e.code === "google_expired" ? "expired" : "token";
    await save(db, store);
    throw e;
  }
  await save(db, store);
  return a.access;
}

async function gFetch(env, db, id, path, init = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const access = await freshAccess(env, db, id, attempt === 1);
    let res;
    try {
      res = await fetch(`${API(env)}${path}`, { ...init, headers: { authorization: `Bearer ${access}`, ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers || {}) } });
    } catch { throw new GoogleError("google_unreachable", "Couldn't reach Google"); }
    if (res.status === 401 && attempt === 0) continue;
    if (res.status === 204 || res.status === 410) return null;
    const data = await res.json().catch(() => null);
    if (res.status === 403 || res.status === 429) throw new GoogleError("google_busy", "Google asked us to slow down — try again shortly");
    if (res.status === 404) throw new GoogleError("google_missing", "Google couldn't find that calendar or event");
    if (!res.ok) throw new GoogleError("google_error", `Google answered ${res.status}`);
    return data;
  }
  throw new GoogleError("google_expired", "The Google sign-in has run out — connect again in Settings");
}

export async function refreshCalendarList(env, db, id) {
  const data = await gFetch(env, db, id, "/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=250");
  const store = await load(db);
  const a = store.accounts[id];
  if (!a) return null;
  a.calendars = readCalendarList(data && data.items, a.calendars);
  if (!a.writeTo || !a.calendars.some((c) => c.id === a.writeTo && c.writable)) a.writeTo = (a.calendars.find((c) => c.primary && c.writable) || a.calendars.find((c) => c.writable) || {}).id || null;
  await save(db, store);
  return a;
}

// ---- the shared events list, written by the server (same version rules as any device) ----
export async function updateEvents(db, change) {
  for (let i = 0; i < 4; i++) {
    const cur = (await getCollections(db, ["events"])).events || { version: 0, value: [] };
    const r = change(Array.isArray(cur.value) ? cur.value : []);
    if (!r.changed) return false;
    const w = await putCollection(db, "events", cur.version, r.events, "google-sync");
    if (w.ok) return true;
  }
  throw new GoogleError("google_busy", "The calendar was busy — it'll catch up on the next sync");
}

async function listEvents(env, db, id, cal, timeMin, timeMax) {
  const items = [];
  let page = "", tz = "";
  for (let n = 0; n < 10; n++) {
    const q = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", timeMin, timeMax, maxResults: "250", showDeleted: "false", ...(page ? { pageToken: page } : {}) });
    const data = await gFetch(env, db, id, `/calendar/v3/calendars/${encodeURIComponent(cal)}/events?${q}`);
    tz = tz || (data && data.timeZone) || "";
    items.push(...((data && data.items) || []));
    page = data && data.nextPageToken;
    if (!page) break;
  }
  return { items, timeZone: tz };
}

// One calendar, fetched again and put in the list (after a change to a repeating event, whose
// occurrences Google works out). Returns that calendar's events.
async function refreshCalendar(env, db, store, a, cal) {
  const { timeMin, timeMax } = syncWindow(todayKeyIn(cal.timeZone));
  const { items, timeZone } = await listEvents(env, db, a.id, cal.id, timeMin, timeMax);
  const fresh = items.flatMap((g) => fromGoogle(g, { accountId: a.id, calendarId: cal.id, memberIds: calendarWho(a, cal, store.family), timeZone: timeZone || cal.timeZone, timesOnly: !!cal.timesOnly, label: cal.label }));
  await updateEvents(db, (ev) => mirrorCalendar(ev, a.id, cal.id, fresh));
  return { events: fresh, refreshed: { acc: a.id, cal: cal.id } };
}

export async function syncAccount(env, db, id) {
  let store = await load(db);
  const a = store.accounts[id];
  if (!a) return { id, ok: false };
  const stats = { id, calendars: 0, events: 0, ok: true };
  try {
    for (const c of a.calendars) {
      if (!c.show) { await updateEvents(db, (ev) => dropGoogle(ev, id, c.id)); continue; }
      const { timeMin, timeMax } = syncWindow(todayKeyIn(c.timeZone));
      const { items, timeZone } = await listEvents(env, db, id, c.id, timeMin, timeMax);
      const fresh = items.flatMap((g) => fromGoogle(g, { accountId: id, calendarId: c.id, memberIds: calendarWho(a, c, store.family), timeZone: timeZone || c.timeZone, timesOnly: !!c.timesOnly, label: c.label }));
      await updateEvents(db, (ev) => mirrorCalendar(ev, id, c.id, fresh));
      stats.calendars++; stats.events += fresh.length;
    }
  } catch (e) {
    stats.ok = false; stats.error = e.code || "error";
  }
  store = await load(db);
  if (store.accounts[id]) {
    store.accounts[id].lastSync = Date.now();
    store.accounts[id].error = stats.ok ? null : store.accounts[id].error || stats.error;
    await save(db, store);
  }
  return stats;
}

// From the 5-minute job; force = "Sync now".
export async function googleCron(env, db, force = false) {
  if (!googleConfigured(env)) return { configured: false };
  const store = await load(db);
  const out = [];
  for (const a of Object.values(store.accounts)) {
    if (!force && a.lastSync && Date.now() - a.lastSync < SYNC_EVERY_MS) continue;
    if (!force && a.error === "expired") continue; // needs the person to connect again
    out.push(await syncAccount(env, db, a.id));
  }
  return { configured: true, synced: out };
}

// ---- choices from Settings ----
export async function googleChoose(env, db, id, b, person, isParent) {
  const store = await load(db);
  const a = store.accounts[id];
  if (!a) throw new GoogleError("google_not_connected", "That Google account isn't connected");
  if (!isParent && a.connectedBy !== person.email) throw new GoogleError("parents_only", "Only a parent or the person who connected it can change this");
  const hidden = [];
  if (b.show && typeof b.show === "object") for (const c of a.calendars) if (c.id in b.show) { if (c.show && !b.show[c.id]) hidden.push(c.id); c.show = !!b.show[c.id]; }
  // per-calendar choices: whose it is (one person, several, [] = family, null = the account's person) and times-only
  if (b.calendars && typeof b.calendars === "object") for (const c of a.calendars) {
    const ch = b.calendars[c.id];
    if (!ch || typeof ch !== "object") continue;
    if (ch.who === null) delete c.who;
    else if (Array.isArray(ch.who)) c.who = ch.who.map(String).slice(0, 12);
    if (typeof ch.timesOnly === "boolean") { if (ch.timesOnly) c.timesOnly = true; else delete c.timesOnly; }
    if (typeof ch.label === "string") c.label = ch.label.trim().slice(0, 30) || "Busy";
    if (c.timesOnly && !c.label) c.label = "Busy";
  }
  if (typeof b.writeTo === "string" && a.calendars.some((c) => c.id === b.writeTo && c.writable)) a.writeTo = b.writeTo;
  if (b.writeTo === null) a.writeTo = null;
  const memberChanged = typeof b.memberId === "string" && b.memberId !== a.memberId;
  if (memberChanged) a.memberId = b.memberId;
  const familyBefore = JSON.stringify(store.family || null);
  if (b.family !== undefined && isParent) {
    store.family = b.family && a.calendars.some((c) => c.id === b.family.cal && c.writable) ? { acc: id, cal: b.family.cal } : (store.family && store.family.acc === id ? null : store.family);
  }
  await save(db, store);
  for (const cal of hidden) await updateEvents(db, (ev) => dropGoogle(ev, id, cal));
  if (memberChanged || JSON.stringify(store.family || null) !== familyBefore) await updateEvents(db, (ev) => dropGoogle(ev, id));
  await syncAccount(env, db, id);
  return publicView(await load(db), env);
}

export async function googleDisconnect(env, db, id, person, isParent) {
  const store = await load(db);
  const a = store.accounts[id];
  if (!a) return publicView(store, env);
  if (!isParent && a.connectedBy !== person.email) throw new GoogleError("parents_only", "Only a parent or the person who connected it can remove it");
  try { await fetch(`${REVOKE_URL(env)}?token=${encodeURIComponent(a.refresh)}`, { method: "POST" }); } catch { /* best effort */ }
  delete store.accounts[id];
  if (store.family && store.family.acc === id) store.family = null;
  await save(db, store);
  await updateEvents(db, (ev) => dropGoogle(ev, id));
  return publicView(await load(db), env);
}

// ---- changes made in Home Hub ----
// op: "create" (with target { acc, cal }), "update" or "delete" (event.google says where it lives).
export async function googleEventOp(env, db, b) {
  const op = b && b.op, ev = b && b.event;
  if (!ev || !/^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || ""))) throw new GoogleError("bad_event", "That event is missing its date");
  const store = await load(db);
  const where = op === "create" ? b.target : ev.google;
  const a = where && store.accounts[where.acc];
  if (!a) throw new GoogleError("google_not_connected", "That Google account isn't connected any more");
  const cal = a.calendars.find((c) => c.id === where.cal);
  if (!cal) throw new GoogleError("google_missing", "That Google calendar isn't there any more");
  if (cal.timesOnly) throw new GoogleError("google_times_only", "That calendar shows times only here — change it in Google or Outlook");
  const ctx = { accountId: a.id, calendarId: cal.id, memberIds: calendarWho(a, cal, store.family), timeZone: cal.timeZone || "Australia/Brisbane" };
  const path = `/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events`;
  if (op === "delete") {
    await gFetch(env, db, a.id, `${path}/${encodeURIComponent(ev.google.id)}`, { method: "DELETE" });
    await updateEvents(db, (list) => ({ events: replaceGoogleEvent(list, ev.google, []), changed: true }));
    return { events: [] };
  }
  // A repeating Google event, all of it (1.29.0): its "master" event, then the calendar again.
  if (op === "delete-series" || op === "update-series") {
    const master = ev.google && ev.google.master;
    if (!master) throw new GoogleError("bad_event", "That isn't a repeating event");
    const mpath = `${path}/${encodeURIComponent(master)}`;
    if (op === "delete-series") await gFetch(env, db, a.id, mpath, { method: "DELETE" });
    else {
      if (!cal.writable) throw new GoogleError("google_read_only", "That Google calendar is read-only");
      const m = await gFetch(env, db, a.id, mpath);
      const first = m && m.start && (m.start.date || (zoned(m.start.dateTime, m.start.timeZone || ctx.timeZone) || {}).date);
      if (!first) throw new GoogleError("google_missing", "That repeating event isn't in Google any more");
      const span = ev.endDate && ev.endDate > ev.date ? Math.round((Date.parse(ev.endDate) - Date.parse(ev.date)) / 86_400_000) : 0;
      const body = toGoogle({ ...ev, repeat: null, date: first, endDate: span ? addDaysKey(first, span) : undefined }, ctx.timeZone);
      body.recurrence = m.recurrence;                                  // the pattern stays as Google has it
      await gFetch(env, db, a.id, mpath, { method: "PATCH", body: JSON.stringify(body) });
    }
    return refreshCalendar(env, db, store, a, cal);
  }
  if (!cal.writable) throw new GoogleError("google_read_only", "That Google calendar is read-only");
  const body = JSON.stringify(toGoogle(ev, ctx.timeZone));
  const g = op === "create"
    ? await gFetch(env, db, a.id, path, { method: "POST", body })
    : op === "update" ? await gFetch(env, db, a.id, `${path}/${encodeURIComponent(ev.google.id)}`, { method: "PATCH", body }) : null;
  if (!g) throw new GoogleError("bad_op", "Unknown change");
  if (g.recurrence && g.recurrence.length) return refreshCalendar(env, db, store, a, cal);  // a new or changed repeating event
  const fresh = fromGoogle(g, ctx);
  await updateEvents(db, (list) => ({ events: replaceGoogleEvent(list, { acc: a.id, cal: cal.id, id: g.id }, fresh), changed: true }));
  return { events: fresh };
}
