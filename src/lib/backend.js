// Home Hub — src/lib/backend.js
// Where the household lives, chosen at start-up:
//   • LOCAL  — index.html opened from a folder (file://): this browser's storage, exactly as before.
//   • ONLINE — Home Hub served from its web address with the /api backend: shared by every device.
// Both expose the same few calls to the app: load(), save(state), subscribe(onUpdate), applied(cols), uploadPhoto(file).
import { SHARED_COLLECTIONS, changedCollections, deepEqual, merge3, sharedValue, withSharedValue } from "../core/sync.js";
import { setAiEndpoint } from "./ai.js";
import { shrinkPhoto } from "./photos.js";
import { loadState, readSetting, saveState, writeSetting } from "./storage.js";

const POLL_MS = 15000;
const fileToDataUrl = (file) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(file); });

export async function createBackend() {
  if (typeof location === "undefined" || !/^https?:$/.test(location.protocol)) return localBackend();
  try {
    const h = await fetch("/api/health", { cache: "no-store" });
    if (!h.ok || !(await h.json()).ok) throw new Error("no backend");
  } catch {
    // No internet right now, but this device has used Home Hub online before: open the family's
    // last-synced data (it catches up when the connection is back) — not the empty folder copy (1.31.0).
    if (hasOnlineCopy()) return onlineBackend();
    return localBackend();
  }
  return onlineBackend();
}

function localBackend() {
  return {
    mode: "local", info: { mode: "local" },
    load: loadState, save: saveState, subscribe: () => () => {}, onStatus: () => () => {},
    uploadPhoto: async (file, maxSide) => fileToDataUrl(await shrinkPhoto(file, maxSide)), deletePhoto: () => {}, applied: () => {},
  };
}

function hasOnlineCopy() {
  try { const c = JSON.parse(readSetting("online-cache") || "{}"); return !!(c.versions && Object.keys(c.versions).length); } catch { return false; }
}

async function api(path, opts = {}) {
  const res = await fetch(path, { cache: "no-store", ...opts, headers: { ...(opts.body && !(opts.body instanceof Blob) ? { "content-type": "application/json" } : {}), ...(opts.headers || {}) } });
  const body = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  return { status: res.status, body };
}

async function onlineBackend() {
  const me = await api("/api/me").catch(() => ({ status: 0 }));
  const info = { mode: "online", status: "ok", me: null, needsSetup: false };
  if (me.status === 200) { info.me = me.body; info.needsSetup = me.body.emptyHousehold; }
  else if (me.status === 403) { info.status = "not-invited"; info.email = me.body && me.body.email; }
  else if (me.status === 401) info.status = me.body && me.body.error === "not_locked" ? "not-locked" : "signed-out";
  else info.status = "offline";
  setAiEndpoint("/api/ai");

  // base = what we last agreed with the server, per collection (the starting point for merging).
  // unsynced = changes made here that haven't reached the server yet (kept across a reload while offline).
  const CACHE = "online-cache";
  let cache = {};
  try { cache = JSON.parse(readSetting(CACHE) || "{}"); } catch { cache = {}; }
  let base = cache.base || {}, versions = cache.versions || {};
  // Never opened online on this device and can't reach it now: nothing safe to show yet.
  if (info.status === "offline" && !Object.keys(versions).length) info.status = "unreachable";
  let latest = null;            // the app's latest state (given to save)
  const awaiting = {};          // collection → "sent" | "applied": an update handed to the app, not yet saved back
  let listeners = [], statusListeners = [], lastStatus = "";
  let busy = false, again = false;

  const unsyncedOf = (st) => {
    const out = {};
    if (st) for (const c of changedCollections(st, base)) out[c] = sharedValue(st, c);
    return out;
  };
  const persistCache = () => writeSetting(CACHE, JSON.stringify({ base, versions, syncedAt: info.syncedAt || null, unsynced: latest ? unsyncedOf(latest) : cache.unsynced || {}, device: latest ? deviceBits(latest) : cache.device || {} }));
  // When this device last agreed with the server (shown on the Offline pill: "last synced 3:42 pm").
  let syncedAt = cache.syncedAt || null;
  const setStatus = (s) => {
    if (s === "synced") { syncedAt = Date.now(); info.syncedAt = syncedAt; }
    lastStatus = s; statusListeners.forEach((f) => f(s));
  };
  info.syncedAt = syncedAt;
  // patches: { collection: { from, to } } — `to` was worked out against `from`; the app rebases it onto its screen.
  const emit = (patches, message) => {
    for (const c of Object.keys(patches)) awaiting[c] = "sent";
    if (Object.keys(patches).length || message) listeners.forEach((f) => f(patches, message));
  };

  const assemble = (values) => {
    let st = {};
    for (const c of SHARED_COLLECTIONS) if (values[c] !== undefined && values[c] !== null) st = withSharedValue(st, c, values[c]);
    const device = cache.device || {};
    if (device.orientation) st.settings = { ...(st.settings || {}), orientation: device.orientation };
    if (device.firedAlerts) st.firedAlerts = device.firedAlerts;
    return st;
  };

  async function load() {
    const pending = cache.unsynced || {};
    if (info.status !== "ok") { if (info.status === "offline") setTimeout(() => setStatus("offline"), 0); return assemble({ ...base, ...pending }); }
    try {
      const r = await api("/api/collections");
      if (r.status !== 200) throw new Error("load failed");
      const oldBase = base, values = {};
      base = {}; versions = {};
      for (const [c, { version, value }] of Object.entries(r.body.collections)) { base[c] = value; versions[c] = version; values[c] = value; }
      // Changes made here while offline: fold them into what the server has now (they upload on the next save).
      for (const [c, mine] of Object.entries(pending)) values[c] = merge3(oldBase[c] ?? null, mine, base[c] ?? null, c);
      cache.unsynced = {};
      writeSetting(CACHE, JSON.stringify({ base, versions, syncedAt: Date.now(), unsynced: pending, device: cache.device || {} }));
      setStatus(Object.keys(pending).length ? "saving" : "synced");
      return assemble(values);
    } catch {
      setStatus("offline");
      return assemble({ ...base, ...pending });
    }
  }

  async function flush() {
    if (busy) { again = true; return; }
    if (!latest || info.status !== "ok" || info.needsSetup) return;
    busy = true;
    try {
      const todo = changedCollections(latest, base).filter((c) => !awaiting[c]);
      if (todo.length) setStatus("saving");
      for (const c of todo) {
        const value = sharedValue(latest, c);
        const r = await api(`/api/collections/${c}`, { method: "PUT", body: JSON.stringify({ baseVersion: versions[c] || 0, value }) });
        if (r.status === 200) { base[c] = value; versions[c] = r.body.version; }
        else if (r.status === 409) {
          // Someone saved first: merge theirs with ours and hand it to the app; it comes back here on the next save.
          const theirs = r.body.current;
          const merged = merge3(base[c] ?? null, value, theirs.value, c);
          base[c] = theirs.value; versions[c] = theirs.version;
          emit({ [c]: { from: value, to: merged } });
        } else if (r.status === 403) {
          emit({ [c]: { from: value, to: base[c] ?? null } }, "Only a parent can change that"); // put it back
        } else throw new Error("save failed " + r.status);
      }
      persistCache();
      setStatus(Object.keys(awaiting).length ? "saving" : "synced");
    } catch {
      persistCache();
      setStatus("offline"); // keep the changes; they go up on the next try
    } finally {
      busy = false;
      if (again) { again = false; flush(); }
    }
  }

  async function poll() {
    if (busy || info.needsSetup) return;
    try {
      if (info.status === "offline") { // started without a connection: try again
        const m = await api("/api/me");
        if (m.status !== 200) throw new Error();
        info.status = "ok"; info.me = m.body;
      }
      if (info.status !== "ok") return;
      const v = await api("/api/versions");
      if (v.status !== 200) throw new Error();
      const newer = Object.entries(v.body.versions)
        .filter(([c, ver]) => SHARED_COLLECTIONS.includes(c) && ver !== versions[c] && !awaiting[c]).map(([c]) => c);
      if (!newer.length) { flush(); return; }
      const r = await api(`/api/collections?names=${newer.join(",")}`);
      if (r.status !== 200) throw new Error();
      if (busy) return; // a save started meanwhile — look again next time
      const patches = {};
      for (const [c, { version, value }] of Object.entries(r.body.collections)) {
        if (awaiting[c]) continue;
        const mine = latest ? sharedValue(latest, c) : (base[c] ?? null);
        const to = deepEqual(mine, base[c] ?? null) ? value : merge3(base[c] ?? null, mine, value, c);
        base[c] = value; versions[c] = version;
        patches[c] = { from: mine, to };
      }
      persistCache();
      emit(patches);
      setStatus(Object.keys(awaiting).length ? "saving" : "synced");
      flush(); // anything changed here meanwhile (or while offline) goes up now
    } catch {
      setStatus("offline");
    }
  }

  return {
    mode: "online", info,
    load,
    save(state) {
      latest = state;
      // An update handed to the app counts as taken in once the app has shown it ("applied") and saves again.
      for (const c of Object.keys(awaiting)) if (awaiting[c] === "applied") delete awaiting[c];
      persistCache();
      flush();
    },
    // The app calls this after it has put an incoming update on screen.
    applied(collections) { for (const c of collections) if (awaiting[c]) awaiting[c] = "applied"; },
    subscribe(fn) {
      listeners.push(fn);
      const t = setInterval(() => { if (document.visibilityState !== "hidden") poll(); }, POLL_MS);
      const onFocus = () => { if (document.visibilityState !== "hidden") poll(); };
      window.addEventListener("focus", onFocus);
      window.addEventListener("online", onFocus);
      document.addEventListener("visibilitychange", onFocus);
      return () => {
        clearInterval(t);
        window.removeEventListener("focus", onFocus); window.removeEventListener("online", onFocus);
        document.removeEventListener("visibilitychange", onFocus);
        listeners = listeners.filter((f) => f !== fn);
      };
    },
    onStatus(fn) { statusListeners.push(fn); if (lastStatus) fn(lastStatus); return () => { statusListeners = statusListeners.filter((f) => f !== fn); }; },
    pollNow: poll,
    async uploadPhoto(original, maxSide) {
      const file = await shrinkPhoto(original, maxSide);
      const r = await fetch("/api/photos", { method: "POST", headers: { "content-type": file.type || "image/jpeg" }, body: file });
      if (!r.ok) throw new Error(r.status === 413 ? "That photo is too big (10 MB max)" : r.status === 415 ? "That file isn't a photo Home Hub can use" : "Photo upload failed");
      return (await r.json()).url;
    },
    deletePhoto(url) {
      if (typeof url === "string" && url.startsWith("/api/photos/")) fetch(url, { method: "DELETE" }).catch(() => {});
    },
    // First run on an empty household: bring in a backup's household, or start fresh with the starter data.
    async setUp(household) {
      const withPhotos = await uploadEmbeddedPhotos(household, (blob) => this.uploadPhoto(blob));
      const shared = {};
      for (const c of SHARED_COLLECTIONS) if (withPhotos[c] !== undefined) shared[c] = sharedValue(withPhotos, c);
      const r = await api("/api/import", { method: "POST", body: JSON.stringify({ state: shared }) });
      if (r.status !== 200) throw new Error(r.status === 409 ? "Someone else has already set up this household — reload the page" : "Couldn't set up the household (" + r.status + ")");
      info.needsSetup = false;
      cache = { device: cache.device };
      base = {}; versions = {};
      return load();
    },
    people: {
      list: async () => (await api("/api/people")).body.people,
      save: async (p) => { const r = await api("/api/people", { method: "PUT", body: JSON.stringify(p) }); if (r.status !== 200) throw new Error(r.body && r.body.error === "last_parent" ? "There must always be at least one parent" : "Couldn't save that login — check the email address"); return r.body.people; },
      remove: async (email) => { const r = await api(`/api/people/${encodeURIComponent(email)}`, { method: "DELETE" }); if (r.status !== 200) throw new Error(r.body && r.body.error === "last_parent" ? "There must always be at least one parent" : "Couldn't remove"); return r.body.people; },
    },
  };
}

function deviceBits(state) {
  if (!state) return {};
  return { orientation: state.settings && state.settings.orientation, firedAlerts: state.firedAlerts };
}

// Photos saved inside the old local data (data: URLs) move to online storage during set-up.
export async function uploadEmbeddedPhotos(state, upload) {
  const toBlob = async (dataUrl) => (await fetch(dataUrl)).blob();
  const out = { ...state };
  if (Array.isArray(state.photos)) {
    out.photos = [];
    for (const p of state.photos) out.photos.push(p.data && p.data.startsWith("data:") ? { ...p, data: await upload(await toBlob(p.data)) } : p);
  }
  if (Array.isArray(state.members)) {
    out.members = [];
    for (const m of state.members) out.members.push(m.photo && m.photo.startsWith("data:") ? { ...m, photo: await upload(await toBlob(m.photo)) } : m);
  }
  return out;
}
