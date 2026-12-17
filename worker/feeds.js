// Home Hub — worker/feeds.js
// Calendar links: an .ics address someone publishes (e.g. a work Outlook calendar), read every 15 minutes
// and copied into the shared events list. Read-only — changes are made in the calendar itself.
// The address is a secret of sorts (anyone with it can read that calendar), so it stays here on the server:
// devices only ever see its host ("outlook.office365.com/…ar.ics").
import { cleanLink, feedEvents, maskLink, mirrorFeed } from "../src/core/icsfeed.js";
import { addDaysKey } from "../src/core/dates.js";
import { getKv, putKv } from "./db.js";
import { updateEvents } from "./google.js";

const KEY = "feeds";
const EVERY_MS = 14 * 60_000;
const MAX_BYTES = 5 * 1024 * 1024;

export class FeedError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
async function load(db) { const r = await getKv(db, KEY); return (r && r.value) || { feeds: {} }; }
const save = (db, store) => putKv(db, KEY, store);
const today = (env, tz) => { if (env && env.FEEDS_TODAY) return env.FEEDS_TODAY; try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };

export function feedsView(store) {
  return { feeds: Object.values(store.feeds || {}).map((f) => ({
    id: f.id, name: f.name, where: maskLink(f.url), label: f.label, memberIds: f.memberIds, timesOnly: !!f.timesOnly,
    lastSync: f.lastSync || null, error: f.error || null, count: f.count ?? null, addedBy: f.addedBy,
  })) };
}
export async function feedsStatus(db) { return feedsView(await load(db)); }

async function fetchIcs(url) {
  let res;
  try { res = await fetch(url, { headers: { accept: "text/calendar, text/plain;q=0.9, */*;q=0.5", "user-agent": "HomeHub/1 (family calendar)" }, redirect: "follow" }); }
  catch { throw new FeedError("feed_unreachable", "Couldn't reach that calendar link"); }
  if (res.status === 401 || res.status === 403) throw new FeedError("feed_denied", "That calendar link isn't shared publicly (it asked for a sign-in)");
  if (res.status === 404) throw new FeedError("feed_missing", "That calendar link doesn't exist any more — publish it again and paste the new link");
  if (!res.ok) throw new FeedError("feed_unreachable", `The calendar link answered ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new FeedError("feed_too_big", "That calendar is too big to read");
  if (!/BEGIN:VCALENDAR/.test(text)) throw new FeedError("feed_not_calendar", "That link isn't a calendar file — copy the ICS link, not the HTML one");
  return text;
}

async function syncOne(env, db, id, text) {
  const store = await load(db);
  const f = store.feeds[id];
  if (!f) return null;
  const tz = f.tz || "Australia/Brisbane";
  try {
    const body = text || (await fetchIcs(f.url));
    const t = today(env, tz);
    const fresh = feedEvents(body, f, tz, { from: addDaysKey(t, -31), to: addDaysKey(t, 183) });
    await updateEvents(db, (ev) => mirrorFeed(ev, id, fresh));
    f.error = null; f.count = fresh.length;
  } catch (e) {
    f.error = e.code || "error";
  }
  f.lastSync = Date.now();
  const latest = await load(db);
  if (latest.feeds[id]) { latest.feeds[id] = { ...latest.feeds[id], error: f.error, count: f.count, lastSync: f.lastSync }; await save(db, latest); }
  return f;
}

export async function feedsCron(env, db, force = false) {
  const store = await load(db);
  const out = [];
  for (const f of Object.values(store.feeds)) {
    if (!force && f.lastSync && Date.now() - f.lastSync < EVERY_MS) continue;
    const r = await syncOne(env, db, f.id);
    out.push({ id: f.id, ok: !(r && r.error), error: r && r.error });
  }
  return { synced: out };
}

const people = (v) => (Array.isArray(v) ? v.map(String).slice(0, 12) : []);

export async function feedAdd(env, db, b, person) {
  const url = cleanLink(b && b.url);
  if (!url) throw new FeedError("feed_bad_link", "That doesn't look like a calendar link (it should start with https:// or webcal://)");
  const text = await fetchIcs(url); // check it's really a calendar before saving it
  const store = await load(db);
  if (Object.values(store.feeds).some((f) => f.url === url)) throw new FeedError("feed_exists", "That calendar link is already added");
  const id = "f" + crypto.randomUUID().slice(0, 8);
  store.feeds[id] = {
    id, url, name: String(b.name || "Calendar").trim().slice(0, 40) || "Calendar",
    label: String(b.label || b.name || "Busy").trim().slice(0, 30) || "Busy", memberIds: people(b.memberIds), timesOnly: !!b.timesOnly,
    tz: typeof b.tz === "string" && b.tz.length < 60 ? b.tz : "Australia/Brisbane", addedBy: person.email, addedAt: Date.now(),
  };
  await save(db, store);
  await syncOne(env, db, id, text);
  return feedsView(await load(db));
}

export async function feedChange(env, db, id, b) {
  const store = await load(db);
  const f = store.feeds[id];
  if (!f) throw new FeedError("feed_missing", "That calendar link isn't there any more");
  if (typeof b.name === "string") f.name = b.name.trim().slice(0, 40) || f.name;
  if (typeof b.label === "string") f.label = b.label.trim().slice(0, 30) || "Busy";
  if (Array.isArray(b.memberIds)) f.memberIds = people(b.memberIds);
  if (typeof b.timesOnly === "boolean") f.timesOnly = b.timesOnly;
  await save(db, store);
  await syncOne(env, db, id);
  return feedsView(await load(db));
}

export async function feedRemove(db, id) {
  const store = await load(db);
  delete store.feeds[id];
  await save(db, store);
  await updateEvents(db, (ev) => mirrorFeed(ev, id, []));
  return feedsView(store);
}
